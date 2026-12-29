# Format and feature compatibility

Native .svgstudio v1 documents preserve supported editable structures. Other formats are adapters, not interchangeable canonical storage.

| Format | Read | Write | Notes |
| --- | --- | --- | --- |
| .svgstudio | Yes | Yes | Versioned JSON with cross-runtime validation. |
| SVG | Supported subset | Yes | Basic geometry, paths, local gradients and supported transforms. Unsupported/active content rejected; arbitrary filters, masks, CSS and foreign objects not guaranteed. |
| PNG/JPEG/WebP/GIF | Embedded image | PNG | Raster image layers, not editable pixels; GIF animation is not preserved as timeline frames. |
| .sketch | Partial | No | Bounded ZIP/JSON parser. Pages/artboards, groups, simple vector geometry, Bézier curves, basic text, some fills/strokes/gradients and embedded bitmaps. Compatibility report records unsupported or approximated data. |
| Animated SVG | No animation import | Partial | Sampled CSS transform and opacity; unsupported animated properties reported. |
| PNG frame ZIP | No | Yes | Bounded frame count and total pixels, active artboard. |
| .svgbrush | Yes | Yes | Validated procedural brush preset JSON. |
| .svgplugin | Local install | Source SDK example | Manifest and import-free WebAssembly module; no native binaries. |

Sketch adapter references: [Sketch file format](https://developer.sketch.com/file-format/) and [file format specification](https://developer.sketch.com/file-format/spec/). Synthetic fixtures cover the subset. Real-world multi-version fixtures, font layout, symbols/overrides, effects, shared styles, nested transforms, and byte/fidelity round-trip are still required. The original Sketch file is never overwritten by import.

## Rendering and editing constraints

- Boolean operations approximate curves as polygons; not a lossless Bézier topology engine. Compound regions preserve holes but do not yet expose individual region anchors.
- Groups are shared layer hierarchy metadata, not a complete transform/constraint compositing engine.
- Procedural brush presets create vector strokes and sampled dabs. Watercolor/oil/bristle names describe procedural appearances, not physical wet paint or a raster painting engine. Custom geometric presets are supported; imported image/vector tips and advanced brush physics are not.
- CMYK conversion is approximate and unprofiled. ICC profiles, soft proofing, spot colors, print separation and device calibration are not implemented.
- Typography is basic; font embedding, shaping parity, text-on-path, layout engine and complete professional type controls remain open.
- The interactive renderer uses SVG; very large scenes and GPU/raster paint workloads have not been benchmarked.
- Animated SVG does not export all editable timeline channels; PNG sequence is the raster animation fallback. Video, GIF and Lottie export remain open.
- Browser support, desktop packaging/runtime smoke, stylus accuracy, native file dialogs, screen-reader workflows and touch layouts need dedicated QA.
