# SVG Studio v0.1.0 — first public preview

SVG Studio is an open-source vector design, illustration, raster paint, motion and creative automation editor.

## Downloads

- **Windows x64:** NSIS setup (.exe) or Windows Installer (.msi). WebView2 is required.
- **Linux x64:** .deb, .rpm or .AppImage (built on Ubuntu 22.04). AppImage may require FUSE.
- **macOS:** select Apple Silicon (arm64) or Intel (x64) DMG.
- **Web:** extract the ZIP and serve the directory using a local HTTP server (for example, `python3 -m http.server 8000`); open localhost:8000. Do not open index.html via file://.
- Verify packages with SHA256SUMS.txt. The matching source archive and GPL-3.0-only license are available with this release.

## Highlights

- Editable vector paths, nodes, booleans, gradients, text paths, artboards, undo and local recovery.
- SVG, Canvas2D, WebGL2 and WebGPU renderers, bitmap texture caching and fallback compositing.
- Raster Paint Studio with 45 pixel tools, 12 blend modes, up to 12 layers and approximate wet-pigment physics.
- Live Components, variants, responsive constraints and supported native Sketch symbol/mask interchange.
- Editable Sketch ZIP import/export with compatibility reports; SVG, PNG, native project and animation export.
- RGB ICC matrix profiles, soft proof and gamut warnings.
- AI Studio, MCP connections and locally installed, permission-reviewed WASM plugins.

## Preview limitations

This is a **pre-release**, not a stable production certification. Desktop builds are not developer-signed/notarized for public distribution; operating-system trust warnings may occur. Do not bypass security policies. Native-device GPU-driver testing, full native Sketch interoperability, exact typography, CMYK/LUT profiles and physically exact paint simulation remain in development. Keep backups of artwork. Third-party AI and MCP services require their own configuration and may have costs.

See the repository README, compatibility guide, and roadmap for details.
