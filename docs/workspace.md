# Professional workspace (development)

## Home

The default startup is Home. Use **Continue editing / Open Studio** to resume the current recovery document, or choose one of twelve artboard templates, a name and dimensions and click Create document. Document defaults come from Settings (FPS, duration, background and custom dimensions). Recent local snapshots support search, name/date sorting, grid/list presentation, opening and confirmed removal. Opening Home does not close the live editor or clear its undo history. Only a project change creates a new document history.

Use **Workspace settings → Workspace & panels → Startup screen** to select Studio instead of Home if preferred; the setting is applied on the next launch. A file imported from Home opens a new document rather than inserting into a different recovered project.

## Studio panels

The always-visible workspace panel bar restores Tools, Layers, Timeline and Properties. Layers and Properties/AI support:
- collapse to a narrow restore strip;
- close to hide completely;
- restore from the panel bar, including after closing the tool rail;
- drag the adjacent divider, focus it and use arrow keys (10 px, Shift 40 px), Home/End for bounds, Enter or double-click to reset.

The Timeline supports folding/unfolding its tracks, closing/restoring the whole dock and changing the expanded height with its divider. Preferred widths and height are clamped to the available viewport, leaving room for the canvas. Focus canvas temporarily hides all four docks without overwriting your preferred layout. Reset layout restores panel defaults. Existing zoom/pan is preserved during panel resizing by default; enable automatic fit on resize if desired. Manual Fit artboard always works.

## AI Studio

Open **AI** in the Properties dock or choose **Open AI Studio**. Configure a session-only provider, switch between Chat, Prompts and Providers, and optionally include selected layer metadata after confirmation. The canvas stays interactive. Collapse, close, switch tabs or navigate Home without clearing the draft, conversation or review. Stop explicitly aborts a request. A proposal can only be committed against its original current document revision (including after confirmation); edit the document after making a request and the proposal is marked stale. Delete operations still require confirmation. AI credentials are not persisted or exported in workspace settings.

## Workspace settings

Full-page Settings has search and six categories.

| Category | Controls |
| --- | --- |
| Appearance | Graphite, Onyx, Slate, Deep ocean, Forest, Amethyst, Ember, Porcelain, Paper, Blue mist, Mint, High contrast; Follow system; custom accent; compact/comfortable density; UI font size 11–16 px; reduce decorative motion |
| Workspace & panels | Startup Home/Studio; Layers and Properties visibility/collapse/width; tool rail and Timeline visibility; Timeline expansion/height; reset layout |
| Editing & navigation | Artboard grid and snap, spacing 2–256 px; normal/Shift nudge step; zoom increment; wheel zoom/pan mapping; auto-fit; workspace dots |
| Rendering | SVG, Canvas2D, WebGL2, WebGPU (with capability-aware fallback) |
| New documents | Artboard width/height 1–16384 px; FPS 1–120; duration 0.01–3600 s; optional explicit background |
| Storage & recovery | Recovery delay 250–5000 ms; validated JSON preference import/export; confirmed reset |

System theme tracks OS preference changes. Accent colors are adjusted for readable focus/label contrast while primary-button text is selected for contrast against the requested accent. UI theme colors do not modify artwork. Grid spacing is honored by snapping and all four viewport rendering backends. At low zoom the grid is suppressed to avoid dense subpixel rendering. Preferences are local, bounded and backward-compatible; unknown fields and credentials are not imported/exported. The optional default document background is not set unless selected, preserving transparent export by default.

## QA

Run `npm run check` and `npm test` for local type and unit validation. Browser regressions include `tests/workspace-shell.spec.ts`: Home startup, creation, navigation and recovery, persisted theme/settings, non-modal AI, dock collapse/close/restore, keyboard resizing and focus mode. Existing editor tests explicitly enter Studio from Home. Production build, browser automation and native desktop visual QA are separate verification steps. No production build or release was requested for this development pass.
