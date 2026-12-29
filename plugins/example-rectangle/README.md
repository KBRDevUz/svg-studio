# Example rectangle plugin
This original WASM example returns a typed creation proposal. It cannot directly write the document.
Compile `module.wat` with WABT's `wat2wasm module.wat -o module.wasm`, then ZIP `manifest.json`, `module.wasm` and optionally `README.md` at the archive root and rename to `example-rectangle.svgplugin`. Install through Plugin Studio; enable, run, review and apply the proposal.
