# Contributing to SVG Studio

Thank you for contributing to the open-source vector, paint and motion editor. The project uses React/TypeScript, Rust and Tauri 2; see [architecture](docs/architecture.md). Before large changes, check the [roadmap](docs/roadmap.md) and [format boundaries](docs/compatibility.md).

## Setup and checks

Install Node.js 22+, npm, stable Rust and the target platform's [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).

```sh
npm ci
npm run dev
```

Before opening or updating a pull request:

```sh
node scripts/check-path-casing.mjs
git diff --check
npm run check
npm test
npm run build
npx playwright install --with-deps chromium
npm run test:e2e -- --workers=2
node scripts/smoke-production.mjs
cargo test --locked -p svgstudio-document-model -p svgstudio-mcp -p svgstudio-geometry
```

Run `npm run desktop` for interactive native development. The PR workflow verifies web, Rust and desktop packaging separately; Windows also checks silent NSIS installation and uninstallation. Do not change the release workflow to bypass tests. If a test fails, investigate and fix the behavior; do not suppress assertions or describe a failed CI job as successful.

## Engineering rules

- Keep the canonical document schema versioned and validate new fields in both TypeScript and Rust. Optional fields must remain compatible with older native projects where feasible.
- Preserve undo/redo, recovery, layer locks, source artwork and editability. Reject nonrepresentable imports or report approximations explicitly. Add deterministic tests and small synthetic fixtures.
- Use existing Studio controls, theme tokens, visible focus and real accessible form values. Verify mouse, keyboard and disabled/loading states; do not substitute fake controls.
- Motion/export: use the shared evaluator, preserve exact timestamps and frame ranges, enforce resource budgets, verify real file decoding and cancellation. Runtime-dependent features must have an honest unavailable state.
- Treat fonts, images, ZIP, SVG, native JSON, network responses and WASM as untrusted. Never commit credentials, private artwork or generated binary installers. Font embedding must be explicit and license-permitted.
- Keep generated installers upstream-compatible; retain required notices. For Windows changes, test clean install, repair/update, optional data deletion, cancel and uninstall. The silent CI smoke test is not a substitute for interactive visual QA.

## Documentation and reviews

Update [English](README.md) and [Uzbek](README.uz.md) overviews, affected guides and the roadmap in the same PR. State what is implemented, approximated or still unverified. Include precise reproduction steps and test results. Use [private vulnerability reporting](SECURITY.md) for security issues.

By contributing, you agree to license your contributions under [GPL-3.0-only](LICENSE). Release publication is maintainer-controlled and distinct from merging a PR.
