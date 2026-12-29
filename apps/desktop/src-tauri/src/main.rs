#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
#[tauri::command]
fn validate_project(raw: String) -> Result<(), String> {
    svgstudio_document_model::Document::from_json(&raw).map(|_| ())
}
#[tauri::command]
fn flatten_geometry(points:Vec<svgstudio_document_model::Point>,closed:bool,tolerance:f64)->Result<Vec<svgstudio_document_model::Point>,String>{
    svgstudio_geometry::flatten_path(&points,closed,tolerance)
}
#[tauri::command]
fn geometry_metrics(points:Vec<svgstudio_document_model::Point>,closed:bool,tolerance:f64)->Result<svgstudio_geometry::Metrics,String>{
    svgstudio_geometry::metrics(&points,closed,tolerance)
}
fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![validate_project,flatten_geometry,geometry_metrics])
        .run(tauri::generate_context!())
        .expect("SVG Studio desktop startup failed");
}
