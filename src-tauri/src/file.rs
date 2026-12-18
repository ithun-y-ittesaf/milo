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
