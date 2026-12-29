# Studio UI and Windows packaging

## Editor

- Original graphite/crimson dark theme and light theme, compact workspace chrome, unified focus/hover/disabled states, checkboxes, radios, range sliders, number fields, file inputs, scrollbars and custom dropdown menus.
- Dropdowns retain real form values and accessible labels. Use Enter to open, arrows to navigate, Enter to select or Escape to close.
- All former browser prompt/confirm calls use Studio modal UI, including security-sensitive AI/MCP/plugin consent.
- Brush Studio: actual vector stroke preview cards, category/search, exact numeric controls, independent pressure-aware test surface, custom preset save/delete/import/export.
- Color: hue and saturation/value surface with keyboard controls, hex input, recent swatches, RGB/HSL/HSV/CMYK/LAB controls and existing ICC proofing. Native color popup is suppressed throughout the editor.
- Desktop custom window titlebar; native window-manager behavior is retained for dragging, minimizing, maximizing and closing.

- The Curve and Retime panels, geometry measurements and Video Export dialog use the same Studio controls. Video format, range, FPS, dimensions, ratio lock, bitrate and background matte are real settings with capability/error and cancellable progress states.
- Keyboard and focus remain semantic native controls; the OS still owns system file pickers, window management and security prompts. Review interactive Windows DPI, high contrast, keyboard and screen-reader behavior separately.

## Home, docked editor and settings

The [professional workspace guide](workspace.md) documents the default Home screen, editor navigation, resizable/collapsible/closable docks, canvas focus mode, twelve theme presets and system preference, accent override and expanded local preferences. AI is a non-modal right-dock tab. Temporary confirmation and file workflows can still use dialogs.

## Icon Studio

The [offline icon workspace](icon-studio.md) uses the same dialog, custom color picker and custom select controls as other creative tools. Preview light/dark backgrounds, search and filter 1,544 icons, select a page or hand-pick icons, store favorites locally, and export selected assets.

## Local fonts

Select a text layer and choose **Import font** in its typography settings. Supported files: TTF, OTF, WOFF and WOFF2, up to 20 MB each, 50 local fonts. Files are validated using browser font loading and stored in IndexedDB, not uploaded or installed system-wide.
An imported font receives a deterministic Studio family name based on its content. The file is available after restart on the same editor profile. To use the same project on another computer, import the same font there. Font embedding in exported SVG is **off by default**; it is a per-font library preference (not a per-project checkbox). The control updates immediately, is disabled while persistence is pending, and rolls back visibly with an error on failure. Export grants take effect only when storage confirms the change; pending revocation suppresses embedding without affecting local rasterization. Only enable for fonts whose license permits redistribution. PNG export uses local fonts for rasterization. Imported SVG font CSS is never executed/installed automatically; only the narrowly generated Studio syntax is accepted and ignored with a warning. The existing SVG import size limit still applies.

### Font troubleshooting

- Unsupported signature or invalid decoded font: use a valid font file, not an SVG or renamed file.
- A family alias is shown after import; the picker shows the original filename. If a project opens with a fallback family or missing font, re-import the exact original file.
- Removing a font removes the local library entry, not the original file or other documents. Existing artwork may need its font reimported. Keep copies of fonts whose licensing allows your intended use.
- Clear embedding consent to keep future SVG exports free of that font data; this cannot alter already exported SVG files.

## Windows

Run `npm ci` then `npm run desktop:build -- --ci --bundles nsis,msi -- --locked` on Windows. The icon command generates deterministic installer bitmap assets before Tauri builds.
- NSIS setup and its generated uninstall.exe have branded custom welcome/finish/uninstall-confirmation pages, matched theme, application icon, banner, explicit optional shortcut and launch controls, and opt-in local data deletion.
- Installation location, license, progress and existing-installation migration use the Tauri/NSIS engine, not a replacement that could corrupt upgrades. WiX MSI uses branded artwork; Windows Installer's native controls and operating-system security/file dialogs remain OS-managed.
- Template is based on the upstream Tauri CLI 2.13.1 installer template (MIT; license included as a bundled resource). Review and rebase the template when updating the CLI dependency.
- Both Windows installer formats use Tauri’s Evergreen WebView2 offline installer mode. This enables first-time runtime installation without downloading it at setup time; the runtime can still receive Microsoft updates. CI checks each package is at least 100,000,000 bytes. Actual output sizes are commit-specific; v0.1.0 is unchanged. Linux and macOS are unaffected.
- CI builds Windows setup.exe and MSI and runs a silent installation/removal smoke test on Windows. Do not treat setup/uninstall binaries as hand-written system replacements or bypass UAC. Visually validate interactive install, license, directory choice, reinstall/upgrade, progress, finish, cancellation and both uninstall data choices on Windows before publishing a release.

## QA and troubleshooting

Run the brush dropdown and font library browser tests using `npm run test:e2e -- tests/custom-ui.spec.ts`. The font test imports and rejects a bad file, verifies default opt-out, intentionally delays storage completion to check the UI and export permission, and verifies grants and revocation persist after reload. Motion workflows have separate [regression coverage](motion-workflow.md). Before packaging, run `node scripts/check-path-casing.mjs` to prevent case-insensitive filename conflicts on Windows/macOS. Refer to the GitHub Actions run for the exact commit's build and smoke results.

The advanced raster import, SVG source editor and SVG Paste UI use the shared workspace tokens in `advanced-studio.css`. Crop preview, editable code, file drop feedback, layer insertion indicators and grouped keyframe controls share existing custom controls and responsive layout. See [advanced workflows](advanced-workflows.md).
