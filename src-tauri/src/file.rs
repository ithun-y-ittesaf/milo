use std::fs::{self, OpenOptions};
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};

/// Reads a document. Anything that is not valid UTF-8 is refused, because
/// saving a lossy copy would damage the file.
pub fn read(path: &Path) -> Result<String, String> {
    let bytes = fs::read(path).map_err(|e| e.to_string())?;
    String::from_utf8(bytes).map_err(|_| "This file is not UTF-8 text.".into())
}

#[derive(Debug, PartialEq)]
pub enum Written {
    Saved,
    Conflict,
}

/// Replaces the file in one step, so a crash leaves either the old or the new
/// version. Permissions and (on macOS) tags carry over to the new version.
pub fn write(path: &Path, contents: &str, expected: Option<&str>) -> Result<Written, String> {
    // Write through symlinks rather than replacing them.
    let target = fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf());

    if let Some(expected) = expected {
        match fs::read(&target) {
            Ok(current) if current != expected.as_bytes() => return Ok(Written::Conflict),
            Err(e) if e.kind() != ErrorKind::NotFound => return Err(e.to_string()),
            _ => {}
        }
    }

    let temp = temp_path(&target)?;
    let result = write_via(&temp, &target, contents.as_bytes());
    if result.is_err() {
        let _ = fs::remove_file(&temp);
    }
    result.map(|()| Written::Saved).map_err(|e| e.to_string())
}

fn temp_path(target: &Path) -> Result<PathBuf, String> {
    let name = target.file_name().ok_or("Not a file path.")?;
    let mut temp = std::ffi::OsString::from(".");
    temp.push(name);
    temp.push(format!(".{}.milo-tmp", std::process::id()));
    Ok(target.with_file_name(temp))
}

fn write_via(temp: &Path, target: &Path, bytes: &[u8]) -> std::io::Result<()> {
    let mut options = OpenOptions::new();
    options.write(true);
    if target.exists() {
        if fs::metadata(target)?.permissions().readonly() {
            return Err(std::io::Error::new(
                ErrorKind::PermissionDenied,
                "This file is read-only.",
            ));
        }
        fs::copy(target, temp)?;
        options.truncate(true);
    } else {
        options.create_new(true);
    }
    let mut file = options.open(temp)?;
    file.write_all(bytes)?;
    file.sync_all()?;
    fs::rename(temp, target)
}

/// Kinds of file a note may embed. Anything else is refused, so a note cannot
/// make Milo read arbitrary files.
const EMBEDDABLE: &[&str] = &[
    "png", "jpg", "jpeg", "gif", "webp", "avif", "bmp", "svg", "pdf", "mp3", "m4a", "wav", "ogg",
    "flac", "aac", "md", "markdown", "txt", "js", "ts", "jsx", "tsx", "py", "rs", "go", "java",
    "c", "h", "cpp", "hpp", "rb", "sh", "json", "yaml", "yml", "toml", "css", "html", "sql",
    "swift", "kt", "lua", "r", "jl", "tex", "csv",
];

const MAX_EMBED: u64 = 50 * 1024 * 1024;

/// Finds a file a note embeds: relative to the note's folder, or absolute.
pub fn resolve_embed(document: Option<&Path>, src: &str) -> Result<PathBuf, String> {
    let wanted = Path::new(src);
    let path = if wanted.is_absolute() {
        wanted.to_path_buf()
    } else {
        document
            .and_then(Path::parent)
            .ok_or("Save this note first, so Milo knows where to look for files next to it.")?
            .join(wanted)
    };
    let extension = path
        .extension()
        .and_then(|e| e.to_str())
        .map(str::to_ascii_lowercase)
        .unwrap_or_default();
    if !EMBEDDABLE.contains(&extension.as_str()) {
        return Err(if extension.is_empty() {
            format!("Milo cannot embed {src}: it has no file extension.")
        } else {
            format!("Milo does not embed .{extension} files.")
        });
    }
    let path = fs::canonicalize(&path).map_err(|_| format!("Can't find {src}."))?;
    if !path.is_file() {
        return Err(format!("Can't find {src}."));
    }
    Ok(path)
}

pub fn read_embed(document: Option<&Path>, src: &str) -> Result<Vec<u8>, String> {
    let path = resolve_embed(document, src)?;
    if fs::metadata(&path).map_err(|e| e.to_string())?.len() > MAX_EMBED {
        return Err(format!("{src} is over 50 MB, too large to embed."));
    }
    fs::read(path).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("milo-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn writes_and_reads_exact_bytes() {
        let dir = dir("bytes");
        let path = dir.join("a.md");
        let text = "\u{feff}one\r\ntwo\n";
        assert_eq!(write(&path, text, None), Ok(Written::Saved));
        assert_eq!(read(&path).unwrap(), text);
        assert_eq!(
            fs::read_dir(&dir).unwrap().count(),
            1,
            "no temporary file left"
        );
    }

    #[test]
    fn refuses_to_overwrite_outside_changes() {
        let path = dir("conflict").join("a.md");
        fs::write(&path, "theirs").unwrap();
        assert_eq!(write(&path, "mine", Some("old")), Ok(Written::Conflict));
        assert_eq!(read(&path).unwrap(), "theirs");
        assert_eq!(write(&path, "mine", Some("theirs")), Ok(Written::Saved));
    }

    #[test]
    fn refuses_non_utf8() {
        let path = dir("utf8").join("a.md");
        fs::write(&path, [0xff, 0xfe, 0x00]).unwrap();
        assert!(read(&path).is_err());
    }

    #[test]
    fn resolves_embeds_next_to_the_note() {
        let dir = dir("embed");
        fs::create_dir_all(dir.join("img")).unwrap();
        fs::write(dir.join("img/a.png"), [1, 2, 3]).unwrap();
        fs::write(dir.join("secret.key"), "x").unwrap();
        let note = dir.join("note.md");

        assert_eq!(read_embed(Some(&note), "img/a.png").unwrap(), [1, 2, 3]);
        let absolute = dir.join("img/a.png");
        assert_eq!(
            read_embed(None, absolute.to_str().unwrap()).unwrap(),
            [1, 2, 3]
        );
        assert!(resolve_embed(None, "img/a.png")
            .unwrap_err()
            .contains("Save"));
        assert!(resolve_embed(Some(&note), "missing.png")
            .unwrap_err()
            .contains("Can't find"));
        assert!(resolve_embed(Some(&note), "secret.key")
            .unwrap_err()
            .contains(".key"));
        assert!(resolve_embed(Some(&note), "img")
            .unwrap_err()
            .contains("extension"));
    }

    #[cfg(unix)]
    #[test]
    fn keeps_symlinks_permissions_and_read_only_files() {
        use std::os::unix::fs::{symlink, PermissionsExt};
        let dir = dir("meta");
        let (real, link) = (dir.join("real.md"), dir.join("link.md"));
        fs::write(&real, "a").unwrap();
        fs::set_permissions(&real, fs::Permissions::from_mode(0o600)).unwrap();
        symlink(&real, &link).unwrap();

        write(&link, "b", None).unwrap();
        assert!(fs::symlink_metadata(&link)
            .unwrap()
            .file_type()
            .is_symlink());
        assert_eq!(read(&real).unwrap(), "b");
        assert_eq!(
            fs::metadata(&real).unwrap().permissions().mode() & 0o777,
            0o600
        );

        fs::set_permissions(&real, fs::Permissions::from_mode(0o400)).unwrap();
        assert!(write(&real, "c", None).is_err());
        assert_eq!(read(&real).unwrap(), "b");
    }
}
