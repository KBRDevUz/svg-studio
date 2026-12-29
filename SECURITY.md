# Security policy

## Supported versions

SVG Studio is in active development; no stable supported release line has been published as of 2026-12-29. Use a reviewed commit and retain independent backups. Builds and preview packages are not a guarantee of production security.

## Reporting a vulnerability

Use GitHub private vulnerability reporting if enabled. Otherwise request a private reporting channel through a repository issue without posting exploit details, credentials, private artwork or personally identifying data. Include affected commit/version, runtime and OS, reproducible synthetic input, expected and actual behavior, impact and suggested mitigation. Do not test other people's data or services without permission.

## Trust boundaries

- SVG and Sketch files, embedded images, local font binaries and native projects: validate format, limits, paths and references; do not mount imported SVG DOM or execute arbitrary imported scripts/CSS/external requests.
- Local fonts: browser validates and loads supported font binaries; IndexedDB is local to the app/profile. SVG embedding is off by default and must be deliberately enabled with redistribution rights. New consent waits for storage confirmation; revocation excludes the font during the write. An embedding approval is not a license determination.
- AI/MCP: optional and user-configured network endpoints; HTTPS or explicit loopback HTTP, bounded responses and no redirects. Tokens remain session-only. Preview context before sending; validate and explicitly approve edit proposals.
- Plugins: ZIP/manifest/WASM memory and ABI validation, isolated import-free worker, bounded runtime, session enablement and approval. Never trust plugin output as a direct edit.
- Export: validate timeline, dimensions and budget, use native available encoders and reject incomplete/reordered samples. Local recovery, fonts and plugin records are not encrypted OS credential storage.
- Desktop: retain the OS installer and security boundaries. Use published checksums for official artifacts; current preview packaging is unsigned/unnotarized. Do not disable system security protections.

See [architecture](docs/architecture.md), [compatibility](docs/compatibility.md), [automation](docs/automation.md), [UI and installers](docs/custom-ui.md) and [contribution guidelines](CONTRIBUTING.md). Independent sandbox audit, native atomic-save hardening and OS secret storage remain open.
