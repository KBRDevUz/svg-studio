# Architecture

SVG Studio is an offline-first creative editor with a versioned typed document, shared React/TypeScript editing surfaces and a Rust Cargo workspace. The document model stores objects rather than a flattened SVG string. Rust validates native documents, provides adaptive Bézier flattening and cubic bounds/length metrics, and serves the stdio MCP snapshot interface; the browser uses the TypeScript model. The frontend also implements adaptive curve geometry, brush generation, color, animation and file adapters. Desktop flattening invokes Rust; the browser has a TypeScript fallback. Full Rust/WASM engine parity is a future milestone, not yet a runtime dependency.

## Modules and data flow

- **Document:** model.ts and the native document-model crate define editable artboards, shapes, anchors, appearance, groups, brush metadata, embedded images and keyframes. A validated edit replaces a document revision, supporting undo/redo.
- **Interaction:** App, Canvas, Inspector, LayerTree and Timeline provide editing surfaces and document-space transforms independent of zoom.
- **Geometry:** geometry.ts and pathEditing.ts implement shape-to-node conversion, anchor editing, alignment/distribution and polygon clipping. Brush generation is deterministic for a saved seed and input samples.
- **Appearance:** color.ts, BrushStudio and ColorStudio implement procedural strokes, color transforms and palette operations. These are separate from the document schema.
- **Rendering:** SVG primitives and explicit transforms render interactive artwork. Export serializes a generated SVG; raster output uses isolated canvas rasterization. The optional Canvas2D renderer uses Path2D with a scene spatial index and SVG interaction overlay. renderGpu.ts implements WebGL2 GLSL shape distance coverage, bounded triangulation, gradient stops, premultiplied source-over composition and a bounded 64 MiB texture cache. Unsupported geometry/effects use ordered raster runs; destination-dependent blends use Canvas2D composition. Context loss falls back; WebGPU remains future work.
- **Raster paint:** rasterPaint.ts owns a bounded RGBA8 pixel buffer, brush sampling, filters, selection, flood fill, clone, and reversible 64-pixel tiles. RasterPaintStudio commits a PNG image layer only on explicit Apply; document history retains that revision.
- **Clipping & text:** clipping.ts converts outline regions to normalized layer coordinates; renderers and SVG/Sketch adapters preserve supported clipping. richText.ts segments validated UTF-16 text ranges and base styles; Canvas and SVG render supported font settings.
- **Formats:** format.ts and sketch.ts decode supported data into the canonical model and report unsupported content. sketchExport.ts writes editable Sketch document/page/meta/user JSON and image entries to ZIP, with a compatibility report. Images are bounded embedded data URIs; Sketch exporter deduplicates identical bitmaps and reconstructs compatible shared style references and masks. batchExport.ts writes all artboards with a manifest.
- **Motion:** easing.ts, model and Timeline evaluate keyframes; animationExport.ts creates bounded frame and supported CSS animation outputs.
- **Automation:** aiProviders.ts and mcp.ts own protocol and network logic. operations.ts validates the closed edit vocabulary; proposals are reviewed against the current document, cannot edit locked objects or run arbitrary code, and are committed as a single history transaction.
- **Plugins:** pluginFormat validates ZIP structure, permissions and WASM memory; pluginWorker executes without host imports in a time-limited Worker. IndexedDB persists packages, but restored packages start disabled.
- **Platform:** Tauri shell shares the editor; browser recovery is local storage with an IndexedDB quota fallback; workspace.ts stores preferences, local asset/style copies and IndexedDB recent document snapshots. Atomic native save, OS vault and mobile platform adapters are planned.

## Security boundaries

No imported SVG DOM is mounted. Native and imported data are validated before rendering. AI/MCP endpoints use HTTPS or explicit loopback HTTP, bounded responses, timeouts, no redirects, and explicit approval. Credentials are not serialized into documents. The plugin worker receives a bounded snapshot only, no credentials or arbitrary access to filesystem, host network or host commands. Browser CSP permits the required worker/WASM execution without enabling arbitrary JavaScript eval. No sandbox should be regarded as an absolute security guarantee.

Schema evolution requires cross-runtime fixtures. Test import complexity, serialization parity, undoability and export fidelity before releasing a new schema.
