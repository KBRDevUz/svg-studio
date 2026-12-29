# SVG Studio

A Rust-first cross-platform creative design studio for editable vector artwork and motion. This repository starts with a **foundation development build**, not a completed commercial-grade release.

## Run the browser editor

Requires Node.js 22+ and npm.

```sh
npm ci
npm run dev
```

Open the printed localhost URL. Use the left tool rail to draw; the Layers panel and right inspector edit the canonical document. Choose **File → Open editable example** to inspect a fully editable original poster. Projects recover locally after edits; Save downloads a portable `.svgstudio` JSON document. Export outputs SVG or transparent PNG for the active artboard.

## Desktop

Install stable Rust and the relevant [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/).
```sh
npm ci
npm run desktop
npm run desktop:build
```
Tauri packages the shared frontend and validates project files through the Rust document crate. Bundles are written under `target/release/bundle`. CI attempts Windows, macOS and Linux builds. Status depends on the corresponding runner; no installer is claimed verified until CI succeeds.

## Implemented foundation

- Rectangles, rounded rectangles, ellipses, lines, polygons, stars, editable text and vector paths.
- Select, multi-select, move, resize supported geometry, rotate, pencil and Bézier pen (drag for handles), path-node and handle editing, pan, zoom, grid and snap.
- Artboards with independent layer stacks, visibility, lock, reorder, duplicate, delete, search.
- Fill, stroke, linear/radial multi-stop gradient, opacity, basic type properties.
- Undo/redo, local recovery, versioned project file import/save; strict SVG subset import including supported gradients/transforms, SVG/PNG export.
- Basic timeline playback and linear keyframes for X, Y, rotation and opacity.
- Light and dark theme; offline browser app shell with manifest and service worker.

SVG import intentionally rejects unsupported complex SVG rather than executing imported code or discarding unknown visual effects. Native documents are the fidelity-preserving format. The browser uses local storage for recovery, not encrypted credential storage. Desktop uses file picker/download UI in this phase.

## Testing

```sh
npm test
npm run build
npx playwright install chromium
npm run test:e2e
cargo test -p svgstudio-document-model
```

## Development roadmap

[Architecture](docs/architecture.md) · [Roadmap](docs/roadmap.md)

Not yet implemented: full vector boolean operations, professional brush/paint catalog, advanced color profiles and typography, full animation curves and export formats, Sketch round-trip, AI providers, MCP transports and WASM plugins. These require actual tested subsystems, not inactive UI controls.
