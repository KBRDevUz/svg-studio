# Roadmap
1. Foundation: editable scene, native schema, history/recovery, polished shell, SVG/PNG export, PWA, desktop shell & build CI.
2. Geometry: advanced Bézier operations and path splitting/joining, boolean engine, compound paths, groups, page/artboard UI, snapping and spatial index.
3. Appearance: custom brushes / paint, advanced color spaces and ICC, gradients/effects, typography, reusable symbols/assets/tokens.
4. Animation: tracks and keyframe interpolation, curves, motion path and video/animated exports.
5. Compatibility: official Sketch schema/ZIP parser, fidelity fixtures and round-trip reports; further adapters.
6. AI: provider implementations, secure credentials, real local model connectivity, prompt library, validated operation preview.
7. MCP and plugins: actual transport lifecycle, tool schemas, capabilities, audit, sandbox runtime and SDK.
8. QA and scale: accessibility, visual regression, large scene benchmarks, platform-native installers and signing.

Only claim implemented behaviors after persistence and tests. No release until platform builds and smoke checks succeed. The foundation is not full Sketch/AI/MCP/brush/animation compatibility.
