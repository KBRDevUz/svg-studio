# Format and feature compatibility

Native .svgstudio v1 documents preserve supported editable structures. Other formats are adapters, not interchangeable canonical storage.

| Format | Read | Write | Notes |
| --- | --- | --- | --- |
| .svgstudio | Yes | Yes | Versioned JSON with cross-runtime validation. |
| SVG | Supported subset | Yes | Basic geometry, paths, local gradients, restricted local outline clip paths, safe text ranges and supported transforms. Unsupported/active content rejected; arbitrary filters, alpha masks, general CSS and foreign objects not guaranteed. |
| PNG/JPEG/WebP/GIF | Embedded image | PNG | Raster image layers can be edited in Raster Paint Studio (PNG after Apply); GIF animation is not preserved as timeline frames. |
| .sketch | Partial | Partial | Bounded ZIP/JSON reader and editable ZIP writer. Pages/artboards, groups, vector geometry, linked compatible symbols, flattened complex instances and supported nested overrides, exported shared style associations, artboard positions, outline masks, Bézier paths, text ranges, supported fills/strokes/gradients/effects and deduplicated embedded bitmaps. Both directions report approximations. |
| Animated SVG | No animation import | Partial | Sampled CSS transform and opacity; unsupported animated properties reported. |
| Artboard ZIP | No | Yes | All artboards as SVG, PNG or both; manifest, count and pixel/byte budgets. |
| PNG frame ZIP | No | Yes | Bounded frame count and total pixels, active artboard. |
| .svgbrush | Yes | Yes | Validated procedural brush preset JSON. |
| .svgplugin | Local install | Source SDK example | Manifest and import-free WebAssembly module; no native binaries. |

Sketch adapter references: [Sketch file format](https://developer.sketch.com/file-format/) and [file format specification](https://developer.sketch.com/file-format/spec/). Synthetic fixtures and generated ZIP validation against the pinned official v146 JSON schema cover the supported subset. Actual native Sketch opening, multi-version real-world fixtures, exact text layout, complex symbol/component linkage, alpha masks, live outline masks, complex effects and nested transform fidelity remain unverified or incomplete. The original Sketch file is never overwritten by import.

## Rendering and editing constraints

- Boolean operations approximate curves as polygons; not a lossless Bézier topology engine. Compound regions preserve holes but do not yet expose individual region anchors.
- Groups are shared layer hierarchy metadata, not a complete transform/constraint compositing engine.
- Raster Paint Studio edits an RGBA8 surface with tile transactions and 38 pixel tools. The applied result is stored as an editable bitmap layer (PNG). Working dimensions are bounded to 1536 × 1536 and output is subject to native embedded-image and project size budgets; large source images are scaled with warning. Rectangle, elliptical, lasso and contiguous color selections are actual masks. Physical wet paint, advanced masks, imported brush tips and full multi-layer pixel compositing remain open.
- Procedural brush presets create vector strokes and sampled dabs. Watercolor/oil/bristle names describe procedural appearances, not physical wet paint. The separate Raster Paint Studio is a genuine pixel editor. Custom geometric presets are supported; imported image/vector tips and advanced brush physics are not.
- CMYK conversion is approximate and unprofiled. ICC profiles, soft proofing, spot colors, print separation and device calibration are not implemented.
- Outline clips are normalized per-object geometry snapshots, not live masks; moving or resizing clipped artwork moves or scales the clip. Sketch export synthesizes editable mask groups rather than reproducing original live chains.
- Typography supports rich color/size/font ranges; the pinned Sketch schema specifies layer decoration, not per-run underline/strike. Text editing in native inspector resets ranges; shaping/wrapping parity remains approximate. Typography supports family, weight, italic, alignment, size, line height, letter spacing and decorations; font embedding, shaping parity, text-on-path, layout engine and complete professional type controls remain open.
- The default is SVG; Canvas2D, WebGL2 and WebGPU renderers are optional. WebGL2 directly renders supported rects, ellipses, simple closed fills, gradients and cached bitmap textures; complex objects use premultiplied raster runs, destination-dependent blends fall back to Canvas2D for the scene. Typography, antialiasing, shadows and blending can differ. GPU test uses an available headless WebGL implementation, not certified physical GPU drivers; WebGPU directly draws supported vectors using WGSL and batches; unsupported text, image layers and complex effects use ordered raster uploads. Its software-adapter browser pixel test does not certify physical GPU drivers; native WebGPU bitmap cache and large-scene benchmarks remain open.
- Animated SVG does not export all editable timeline channels; PNG sequence is the raster animation fallback. Video, GIF and Lottie export remain open.
- Browser support, desktop packaging/runtime smoke, stylus accuracy, native file dialogs, screen-reader workflows and touch layouts need dedicated QA.


Live component interchange: compatible complete instances at their native master size export as native Sketch symbols with visibility and string overrides. Other overrides, transformed or resized instances, and unsupported structures export as editable groups with a compatibility note. Supported imported unrotated, uniformly scaled instances retain links; nested symbol swaps may be flattened if their structure changes. Variant grouping and SVG Studio constraints are carried in custom userInfo, not mapped to Sketch-specific native responsive constraints. Real application/version QA is required.
