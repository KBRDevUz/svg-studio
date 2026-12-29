# Example rectangle plugin

This original API v1 WASM example proposes a single editable rectangle, rather than directly editing a document. It declares only `document.propose` in [manifest.json](manifest.json); no document read permission or host access is used.

## Build and install

Install WABT and a ZIP utility. From this directory:

```sh
wat2wasm module.wat -o module.wasm
zip example-rectangle.svgplugin manifest.json module.wasm README.md
```

On Windows, a ZIP tool may archive those files at the archive root and rename the result to `example-rectangle.svgplugin`. Do not include parent directories or an executable installer.

1. Open **Plugins → Plugin Studio** and install the local package.
2. Review the name, API version and permission. Enable for the session.
3. Run the plugin with approval. Review the returned rectangle creation proposal (position 80,60; size 180×120; purple fill).
4. Apply only if desired. It becomes an ordinary editable vector layer and can be undone. Reject, timeout or failure does not mutate the artwork.
5. Uninstall removes the local package. Restored packages start disabled.

## ABI and security

The source [module.wat](module.wat) exports memory (1 initial / 4 maximum WASM pages), `alloc(size)`, `run(inputPtr,inputLength)` and `result_len()`. The static UTF-8 JSON result lives at memory offset 0; the example does not use the input. A changed result must update its byte length. The host validates bounds and JSON, rejects imports and enforces its own maximum memory (16 MiB), result/input budgets and worker timeout. It validates proposals against the current project and permissions before review.

See [automation guide](../../docs/automation.md), [security policy](../../SECURITY.md) and [contributing](../../CONTRIBUTING.md). No plugin signing infrastructure, install scripts or direct host calls are provided. The source is distributed under the project's [GPL-3.0-only license](../../LICENSE).
