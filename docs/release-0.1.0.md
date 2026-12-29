# SVG Studio v0.1.0 — first public preview

SVG Studio is an open-source vector design, illustration, raster paint, motion and creative automation editor. The [v0.1.0 public preview](https://github.com/KBRDevUz/svg-studio/releases/tag/v0.1.0) was published on 2026-12-29. The release tag and source archive are fixed at the verified release commit; later documentation changes on main do not change the published packages.

## Downloads

- **Windows x64:** NSIS setup (.exe) or Windows Installer (.msi). WebView2 is required. Setup and its generated uninstall.exe have branded custom pages; MSI uses branded artwork and native Windows Installer behavior. Uninstall data deletion is opt-in.
- **Linux x64:** .deb, .rpm or .AppImage (built on Ubuntu 22.04). AppImage may require FUSE.
- **macOS:** select Apple Silicon (arm64) or Intel (x64) DMG.
- **Web:** extract the ZIP and serve the directory using a local HTTP server (for example, `python3 -m http.server 8000`); open localhost:8000. Do not open index.html via file://.
- Download from [GitHub Releases](https://github.com/KBRDevUz/svg-studio/releases/tag/v0.1.0) and verify packages with SHA256SUMS.txt. The release workflow assembles the matching source archive, GPL-3.0-only license and RELEASE-PROVENANCE.json (exact source commit, tested commit and CI run IDs).

## Highlights

- Original Studio dark/light interface with custom dropdowns, checkboxes, sliders, color pickers, dialogs, brush previews and native desktop window chrome.
- Editable vector paths, nodes, booleans, gradients, text paths, artboards, undo and local recovery. Analytic outline bounds, approximate length and area, anchored rotation-aware resizing.
- Local TTF/OTF/WOFF/WOFF2 font library, preview and opt-in SVG font embedding for appropriately licensed fonts.
- SVG, Canvas2D, WebGL2 and WebGPU renderers, bitmap texture caching and fallback compositing.
- Raster Paint Studio with 45 pixel tools, 12 blend modes, up to 12 layers and approximate wet-pigment physics.
- Live Components, variants, responsive constraints and supported native Sketch symbol/mask interchange.
- Editable Sketch ZIP import/export with compatibility reports; SVG, PNG, native project and batch artwork export.
- Frame-snapped timeline with draggable keys, Auto-key, playback speed, markers, saved In/Out, cubic Curve editor, retime/reverse and animation-preserving duplication.
- Animated SVG, GIF and PNG frame ZIP (timing manifest), with selected range support. Frame-accurate WebM and MP4 output when the required runtime encoder is available; custom resolution/FPS/bitrate/background and cancellation.
- RGB ICC matrix profiles, soft proof and gamut warnings.
- AI Studio, MCP connections and locally installed, permission-reviewed WASM plugins.

## Preview limitations

This is a **pre-release**, not a stable production certification. Desktop builds are not developer-signed/notarized for public distribution; operating-system trust warnings may occur. Do not bypass security policies. Native-device GPU-driver testing, full native Sketch interoperability, exact typography, CMYK/LUT profiles and physically exact paint simulation remain in development. Video is silent/opaque and bounded; WebM needs VP9/VP8 and MP4 needs actual H.264 support. Windows/macOS WebView codec and interactive installation QA, Lottie, editable animated import and audio tracks remain open. Keep backups of artwork. Third-party AI and MCP services require their own configuration and may have costs.

See [README](../README.md), [UI and installers](custom-ui.md), [motion workflow](motion-workflow.md), [compatibility](compatibility.md), [roadmap](roadmap.md) and [commit-specific CI](https://github.com/KBRDevUz/svg-studio/actions) for details. The release workflow must verify exact artifacts and authorization before publication.


## Maintainer publication checks

Release automation either rebuilds the complete platform matrix or reuses a successful CI run only when the tested commit is an ancestor and all differences are restricted to release machinery and release notes. Every expected job and artifact must succeed; reused archives are verified against GitHub-reported SHA-256 digests. The assembler excludes helper AppImages, rejects missing, duplicate and empty bundles, and writes a source archive and checksums. Automated tests cover these cases. The complete verified set is preserved as the `svg-studio-v0.1.0-release-assets` Actions artifact before publication. A draft release is published only after its uploaded bytes are downloaded and checked again.

If GitHub denies release creation (for example, HTTP 403), do not treat a successful package build as a published release. A repository maintainer with legitimate release permissions can review the verified Actions artifact and publish the authorized tag using the exact source commit from its provenance, after checking the supplied checksums and ensuring no conflicting tag/release exists. Do not use older artifacts or disable access controls.
