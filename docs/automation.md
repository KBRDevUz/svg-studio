# AI, MCP and plugin workflows

## AI Studio

Open AI → AI Studio. Choose one of the 15 endpoints, configure a session key if required, discover models, select a model and test the connection. API protocols: OpenAI-compatible, Anthropic, Gemini, Cohere and Ollama. Presets also include OpenRouter, DeepSeek, Mistral, Groq, xAI, Together, Fireworks, LM Studio, llama.cpp and a configurable OpenAI-compatible endpoint. These are real adapter implementations, not a guarantee that each third-party model or endpoint permits browser/WebView requests. Local services must permit the application's origin. API fees and provider terms remain the user's responsibility.

Select a prompt template or write a request. Review the requested context before sending. Responses stream where supported. Proposed document changes must match the typed operation schema, cannot target locked layers, and require explicit selection and Apply. A changed document invalidates a stale proposal. Stop cancels requests. Keys are session only; provider changes clear chat history. No external provider credentials or live provider interoperability tests are bundled.

## MCP client

Open MCP → MCP connections. Provide the exact Streamable HTTP endpoint and optional bearer token. The client initializes MCP 2025-06-18, acknowledges initialization, discovers tools/resources/prompts with bounded pagination, and displays an audit history. Explicitly approve tool calls or resource reads; endpoint results are untrusted. Browser CORS must permit the requested headers and access to the session header. OAuth, automatic agent execution, stdio client and unsolicited server notifications are not implemented.

## Native MCP server

```sh
cargo run -p svgstudio-mcp -- path/to/project.svgstudio
```

The stdio server reads and validates the provided project snapshot only. Its exact tool vocabulary is:
- `get_document_info`: ID, name, native version, active board, artboard count, duration, FPS and saved `workArea` (null if absent).
- `list_artboards` and `list_pages`: native artboard/page mapping, dimensions and layer counts.
- `list_layers`, `get_object_properties`: bounded active-board layer metadata and selected object geometry/appearance.
- `get_color_palette` and `get_document_assets`: colors and image metadata (not binary payloads).
- `propose_operations`: validates 1–100 typed operations, including numeric keyframes, for later user review. It neither applies the operation nor saves the project.
 It does not write the project, expose arbitrary paths, run shell commands, or connect to a live editor. Configure an MCP host to launch the command with an explicit project path. Use the host's standard newline-delimited JSON-RPC stdio transport. Reopen after saving to refresh the snapshot.

## Plugin Studio

Open Plugins → Plugin Studio. Install a local .svgplugin ZIP containing manifest.json and module.wasm. Review author, API version and requested capabilities. Enable for the session, then approve each execution. A plugin has no host imports, no arbitrary filesystem/network access, bounded 16 MB linear memory and a two-second worker timeout. Validated document.propose operations require review; rejected proposals never mutate the artwork. Packages are stored locally through IndexedDB and restore disabled. Uninstall removes the package.

The host ABI uses exported `memory`, `alloc(size)`, `run(ptr,length)` and `result_len()`; input and result are bounded UTF-8 JSON (maximum 100,000 bytes/chars as checked by host). Results must conform to the declared permission and operation vocabulary. A successful plugin proposal follows the same validation and review rules as AI edits.

See [the example plugin](../plugins/example-rectangle/README.md) for the current API and WAT source. A future SDK, signing/verification, permission expansion and marketplace require separate security review.


## Verification and failure recovery

Use synthetic, non-confidential artwork to test a configured provider. If a service rejects CORS, check the service's permitted origins and endpoint configuration; do not disable browser security. If provider/model availability changes, select another configured model or stop the request. Do not publish API tokens or raw sensitive audit logs. An MCP snapshot does not automatically follow saved edits; restart with the updated file. Plugin failure, timeout or rejected proposal leaves the document unchanged. Native MCP schema/operation tests and browser plugin proposal tests cover local behavior; live third-party service availability is not certified.

## Docked AI workspace (development)

Open AI Studio from the AI menu, workspace panel bar, or the Properties dock. The chat, prompt library and provider settings are tabs instead of a blocking modal. Closing or collapsing the dock does not discard the draft, provider session, proposal, or in-flight request. Stop is explicit; the user still confirms outbound requests and reviews document changes. A proposal becomes stale after a document revision, including a revision during a deletion confirmation; stale changes cannot be applied. Credentials remain session-only and are excluded from workspace preference import/export.
