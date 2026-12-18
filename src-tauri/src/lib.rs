mod file;

use std::path::PathBuf;

#[tauri::command]
fn read_document(path: PathBuf) -> Result<String, String> {
    file::read(&path)
}

#[tauri::command]
fn write_document(
    path: PathBuf,
    contents: String,
    expected: Option<String>,
) -> Result<&'static str, String> {
    Ok(match file::write(&path, &contents, expected.as_deref())? {
        file::Written::Saved => "saved",
        file::Written::Conflict => "conflict",
    })
}

/// The stock macOS "Quit" item ends the process without telling the window,
/// which would lose unsaved text. This menu closes the window instead.
#[cfg(target_os = "macos")]
fn menu(app: &tauri::AppHandle) -> tauri::Result<tauri::menu::Menu<tauri::Wry>> {
    use tauri::menu::{Menu, MenuItem, PredefinedMenuItem as Item, Submenu};

    let entry =
        |id: &str, label: &str, keys: &str| MenuItem::with_id(app, id, label, true, Some(keys));

    Menu::with_items(
        app,
        &[
            &Submenu::with_items(
                app,
                "Milo",
                true,
                &[
                    &Item::about(app, None, None)?,
                    &Item::separator(app)?,
                    &entry("settings", "Customize…", "Cmd+,")?,
                    &Item::separator(app)?,
                    &Item::hide(app, None)?,
                    &Item::hide_others(app, None)?,
                    &Item::separator(app)?,
                    &entry("quit", "Quit Milo", "Cmd+Q")?,
                ],
            )?,
            &Submenu::with_items(
                app,
                "File",
                true,
                &[
                    &entry("new", "New", "Cmd+N")?,
                    &entry("open", "Open…", "Cmd+O")?,
                    &Item::separator(app)?,
                    &entry("save", "Save", "Cmd+S")?,
                    &entry("save-as", "Save As…", "Cmd+Shift+S")?,
                ],
            )?,
            &Submenu::with_items(
                app,
                "Edit",
                true,
                &[
                    &MenuItem::with_id(app, "undo", "Undo", true, None::<&str>)?,
                    &MenuItem::with_id(app, "redo", "Redo", true, None::<&str>)?,
                    &Item::separator(app)?,
                    &Item::cut(app, None)?,
                    &Item::copy(app, None)?,
                    &Item::paste(app, None)?,
                    &Item::select_all(app, None)?,
                ],
            )?,
        ],
    )
}

pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![read_document, write_document]);

    #[cfg(target_os = "macos")]
    let builder = builder.menu(menu).on_menu_event(|app, event| {
        use tauri::{Emitter, Manager};
        match (event.id().as_ref(), app.get_webview_window("main")) {
            ("quit", Some(window)) => drop(window.close()),
            ("quit", None) => app.exit(0),
            (id, _) => drop(app.emit("menu", id)),
        }
    });

    builder
        .run(tauri::generate_context!())
        .expect("error while running Milo");
}
