# SVG Studio

<img src="frontend/public/logo.webp" alt="SVG Studio logo" width="112">

**Open-source vector design, illustration, motion and creative automation studio.**

SVG Studio brings editable vector artwork, procedural brushes, color exploration, keyframe motion, design-file import, AI-assisted edits and extensible workflows into one cross-platform application. It is maintained in the [KBRDevUz/svg-studio](https://github.com/KBRDevUz/svg-studio) repository and uses a shared TypeScript/React workspace with a Rust core and Tauri 2 desktop shell.

[O‘zbekcha](README.uz.md) · [Architecture](docs/architecture.md) · [Compatibility](docs/compatibility.md) · [AI, MCP & plugins](docs/automation.md) · [Roadmap](docs/roadmap.md) · [GNU GPL v3](LICENSE)

> **Development status:** 0.1.0 development source, not a finished production release. The current source contains the working features listed below. Platform packages, external providers and full professional-format interoperability require further QA. Production builds are deliberately gated while the requested feature work continues.

## Who it is for

Illustrators, graphic and icon designers, UI designers, motion designers, developers creating SVG assets and creators who want to retain editable source rather than flattening their artwork. The long-term goal is a professional creative environment, not a recreation of any proprietary application's interface.

## What you can do today

| Workspace | Implemented capabilities |
| --- | --- |
| Vector design | Rectangles, rounded rectangles, ellipses, circles, lines, polygons, stars, triangles, spirals, arcs, rings, text, pencil and cubic Bézier pen. Node/handle editing, convert primitives to nodes, insert, remove, corner, smooth, reverse, split, join and simplify supported paths. |
| Geometry | Adaptive Bézier subdivision, SVG path normalization (including elliptical arcs), native Rust flattening and metrics, union/subtraction/intersection/XOR, compound paths, rotated/flipped geometry and alignment/distribution. Curved booleans remain polygonal approximations. |
| Document | Multiple named pages and artboards, editable object stacks, nested group paths, search, visibility, locks, reorder, duplicate, undo/redo, local recovery and portable versioned project files. |
| Appearance | Solid fills, independent fill/stroke opacity, gradients with editable alpha and geometry, caps/joins/dashes, shadows, blur, blend modes, flipping, font family/weight/italic/alignment/spacing and decorations. |
| Brush Studio | 48 procedural vector presets; size, opacity, spacing, aspect, rotation, scatter, jitter, density, taper, pressure, smoothing and grain controls; pressure/tilt capture where hardware exposes them; custom preset save/import/export and stroke regeneration. |
| Color Studio | HEX, RGB, HSL, HSV, HWB, Lab, LCH, OKLab, OKLCH and approximate CMYK conversion; color harmony, shades/tints, mixing, contrast, saved palettes, color sampling, fill and batch replacement; embedded-raster palette extraction. |
| Animation | Timeline playback, preview, duration/FPS, stepping, zoom, per-layer numeric keyframes, custom cubic easing and preset easing, duplicate/delete and keyframe value editing; animated SVG for supported properties and PNG frame ZIP. |
| Import | Strict supported SVG subset, embedded PNG/JPEG/WebP/GIF images, native project files, and local Sketch ZIP/JSON conversion with compatibility report, shared styles, supported symbol expansion, text, gradients, effects and compound geometry. |
| Export | SVG, PNG, native project, animated SVG (supported transform and opacity animation), PNG frame sequence, brush presets and editable Sketch ZIP export with compatibility report. The Sketch writer is schema-tested against pinned v146; native Sketch runtime fidelity is not yet verified. |
| AI Studio | 15 provider presets across 5 API protocols, model discovery, configurable endpoint/model, streaming/stop, 34 prompt templates, structured edit proposals with explicit review, rejection and undo. |
| MCP | Streamable HTTP client, initialization, tool/resource/prompt discovery, calls and audit; Rust stdio snapshot server with read-only discovery and structured proposals. |
| Plugin Studio | Local .svgplugin ZIP installation, manifest/API checks, session enablement, bounded isolated WASM worker, explicit approval, JSON proposals and uninstall. |
| Workspace | Graphite/crimson and light themes, Design/Motion/Paint layouts, project hub, local recent snapshots, command palette, local assets/style tokens, configurable panels, pan/zoom/grid/snapping, SVG and Canvas2D viewports. Canvas2D supports spatial culling and hit testing; SVG remains the default. Shared desktop/web UI, offline PWA shell and supplied app logo. |

See [compatibility and known limitations](docs/compatibility.md) before relying on an interoperability or export workflow.

## Sketch and graphics workflow

Open a local .sketch file through File/Open or drag-and-drop. Review the compatibility report, select an artboard and edit supported objects. Use **Export → Export Sketch** to generate a new ZIP document with editable pages, artboards, layers, paths, text and embedded images. The export report lists approximations or unsupported properties; click **Download .sketch**. Symbols and shared styles are resolved into editable artwork on import rather than maintained as live Sketch references. Always retain your original file.

Use the renderer switch or Workspace settings to switch between SVG and Canvas2D. The Canvas2D layer draws the document while the SVG overlay preserves editor interactions. Use Object → Flatten curves (0.25 px) for adaptive curve flattening (native Rust in desktop, TypeScript in browser). Design, Motion and Paint layouts expose different editing panels; Paint remains procedural vector painting, not a physical raster brush engine. Ctrl/Cmd+K opens command search, and the project hub holds templates and local recent snapshots. The Asset Library stores reusable local layer copies and style tokens; these are not live linked components.

## Quick start

### Browser development

Install Node.js 22+ and npm. Use a modern browser.

```sh
git clone https://github.com/KBRDevUz/svg-studio.git
cd svg-studio
npm ci
npm run dev
```

Open the printed local URL. Choose **File → Open editable example**, or select a drawing tool and drag inside the artboard. The Layers panel manages object selection and grouping; the inspector controls geometry and appearance. **Draw**, **Object**, **Arrange**, **Studio**, **Animation**, **AI**, **MCP** and **Plugins** expose specialized commands. Save the editable source as a .svgstudio file before exporting.

### Desktop development

Install stable Rust, Node.js 22+, and the platform-specific [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/). Windows needs the C++ build tooling and WebView2, macOS needs developer tools, and Linux needs the Tauri WebKitGTK development packages.

```sh
npm ci
npm run desktop
```

The desktop app uses the same editor and native Rust project validation. The current file-picker/download workflow is shared with the browser.

### Production packaging (maintainer-controlled)

These commands are documented for the eventual release; they do not publish a release.

```sh
npm run build
npm run desktop:build
```

Desktop bundles normally appear in `target/release/bundle/` for the host platform. GitHub Actions has a **manual** SVG Studio CI workflow for web, Rust, Windows x64, Linux x64 and macOS. Do not assume a verified installer exists until its platform build and runtime checks pass. No signing, notarization or mobile release is claimed.

## Core workflows

1. **Create:** Draw shapes or paths; convert supported primitives into editable nodes; use Brush Studio for procedural strokes.
2. **Organize:** Add artboards, search/group/lock layers, align or distribute your selections, or use boolean operations on closed filled geometry.
3. **Style:** Adjust fill/stroke/gradient; explore color representations and palettes.
4. **Animate:** Select a layer, add a property keyframe at the playhead, adjust its values/easing, preview and export supported animation.
5. **Import:** Open a native project, SVG, image or supported Sketch file. Review the import report rather than assuming complete fidelity.
6. **Automate:** Configure a provider or explicit MCP endpoint. Review model/plugin proposals before changing the current document.
7. **Save:** Download a native editable copy and export deliverable art separately. Local recovery is not a replacement for backups.

### Shortcuts

| Key | Action |
| --- | --- |
| V / A | Selection / node editing |
| R / O / P / B | Rectangle / ellipse / pen / pencil |
| J / I / F / H | Brush / eyedropper / fill / pan |
| Enter / Shift+Enter | Finish pen path / close path |
| Ctrl or Cmd + S | Save |
| Ctrl or Cmd + K | Command palette |
| Space (hold) | Temporary pan |
| Ctrl or Cmd + C / V | Copy / paste selected artwork |
| Ctrl or Cmd + Z | Undo |
| Ctrl or Cmd + Shift + Z | Redo |
| Ctrl or Cmd + G / Shift+G | Group / ungroup |
| Delete | Delete selection |

## Native project and privacy

The versioned .svgstudio format stores artboards, geometry, groups, appearance, embedded raster data, brush stroke parameters and animation tracks as an editable document. It does not store service tokens. The editor uses local recovery; keep exported backup copies. SVG import is deliberately restricted and rejects active or unsupported content. Sketch ZIP processing has limits and reports unsupported layers. No cloud synchronization infrastructure, account requirement, automatic AI uploads, or marketplace is implemented.

AI and MCP are optional network features. Provider credentials are session-only; requests are sent to the endpoint you explicitly configure. HTTPS or explicit loopback HTTP is required. Browser/WebView CORS and local model configuration can affect connectivity. Review the displayed context and edits, and never put sensitive data in prompts or endpoint URLs. The app does not yet provide an OS credential vault.

## Repository layout

```text
apps/desktop/src-tauri/    Tauri application and permissions
frontend/src/              React editor, interaction and feature modules
frontend/public/           PWA assets and service worker
crates/document-model/     Native canonical schema and validation
crates/geometry/           Adaptive curve flattening and cubic metrics
crates/mcp-core/           Rust stdio MCP snapshot server
plugins/example-rectangle/ Example WASM plugin source and manifest
tests/                     Playwright browser workflows
docs/                      Architecture, formats, automation and roadmap
.github/workflows/         Manually dispatched platform CI
```

## Development checks

```sh
npm run check
npm test
npx playwright install chromium
npm run test:e2e
cargo test --locked -p svgstudio-document-model -p svgstudio-mcp -p svgstudio-geometry
```

Development checks are distinct from release/package builds. Add regression tests for model changes, geometry, import validation, undo/redo, export and security. Do not commit credentials, generated bundles or private user projects. See the [contribution guide](CONTRIBUTING.md).

## License

Copyright © 2026 SVG Studio contributors (KBRDevUz).

SVG Studio source is licensed under the **GNU General Public License, version 3 only (SPDX: GPL-3.0-only)**. The complete license is included in [LICENSE](LICENSE). You may use, study, modify and redistribute the software under its terms. When conveying modified covered software, follow the GPL's corresponding-source and licensing conditions. Using the editor does not by itself impose the GPL on your original designs. Third-party dependencies have their own applicable licenses; keep their notices when distributing. The software is provided without warranty as described in the license.

## Contributing and support

Report reproducible issues in [GitHub Issues](https://github.com/KBRDevUz/svg-studio/issues). Include platform, version/commit, steps, expected/actual result and a non-confidential minimal sample. Read the [roadmap](docs/roadmap.md) before adding a new feature, and the [security policy](SECURITY.md) for vulnerabilities.
