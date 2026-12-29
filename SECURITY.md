# Security policy

SVG Studio is in active development. No stable supported release line has been published.

Please use GitHub's private vulnerability reporting if enabled. Otherwise request a private reporting channel through a repository issue without publishing exploit details, credentials, or private project files. Include the affected commit, platform, reproduction with synthetic data, impact and recommended mitigation.

Sensitive boundaries include SVG and Sketch imports, native document parsing, network adapters, AI/MCP structured operations, plugin ZIP/WASM validation and local storage. Never test against other users' data without permission. Never include API keys in a bug report or project. A proposal or plugin output is always untrusted until validated and approved.
