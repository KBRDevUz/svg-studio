# SVG Studio

<img src="frontend/public/logo.webp" alt="SVG Studio logo" width="112">

**Open-source vector design, illustration, motion and creative automation studio.**

SVG Studio brings editable vector artwork, procedural brushes, color exploration, keyframe motion, design-file import, AI-assisted edits and extensible workflows into one cross-platform application. It is maintained in the [KBRDevUz/svg-studio](https://github.com/KBRDevUz/svg-studio) repository and uses a shared TypeScript/React workspace with a Rust core and Tauri 2 desktop shell.

[O‘zbekcha](README.uz.md) · [Architecture](docs/architecture.md) · [Compatibility](docs/compatibility.md) · [AI, MCP & plugins](docs/automation.md) · [Studio UI, fonts & installers](docs/custom-ui.md) · [Motion workflow](docs/motion-workflow.md) · [Roadmap](docs/roadmap.md) · [GNU GPL v3](LICENSE)

> **Development status:** [v0.1.0 first public preview](https://github.com/KBRDevUz/svg-studio/releases/tag/v0.1.0) was published on 2026-12-29 with Windows, Linux, both macOS architectures, web, source and SHA-256 checksums. This is a pre-release, not a stable release. Native GPU drivers, external providers, and full professional-format interoperability still require further QA.

## Who it is for

Illustrators, graphic and icon designers, UI designers, motion designers, developers creating SVG assets and creators who want to retain editable source rather than flattening their artwork. The long-term goal is a professional creative environment, not a recreation of any proprietary application's interface.

## What you can do today

| Workspace           | Implemented capabilities                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vector design       | Rectangles, rounded rectangles, ellipses, circles, lines, polygons, stars, triangles, spirals, arcs, rings, text, pencil and cubic Bézier pen. Node/handle editing, convert primitives to nodes, insert, remove, corner, smooth, reverse, split, join and simplify supported paths.                                                                                                                                                                                                                                                                            |
| Geometry            | Adaptive Bézier subdivision, SVG path normalization (including elliptical arcs), native Rust flattening and metrics, union/subtraction/intersection/XOR, compound paths, rotated/flipped geometry and alignment/distribution. Curved booleans and outline clips remain polygonal approximations. Outline clipping supports selected layers and release.                                                                                                                                                                                                        |
| Document            | Multiple named pages and artboards, editable object stacks, nested group paths, search, visibility, locks, reorder, duplicate, undo/redo, local recovery and portable versioned project files.                                                                                                                                                                                                                                                                                                                                                                 |
| Appearance          | Solid fills, independent fill/stroke opacity, gradients with editable alpha and geometry, caps/joins/dashes, shadows, blur, blend modes, flipping, font family/weight/italic/alignment/spacing and decorations, and editable color/size ranges in rich text, custom local font library (TTF/OTF/WOFF/WOFF2).                                                                                                                                                                                                                                                                                                   |
| Brush Studio        | 48 procedural vector presets with live preview cards, pressure test surface and category/search; size, opacity, spacing, aspect, rotation, scatter, jitter, density, taper, pressure, smoothing and grain controls; pressure/tilt capture where hardware exposes them; custom preset save/import/export and stroke regeneration.                                                                                                                                                                                                                                                                                                  |
| Raster Paint Studio | Actual RGBA8 pixels, 45 pixel tools, up to 12 editable raster layers, 12 blend modes, opacity, visibility, lock, reorder, duplicate, merge, per-layer imports, selection masks and chronological tile undo/redo. Seven material-aware paint tools model wetness, pigment thickness, viscosity, paper absorption/granulation, gravity-driven flow, diffusion and evaporation. Working surfaces up to 1536 × 1536; memory and encoded budgets apply.                                                                                                             |
| Color Studio        | HEX, RGB, HSL, HSV, HWB, Lab, LCH, OKLab, OKLCH and approximate CMYK conversion; color harmony, shades/tints, mixing, contrast, saved palettes, color sampling, fill and batch replacement; embedded-raster palette extraction.                                                                                                                                                                                                                                                                                                                                |
| Animation           | Frame-snapped timeline, draggable keyframes, playback speed and persistent In/Out work area, Auto-key inspector, per-layer numeric channels, interactive cubic easing graph with bounded overshoot and step curves, track/board retiming and reversal, animation-preserving duplication, marker controls; animated SVG, GIF, WebM/MP4 and PNG frame ZIP with timing manifest, full or selected range.                                                                                                                                                                                                                                                                                                                            |
| Live components     | Document-local masters, variants, linked instances across artboards, field overrides/reset/detach, master promotion and five responsive constraint modes per axis. Supported Sketch symbols round-trip as native masters and instances; unsupported instances export as editable groups.                                                                                                                                                                                                                                                                       |
| Import              | Strict supported SVG subset, embedded PNG/JPEG/WebP/GIF images, native project files, and local Sketch ZIP/JSON conversion with compatibility report, outline and supported gradient/bitmap alpha mask chains, shared style references, nested supported symbol overrides, mixed text runs, gradients, effects, artboard positions and compound geometry.                                                                                                                                                                                                      |
| Export              | SVG, PNG, native project, animated SVG (sampled transform and geometry animation), animated GIF, WebM (VP8/VP9) and MP4 (when native H.264 encoding is available), PNG frame sequence, brush presets, all-artboard SVG/PNG ZIP with manifest, and editable Sketch ZIP export with compatibility report. The Sketch writer is schema-tested against pinned v146; native Sketch runtime fidelity is not yet verified.                                                                                                                                                                                                                           |
| AI Studio           | 15 provider presets across 5 API protocols, model discovery, configurable endpoint/model, streaming/stop, 34 prompt templates, structured edit proposals with explicit review, rejection and undo.                                                                                                                                                                                                                                                                                                                                                             |
| MCP                 | Streamable HTTP client, initialization, tool/resource/prompt discovery, calls and audit; Rust stdio snapshot server with read-only discovery and structured proposals.                                                                                                                                                                                                                                                                                                                                                                                         |
| Plugin Studio       | Local .svgplugin ZIP installation, manifest/API checks, session enablement, bounded isolated WASM worker, explicit approval, JSON proposals and uninstall.                                                                                                                                                                                                                                                                                                                                                                                                     |
| Workspace           | Original graphite/crimson and light themes, custom accessible form controls, dropdowns, color pickers and dialogs, desktop window chrome, Design/Motion/Paint layouts, project hub, local recent snapshots, command palette, local assets/style tokens, configurable panels, pan/zoom/grid/snapping, SVG, Canvas2D, WebGL2 and WebGPU viewports. GLSL and WGSL render supported vector geometry directly on GPU; WebGL2 and WebGPU also cache native bitmap textures. Complex layers use ordered raster composition and automatic fallback. Spatial culling and hit testing; SVG remains the default. Shared desktop/web UI, offline PWA shell and supplied app logo. |

See [compatibility and known limitations](docs/compatibility.md) before relying on an interoperability or export workflow.

### Raster tool catalog (45)

| Group                       | Tools                                                                                                                                                                   |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Painting (8)                | Brush, Pixel pencil, Airbrush, Marker, Chalk, Spray, Pattern brush, Eraser                                                                                              |
| Retouching (15)             | Smudge, Blur, Sharpen, Dodge, Burn, Sponge, Desaturate, Saturate, Clone stamp, Healing brush, Pixelate, Color replacement, Noise brush, Contrast brush, Threshold brush |
| Fill and geometry (9)       | Flood fill, Linear gradient, Radial gradient, Angle gradient, Line, Rectangle outline, Ellipse outline, Filled rectangle, Filled ellipse                                |
| Selections and sampling (6) | Eyedropper, Rectangular selection, Lasso selection, Elliptical selection, Magic wand, Move selected pixels                                                              |
| Material paint (7)          | Watercolor, Oil paint, Gouache, Wet blend, Dry brush, Water wash, Pigment lift                                                                                          |

Brushes edit bounded RGBA8 pixels; selection masks constrain edits, and moving selection pixels participates in tile undo/redo. Preset appearances are procedural, and the healing brush uses local color correction rather than content-aware inpainting. The document stores a native editable raster stack plus its composite PNG for interoperable vector/SVG/Sketch rendering. Native projects retain source pixels, layer parameters, wetness and pigment thickness. The local approximation is not a computational-fluid-dynamics or spectral pigment solver. Merge Down bakes two Normal layers into one RGB/alpha result and resets their physical material state.

### Offline Icon Studio

Open **Studio → Icon Studio** or the library icon in the tool rail. Search **1,544 Lucide icons** locally, filter by category, favorite icons, and configure color, size, stroke weight, caps, joins and spacing. Select up to 100 icons and insert centered editable Bézier groups in one undoable transaction, or export an individual SVG or a ZIP with individual SVGs, reusable symbols and license notices. The catalog is generated from the exact lockfile dependency and loaded on demand; the production offline cache also includes it. See [Icon Studio](docs/icon-studio.md).

## Sketch and graphics workflow

Open a local .sketch file through File/Open or drag-and-drop. Review the compatibility report, select an artboard and edit supported objects. Use **Export → Export Sketch** to generate a new ZIP document with editable pages, artboards, layers, paths, text and embedded images. The export report lists approximations or unsupported properties; click **Download .sketch**. Symbol instances resolve to editable artwork, including supported nested text/visibility/style/symbol overrides. Shared style names and associations are preserved for export; changed styles split as necessary rather than silently reusing a mismatched appearance. Supported unrotated uniformly scaled symbols and simple responsive vector/bitmap instances become linked components; masters are imported into the document library. Native Sketch export writes compatible masters and instances with text, visibility, bitmap and compatible shared layer/text style overrides. Unsupported transforms and overrides are flattened into editable groups and reported. Five responsive modes map to native six-bit Sketch resizing constraints; variant families also use custom metadata. Outline and supported solid, gradient and bitmap alpha masks import as independent per-layer snapshots and export as editable native Sketch mask groups. Up to four alpha snapshots per layer; complex or sheared mask sources are reported. Raster Paint stacks round-trip through custom metadata and deduplicated PNG archive entries; other applications see the standard composite bitmap. Mixed text range font, size, color and kerning are retained where representable. Artboard positions and bitmap deduplication are preserved. Always retain your original file.

Use **View → GPU WebGL2 renderer**, **GPU WebGPU renderer**, or Workspace settings to choose among four independent viewport modes. GLSL and WGSL directly render rounded rectangles, ellipses, tessellated simple closed shapes and gradients; WebGL2 also draws cached bitmap textures. WebGPU batches consecutive supported layers and directly draws supported bitmap quads with a premultiplied, pin-aware 64 MiB / 48-entry LRU cache (16 MiB per bitmap), decode admission and bounded concurrent decoding. Identical images share a texture; GPU completion fences protect in-use resources. Consecutive identical bitmap textures are drawn using instances; geometry caches are bounded to 4096 entries per renderer. It also uses bounded uploads for ordered raster runs. Text, complex paths, masks and effects use ordered Canvas2D fallback layers; non-normal blend scenes are composited consistently using Canvas2D. Context or device loss, unavailable adapters or validation errors fall back to Canvas2D. WebGPU exposes a retry action. The footer displays GPU and raster layer counts. The SVG overlay preserves editor interaction. Use Object → Flatten curves (0.25 px) for adaptive curve flattening (native Rust in desktop, TypeScript in browser). Design, Motion and vector Paint layouts expose different editing panels. Open **Studio → New raster paint layer** or **Edit selected raster layer** to work on real pixels in Raster Paint Studio. The Raster button edits an unlocked selected image or starts a transparent artboard-sized layer. Each working stroke and layer operation is reversible; apply once to commit a composite PNG and source stack to document undo/redo. Add/import layers, change 12 blend modes, select, name, lock, hide, reorder, duplicate and merge. The physical panel exposes water, viscosity, pigment load, paper grain, absorption, granulation, horizontal/vertical paper tilt, simulated drying and diffusion after a stroke or manually. The approximate pigment mixing uses RGB-channel Kubelka–Munk reflectance and wet flow uses bounded local transport. Large surfaces are scaled down with a visible warning; original pixels remain unchanged until Apply. There are up to 12 layers within a 72 MiB source pixel/material and 64 MiB history budget, and a 12,000,000-character encoded stack cap. Use Object → Alpha mask to top selected layer for solid, gradient or bitmap snapshots (release with the corresponding Object command), and Object → Clip to top selected shape to create normalized outline clips from closed geometry, and Release outline clip to remove them. Ctrl/Cmd+K opens command search, and the project hub holds templates and local recent snapshots. The Asset Library stores independent reusable layer copies and style tokens. **Studio → Live Components** creates masters from contiguous unlocked layers, inserts linked instances, promotes edits to a master, saves variants, switches variants, resets overrides, adjusts responsive layer constraints, and detaches instances. Generic duplicate/paste creates independent copies. The distinct native project format retains linked definitions and overrides. Color Studio provides RGB matrix ICC/ICM import, sRGB/P3/Adobe RGB proof targets, gamut warnings and a non-destructive artboard preview. Object → Attach text to path and the inspector support start offset, reverse direction and detachment; SVG round-trips supported local text paths and Canvas approximates glyph placement. Sketch exports path text as editable plain text with an explicit compatibility warning.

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

These local commands create packages but do not publish a release.

```sh
npm run build
npm run desktop:build
```

Desktop bundles normally appear in `target/release/bundle/` for the host platform. GitHub Actions has a pull-request, manual and reusable SVG Studio CI workflow for web, Rust, Windows x64, Linux x64, macOS Apple Silicon and Intel. The explicit release workflow publishes a pre-release only after all QA and packaging jobs succeed and every expected package is verified. Download binary packages and SHA256 checksums from [GitHub Releases](https://github.com/KBRDevUz/svg-studio/releases). Windows NSIS includes branded setup / generated uninstaller pages and optional shortcut, launch and local-data removal choices; MSI is branded while preserving Windows Installer behavior. Development builds now bundle the Microsoft WebView2 offline installer in both Windows package types; CI checks that each installer is at least 100 MB and reports its byte size. This does not apply retroactively to v0.1.0, and it does not inflate the application binary. See [Windows packaging](docs/custom-ui.md). The desktop packages are not developer-signed or notarized; mobile release is not claimed.

## Professional workspace

The app starts on **Home** by default, not the canvas. Resume the current recovery document, create with artboard presets and custom dimensions, open local files, and search/sort local recent projects. Studio stays available when navigating to Home or full-page Settings.

The editor has independent Layers and Properties/AI docks plus the Timeline and tool rail. Drag dividers or use arrow keys on a focused divider; double-click a divider to reset its size. Collapse panels into compact strips or hide them completely, restore them from the permanent panel-control bar, or use Focus canvas. Layout preferences persist on the device. AI Studio is a non-modal Properties dock tab: provider configuration, prompts, draft messages and in-flight requests remain available when switching tabs or collapsing panels, while stale document-change proposals cannot be applied.

Workspace Settings includes 12 color themes plus system mode, accent override, UI density and font size, reduced motion, startup screen, panel sizing/visibility, renderer, grid and nudge increments, zoom/wheel behavior, artboard fit on resize, document defaults, recovery delay and settings JSON import/export. See [Workspace guide](docs/workspace.md). These are development-branch changes; no new production packages have been generated for this workspace pass.

## Core workflows

1. **Create:** Draw shapes or paths; convert supported primitives into editable nodes; use Brush Studio for procedural strokes.
2. **Organize:** Add artboards, search/group/lock layers, align or distribute your selections, or use boolean operations on closed filled geometry.
3. **Style:** Adjust fill/stroke/gradient; explore color representations and palettes.
4. **Animate:** Select a layer, create keyframes, drag/step the playhead and use Auto-key, the Curve editor or Retime. Set In/Out for a saved range. Export animated SVG/GIF, PNG sequence with timing JSON or WebM/MP4 when the runtime exposes the required encoder. [Motion workflow](docs/motion-workflow.md).
5. **Import:** Open a native project, SVG, image or supported Sketch file. Review the import report rather than assuming complete fidelity.
6. **Automate:** Configure a provider or explicit MCP endpoint. Review model/plugin proposals before changing the current document.
7. **Save:** Download a native editable copy and export deliverable art separately. Local recovery is not a replacement for backups.

### Shortcuts

| Key                       | Action                             |
| ------------------------- | ---------------------------------- |
| V / A                     | Selection / node editing           |
| R / O / P / B             | Rectangle / ellipse / pen / pencil |
| J / I / F / H             | Brush / eyedropper / fill / pan    |
| Enter / Shift+Enter       | Finish pen path / close path       |
| Ctrl or Cmd + S           | Save                               |
| Ctrl or Cmd + K           | Command palette                    |
| Space (hold)              | Temporary pan                      |
| Ctrl or Cmd + C / V       | Copy / paste selected artwork      |
| Ctrl or Cmd + Z           | Undo                               |
| Ctrl or Cmd + Shift + Z   | Redo                               |
| Ctrl or Cmd + G / Shift+G | Group / ungroup                    |
| Delete                    | Delete selection                   |

## Native project and privacy

The versioned .svgstudio format stores artboards, page positions, outline clips, alpha masks, rich text ranges, text paths, style associations, geometry, groups, appearance, embedded raster data and editable paint stacks with material maps, brush stroke parameters, live component definitions/variants, linked instance overrides, responsive constraints, animation tracks and an optional timeline work area as an editable document. It does not store service tokens or the bytes of imported local fonts; reimport those fonts on another machine. Font embedding in SVG requires explicit consent, and local font rasterization is independent of redistribution consent. The editor uses local recovery, with IndexedDB fallback if localStorage quota is exceeded; keep exported backup copies. SVG import is deliberately restricted and rejects active or unsupported content. Sketch ZIP processing has limits and reports unsupported layers. No cloud synchronization infrastructure, account requirement, automatic AI uploads, or marketplace is implemented.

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
.github/workflows/         PR, manual and reusable CI; authorized release workflows
```

## Development checks

```sh
node scripts/check-path-casing.mjs
npm run check
npm test
npm run build
npx playwright install --with-deps chromium
npm run test:e2e -- --workers=2
node scripts/smoke-production.mjs
cargo test --locked -p svgstudio-document-model -p svgstudio-mcp -p svgstudio-geometry
```

The CI matrix builds Windows NSIS/MSI, Linux DEB/RPM/AppImage and macOS arm64/x64 DMG separately. Windows CI exercises silent NSIS setup and uninstall; it does not certify the interactive installer or desktop video encoding. [Actions](https://github.com/KBRDevUz/svg-studio/actions) is the source for commit-specific results. Development checks are distinct from release/package builds. Add regression tests for model changes, geometry, import validation, undo/redo, export and security. Do not commit credentials, generated bundles or private user projects. See the [contribution guide](CONTRIBUTING.md).

## Documentation index

| Guide | Purpose |
| --- | --- |
| [O‘zbekcha](README.uz.md) | Uzbek overview and practical workflows |
| [Architecture](docs/architecture.md) | Document, rendering, font, motion, storage and platform boundaries |
| [Studio UI, local fonts and Windows](docs/custom-ui.md) | Custom controls, brushes, colors and installer behavior |
| [Professional workspace](docs/workspace.md) | Home, docking, AI, themes and preferences |
| [Motion workflow](docs/motion-workflow.md) | Keyframes, calculations, work areas and all animation exports |
| [Compatibility](docs/compatibility.md) | Format matrix, numerical limits and runtime constraints |
| [Automation](docs/automation.md) | Provider adapters, MCP and plugin permissions |
| [Roadmap](docs/roadmap.md) | Current implementation versus remaining scope |
| [Preview release notes](docs/release-0.1.0.md) | Planned 0.1.0 candidate highlights and packages |
| [Contributing](CONTRIBUTING.md) / [Security](SECURITY.md) | Engineering, QA and vulnerability reporting |

## License

Copyright © 2026 SVG Studio contributors (KBRDevUz).

SVG Studio source is licensed under the **GNU General Public License, version 3 only (SPDX: GPL-3.0-only)**. The complete license is included in [LICENSE](LICENSE). You may use, study, modify and redistribute the software under its terms. When conveying modified covered software, follow the GPL's corresponding-source and licensing conditions. Using the editor does not by itself impose the GPL on your original designs. Third-party dependencies have their own applicable licenses; keep their notices when distributing. The software is provided without warranty as described in the license.

## Contributing and support

Report reproducible issues in [GitHub Issues](https://github.com/KBRDevUz/svg-studio/issues). Include platform, version/commit, steps, expected/actual result and a non-confidential minimal sample. Read the [roadmap](docs/roadmap.md) before adding a new feature, and the [security policy](SECURITY.md) for vulnerabilities.

### Advanced import, source and motion tools (development)
File and layer drag/drop, crop and color-removal raster editing, quantized vector trace, editable GIF animation, SVG markup clipboard export, built-in SVG Paste web source editing, inert SVG JavaScript source, vector effect presets and multi-key timeline editing are documented in [Advanced workflows](docs/advanced-workflows.md). Source file writes require an explicit selected writable handle and confirmation; static previews do not execute untrusted code.

**Refinement:** adaptive exact/smooth contour tracing, worker preview and cancellation, finite GIF cycles, keyframe clipboard, source draft recovery and linked local CSS are described in [advanced workflows](docs/advanced-workflows.md).

**Workspace precision:** compound paths (including holes and Boolean regions) now support contour-level anchor and handle edits; source checkpoints persist only with explicit consent; timeline insert/ripple-delete updates all boards and markers together. See [advanced workflows](docs/advanced-workflows.md).
