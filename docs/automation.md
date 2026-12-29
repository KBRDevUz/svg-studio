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

The stdio server reads and validates the provided project snapshot only. It exposes document/artboard/layer queries, bounds, timeline and typed proposal validation. It does not write the project, expose arbitrary paths, run shell commands, or connect to a live editor. Configure an MCP host to launch the command with an explicit project path. Use the host's standard newline-delimited JSON-RPC stdio transport. Reopen after saving to refresh the snapshot.

## Plugin Studio

Open Plugins → Plugin Studio. Install a local .svgplugin ZIP containing manifest.json and module.wasm. Review author, API version and requested capabilities. Enable for the session, then approve each execution. A plugin has no host imports, no arbitrary filesystem/network access, bounded 16 MB linear memory and a two-second worker timeout. Validated document.propose operations require review; rejected proposals never mutate the artwork. Packages are stored locally through IndexedDB and restore disabled. Uninstall removes the package.

See [the example plugin](../plugins/example-rectangle/README.md) for the current API and WAT source. A future SDK, signing/verification, permission expansion and marketplace require separate security review.
