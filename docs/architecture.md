# Architecture

SVG Studio is an offline-first creative editor with a versioned typed document, shared React/TypeScript editing surfaces and a Rust Cargo workspace. The document model stores objects rather than a flattened SVG string. Rust currently validates native documents and serves the stdio MCP snapshot interface; the browser uses the TypeScript model. Geometry, brush generation, color, animation and file adapters currently execute in the TypeScript frontend. Full Rust/WASM engine parity is a future milestone, not yet a runtime dependency.

## Modules and data flow

- **Document:** model.ts and the native document-model crate define editable artboards, shapes, anchors, appearance, groups, brush metadata, embedded images and keyframes. A validated edit replaces a document revision, supporting undo/redo.
- **Interaction:** App, Canvas, Inspector, LayerTree and Timeline provide editing surfaces and document-space transforms independent of zoom.
- **Geometry:** geometry.ts and pathEditing.ts implement shape-to-node conversion, anchor editing, alignment/distribution and polygon clipping. Brush generation is deterministic for a saved seed and input samples.
- **Appearance:** color.ts, BrushStudio and ColorStudio implement procedural strokes, color transforms and palette operations. These are separate from the document schema.
- **Rendering:** SVG primitives and explicit transforms render interactive artwork. Export serializes a generated SVG; raster output uses isolated canvas rasterization. A future rendering backend can move heavy work to Canvas/WebGPU.
- **Formats:** format.ts and sketch.ts decode supported data into the canonical model and report unsupported content. Images are bounded embedded data URIs.
- **Motion:** easing.ts, model and Timeline evaluate keyframes; animationExport.ts creates bounded frame and supported CSS animation outputs.
- **Automation:** aiProviders.ts and mcp.ts own protocol and network logic. operations.ts validates the closed edit vocabulary; proposals are reviewed against the current document, cannot edit locked objects or run arbitrary code, and are committed as a single history transaction.
- **Plugins:** pluginFormat validates ZIP structure, permissions and WASM memory; pluginWorker executes without host imports in a time-limited Worker. IndexedDB persists packages, but restored packages start disabled.
- **Platform:** Tauri shell shares the editor; browser recovery is local storage. Atomic native save, OS vault and mobile platform adapters are planned.

## Security boundaries

No imported SVG DOM is mounted. Native and imported data are validated before rendering. AI/MCP endpoints use HTTPS or explicit loopback HTTP, bounded responses, timeouts, no redirects, and explicit approval. Credentials are not serialized into documents. The plugin worker receives a bounded snapshot only, no credentials or arbitrary access to filesystem, host network or host commands. Browser CSP permits the required worker/WASM execution without enabling arbitrary JavaScript eval. No sandbox should be regarded as an absolute security guarantee.

Schema evolution requires cross-runtime fixtures. Test import complexity, serialization parity, undoability and export fidelity before releasing a new schema.
