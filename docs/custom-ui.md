# Studio UI and Windows packaging

## Editor
- Original graphite/crimson dark theme and light theme, compact workspace chrome, unified focus/hover/disabled states, checkboxes, radios, range sliders, number fields, file inputs, scrollbars and custom dropdown menus.
- Dropdowns retain real form values and accessible labels. Use Enter to open, arrows to navigate, Enter to select or Escape to close.
- All former browser prompt/confirm calls use Studio modal UI, including security-sensitive AI/MCP/plugin consent.
- Brush Studio: actual vector stroke preview cards, category/search, exact numeric controls, independent pressure-aware test surface, custom preset save/delete/import/export.
- Color: hue and saturation/value surface with keyboard controls, hex input, recent swatches, RGB/HSL/HSV/CMYK/LAB controls and existing ICC proofing. Native color popup is suppressed throughout the editor.
- Desktop custom window titlebar; native window-manager behavior is retained for dragging, minimizing, maximizing and closing.

## Local fonts
Select a text layer and choose **Import font** in its typography settings. Supported files: TTF, OTF, WOFF and WOFF2, up to 20 MB each, 50 local fonts. Files are validated using browser font loading and stored in IndexedDB, not uploaded or installed system-wide.
An imported font receives a deterministic Studio family name based on its content. The file is available after restart on the same editor profile. To use the same project on another computer, import the same font there. Font embedding in exported SVG is **off by default**; only enable for fonts whose license permits redistribution. PNG export uses local fonts for rasterization. Imported SVG font CSS is never executed/installed automatically; only the narrowly generated Studio syntax is accepted and ignored with a warning. The existing SVG import size limit still applies.

## Windows
Run `npm ci` then `npm run desktop:build -- --ci --bundles nsis,msi -- --locked` on Windows. The icon command generates deterministic installer bitmap assets before Tauri builds.
- NSIS setup and its generated uninstall.exe have branded custom welcome/finish/uninstall-confirmation pages, matched theme, application icon, banner, explicit optional shortcut and launch controls, and opt-in local data deletion.
- Installation location, license, progress and existing-installation migration use the Tauri/NSIS engine, not a replacement that could corrupt upgrades. WiX MSI uses branded artwork; Windows Installer's native controls and operating-system security/file dialogs remain OS-managed.
- Template is based on the upstream Tauri CLI 2.13.1 installer template (MIT; license included as a bundled resource). Review and rebase the template when updating the CLI dependency.
- CI builds Windows setup.exe and MSI and runs a silent installation/removal smoke test on Windows. Visually validate interactive install, license, directory choice, reinstall/upgrade, progress, finish, cancellation and both uninstall data choices on Windows before publishing a release.
