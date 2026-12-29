# Contributing to SVG Studio

Install Node.js 22+, stable Rust, and Tauri prerequisites for your target platform. Use `npm ci` and `npm run dev`. Before submitting changes run `npm run check`, `npm test`, `npm run test:e2e` (install Chromium first), and the affected Rust tests.

Keep the canonical model versioned and cross-runtime compatible. Add deterministic regression fixtures, never silently drop unknown imported features, preserve undo, respect locked objects, and ensure every new control has actual behavior. Avoid proprietary logos or design assets and never commit credentials, private projects or generated binaries.

Keep pull requests scoped, document user-facing changes and compatibility limits, and include reproducible test evidence. By contributing, you agree to license your contribution under the repository's GPL-3.0-only license. Release packaging is maintainer-controlled.
