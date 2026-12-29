# Icon Studio

Open **Studio → Icon Studio**, search from the command palette, or click the library icon on the left tool rail. The catalog contains 1,544 entries derived from lockfile-pinned Lucide React 0.468.0, including a small number of equivalent icon designs under different names. Its data is generated before development, checking, testing and production builds and is not fetched over the network. The built web application precaches the lazy-loaded catalog and also bundles a readable `icon-license.txt`.

## Workflow

- Search by name (spaces and hyphens are supported). Filter by one of nine broad, overlapping name-based categories or favorites.
- Select an icon via its tile; selected tiles have a checkmark. Choose multiple icons, select the visible page, or remove entries from the selected list. Up to 100 icons per transaction.
- Select size (16–512 px), stroke weight (0.5–4 in 24-unit coordinates), color, cap, join and gap (0–128 px). Preview against a light or dark background.
- Click **Insert** to place the selected icons in a centered grid on the active artboard. Each icon is a separate named group of editable local-coordinate Bézier paths. Stroke width scales with size. A single undo restores the previous document. If the requested grid cannot fit, reduce the size, spacing or number selected.
- **SVG** exports the preview icon; **ZIP + sprite** exports all selected icons as individual SVG files plus a symbol sprite and license. The source SVG retains original primitive geometry; editable insertion converts elliptical arcs to Bézier contours and splits stroke-only subpaths into separately editable components.
- Favorites persist in local storage for the current application profile. Settings, selections and preview background are session-local to the dialog. Names are searchable, but categories are heuristic rather than an official Lucide taxonomy.

## Licensing

Lucide is ISC-licensed; inherited Feather portions are MIT-licensed. The build includes both notices in `icon-license.txt`; the dialog shows them, each direct SVG export contains metadata with notices, and ZIP exports include `LICENSE.txt`. Preserve the appropriate notices if redistributing icons or incorporating them into other artwork. Generic project exports are not a license management system; users must preserve attribution for derived works, including after ungrouping or editing icons.

## Verification

`npm test` covers all catalog entries, geometry validation, grouping, artboard fitting, history, styled SVG and archive contents. `npm run test:e2e -- tests/icon-studio.spec.ts` checks browser selection, favorites, archive download and undo. Production smoke tests exercise the catalog after going offline. Exact build and desktop verification status is in GitHub Actions.
