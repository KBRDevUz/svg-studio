# Architecture
The editor is offline-first. A versioned canonical JSON document stores editable artboards, objects, geometry, appearance and animation tracks; native files are not flattened SVG. Every interaction creates an undoable document revision. Browser and desktop share React interaction code; a Rust workspace owns the native model and validation, with the matching TypeScript representation for offline browser editing. Schema evolution requires cross-runtime fixtures. WASM parity is a follow-up, not yet a runtime dependency.

The interactive renderer uses SVG primitives and explicit transforms, separate from hit testing and export. PNG uses an isolated canvas rasterization of generated SVG. The future renderer contract adds Canvas/WebGPU without changing the document. Coordinate transforms remain document-space, independent of viewport zoom.

## Extension contracts
- File adapters implement decode(bytes) -> document + compatibility report and encode(document, options) -> bytes + report. Strictly supported SVG subset; reject unsupported geometry/transforms rather than silently flattening. Sketch will use a versioned ZIP/JSON adapter with bounded extraction and preservation of original metadata.
- AI providers implement discoverModels, testConnection, stream(request, abort). Model output must parse into schema-validated operations, shown in a diff before explicit application. No executable model code. Browser keys session-only; desktop secure OS vault before persistence.
- MCP sessions have capabilities: document.read, document.propose, document.write, export, external.network and filesystem. Default read-only and explicit user approval for sensitive actions; record operation and outcome in audit log. No arbitrary host command execution.
- Plugin sandbox receives scoped read snapshots and validated proposed operations, not native memory, network, credentials or arbitrary host filesystem. Manifest includes API version and requested capabilities. WASM runtime, permission prompt and revocation must precede execution.
- Storage adapters use schema version validation and atomic writes; browser recovery uses local storage with explicit recovery affordance. Native save dialog/atomic disk writing is planned; current UI uses file pick and download.

## Security boundaries
SVG import parses content into a restricted typed model; no imported DOM is mounted, no external refs or scripts are accepted. Native document parsing is bounded and validated. Never serialize credentials into project data. Use explicit reports for unsupported imports.
