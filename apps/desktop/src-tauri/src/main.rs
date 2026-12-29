#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
#[tauri::command]
fn validate_project(raw: String) -> Result<(), String> {
    svgstudio_document_model::Document::from_json(&raw).map(|_| ())
}
fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![validate_project])
        .run(tauri::generate_context!())
        .expect("SVG Studio desktop startup failed");
}
