# Format and feature compatibility

Native .svgstudio v1 documents preserve supported editable structures. Other formats are adapters, not interchangeable canonical storage.

| Format | Read | Write | Notes |
| --- | --- | --- | --- |
| .svgstudio | Yes | Yes | Versioned JSON with cross-runtime validation. |
| SVG | Supported subset | Yes | Basic geometry, paths, local gradients and supported transforms. Unsupported/active content rejected; arbitrary filters, masks, CSS and foreign objects not guaranteed. |
| PNG/JPEG/WebP/GIF | Embedded image | PNG | Raster image layers, not editable pixels; GIF animation is not preserved as timeline frames. |
| .sketch | Partial | Partial | Bounded ZIP/JSON reader and editable ZIP writer. Pages/artboards, groups, vector geometry, expanded symbols, resolved shared styles, Bézier paths, text, supported fills/strokes/gradients/effects and embedded bitmaps. Both directions report approximations. |
| Animated SVG | No animation import | Partial | Sampled CSS transform and opacity; unsupported animated properties reported. |
| PNG frame ZIP | No | Yes | Bounded frame count and total pixels, active artboard. |
| .svgbrush | Yes | Yes | Validated procedural brush preset JSON. |
| .svgplugin | Local install | Source SDK example | Manifest and import-free WebAssembly module; no native binaries. |

Sketch adapter references: [Sketch file format](https://developer.sketch.com/file-format/) and [file format specification](https://developer.sketch.com/file-format/spec/). Synthetic fixtures and generated ZIP validation against the pinned official v146 JSON schema cover the supported subset. Actual native Sketch opening, multi-version real-world fixtures, exact text layout, live symbols/styles/overrides, masks, complex effects and nested transform fidelity remain unverified or incomplete. The original Sketch file is never overwritten by import.

## Rendering and editing constraints

- Boolean operations approximate curves as polygons; not a lossless Bézier topology engine. Compound regions preserve holes but do not yet expose individual region anchors.
- Groups are shared layer hierarchy metadata, not a complete transform/constraint compositing engine.
- Procedural brush presets create vector strokes and sampled dabs. Watercolor/oil/bristle names describe procedural appearances, not physical wet paint or a raster painting engine. Custom geometric presets are supported; imported image/vector tips and advanced brush physics are not.
- CMYK conversion is approximate and unprofiled. ICC profiles, soft proofing, spot colors, print separation and device calibration are not implemented.
- Typography supports family, weight, italic, alignment, size, line height, letter spacing and decorations; font embedding, shaping parity, text-on-path, layout engine and complete professional type controls remain open.
- The default interactive renderer uses SVG. The optional Canvas2D viewport draws paths, images, text, gradients and supported effects with spatial indexing and culling. Canvas/SVG typography, shadows and blending may differ; GPU/raster paint and very large scenes have not been benchmarked.
- Animated SVG does not export all editable timeline channels; PNG sequence is the raster animation fallback. Video, GIF and Lottie export remain open.
- Browser support, desktop packaging/runtime smoke, stylus accuracy, native file dialogs, screen-reader workflows and touch layouts need dedicated QA.
