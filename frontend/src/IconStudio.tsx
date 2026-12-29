import { createElement, useMemo, useState } from "react";
import {
  LibraryBig,
  Search,
  Star,
  ChevronLeft,
  ChevronRight,
  Download,
  Grid2X2,
  Plus,
  Check,
  X,
  Info,
} from "lucide-react";
import { DialogShell } from "./WorkspaceDialogs";
import { StudioColor, StudioSelect } from "./StudioControls";
import {
  catalog,
  filterIcons,
  iconCategories,
  iconDefaults,
  iconGrid,
  iconSvg,
  iconZip,
  type CatalogIcon,
  type IconCategory,
  type IconSettings,
} from "./iconCatalog";
import { download } from "./format";
import type { Shape } from "./model";

const FAVORITES = "svg-studio.icon-favorites.v1";
const PAGE = 60;
function loadFavorites() {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(FAVORITES) || "[]");
    if (Array.isArray(value))
      return new Set<string>(
        value.filter(
          (v) => typeof v === "string" && catalog.items.some((i) => i.id === v),
        ),
      );
  } catch {}
  return new Set<string>();
}
function Preview({
  icon,
  size,
  settings,
}: {
  icon: CatalogIcon;
  size: number;
  settings: IconSettings;
}) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={settings.weight}
      strokeLinecap={settings.cap}
      strokeLinejoin={settings.join}
    >
      {icon.nodes.map(([tag, attrs], i) =>
        createElement(tag, { ...attrs, key: i }),
      )}
    </svg>
  );
}
export default function IconStudio({
  width,
  height,
  count,
  insert,
  close,
}: {
  width: number;
  height: number;
  count: number;
  insert: (layers: Shape[]) => void;
  close: () => void;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<IconCategory>("All icons");
  const [favorites, setFavorites] = useState(loadFavorites);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [chosen, setChosen] = useState<CatalogIcon[]>([]);
  const [page, setPage] = useState(0);
  const [settings, setSettings] = useState(iconDefaults);
  const [status, setStatus] = useState("");
  const [licenses, setLicenses] = useState(false);
  const [previewDark, setPreviewDark] = useState(false);
  const results = useMemo(
    () => filterIcons(query, category, onlyFavorites ? favorites : undefined),
    [query, category, onlyFavorites, favorites],
  );
  const pages = Math.max(1, Math.ceil(results.length / PAGE));
  const currentPage = Math.min(page, pages - 1);
  const visible = results.slice(currentPage * PAGE, (currentPage + 1) * PAGE);
  const preview = chosen.at(-1) ?? visible[0];
  const picked = new Set(chosen.map((i) => i.id));
  const change = <K extends keyof IconSettings>(
    key: K,
    value: IconSettings[K],
  ) => {
    setSettings((s) => ({ ...s, [key]: value }));
    setStatus("");
  };
  function toggle(icon: CatalogIcon) {
    setStatus("");
    if (picked.has(icon.id))
      setChosen((items) => items.filter((i) => i.id !== icon.id));
    else if (chosen.length < 100) setChosen((items) => [...items, icon]);
    else setStatus("You can select up to 100 icons at a time.");
  }
  function selectPage() {
    const additions = visible.filter((i) => !picked.has(i.id));
    if (chosen.length + additions.length > 100) {
      setStatus("Selection limit: 100 icons. Clear some icons first.");
      return;
    }
    setChosen([...chosen, ...additions]);
    setStatus("");
  }
  function favorite(icon: CatalogIcon) {
    const next = new Set(favorites);
    if (next.has(icon.id)) next.delete(icon.id);
    else next.add(icon.id);
    setFavorites(next);
    try {
      localStorage.setItem(FAVORITES, JSON.stringify([...next]));
    } catch {
      setStatus("Favorites are available for this session only.");
    }
  }
  function insertIcons() {
    try {
      const layers = iconGrid(chosen, settings, width, height);
      if (count + layers.length > 10000)
        throw Error("Artboard object limit reached.");
      if (!layers.length) throw Error("No editable icon geometry.");
      insert(layers);
      close();
    } catch (e) {
      setStatus(String(e));
    }
  }
  function save(zip: boolean) {
    try {
      if (zip)
        download(
          "svg-studio-icons.zip",
          new Blob([new Uint8Array(iconZip(chosen, settings))], {
            type: "application/zip",
          }),
        );
      else if (preview)
        download(
          preview.id + ".svg",
          new Blob([iconSvg(preview, settings)], { type: "image/svg+xml" }),
        );
    } catch (e) {
      setStatus(String(e));
    }
  }
  return (
    <DialogShell
      title="Icon Studio"
      icon={<LibraryBig size={19} />}
      wide
      close={close}
    >
      <div className="icon-studio">
        <div className="icon-catalog">
          <div className="icon-search-row">
            <label className="icon-search">
              <Search size={16} />
              <input
                aria-label="Search icons"
                placeholder="Search by name…"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(0);
                }}
                autoFocus
              />
              {query && (
                <button
                  title="Clear icon search"
                  onClick={() => {
                    setQuery("");
                    setPage(0);
                  }}
                >
                  <X size={14} />
                </button>
              )}
            </label>
            <button
              className={onlyFavorites ? "icon-filter active" : "icon-filter"}
              aria-pressed={onlyFavorites}
              onClick={() => {
                setOnlyFavorites(!onlyFavorites);
                setPage(0);
              }}
            >
              <Star size={15} /> Favorites
            </button>
          </div>
          <div className="icon-facets">
            <StudioSelect
              aria-label="Icon category"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value as IconCategory);
                setPage(0);
              }}
            >
              {Object.keys(iconCategories).map((v) => (
                <option key={v}>{v}</option>
              ))}
            </StudioSelect>
            <small>
              {results.length.toLocaleString()} icons ·{" "}
              {catalog.items.length.toLocaleString()} total
            </small>
          </div>
          <div className="icon-grid" role="group" aria-label="Icon results">
            {visible.map((icon) => (
              <button
                title={icon.id}
                aria-label={"Select " + icon.id}
                aria-pressed={picked.has(icon.id)}
                className={"icon-tile " + (picked.has(icon.id) ? "picked" : "")}
                key={icon.id}
                onClick={() => toggle(icon)}
              >
                <Preview icon={icon} size={28} settings={settings} />
                <span>{icon.id}</span>
                {picked.has(icon.id) ? (
                  <Check size={12} className="tile-marker" />
                ) : favorites.has(icon.id) ? (
                  <Star size={11} className="tile-marker" />
                ) : null}
              </button>
            ))}
            {!results.length && (
              <div className="icon-empty">
                <Search size={25} /> No matching icons.
              </div>
            )}
          </div>
          <div className="icon-pagination">
            <button
              title="Previous icon page"
              disabled={!currentPage}
              onClick={() => setPage(currentPage - 1)}
            >
              <ChevronLeft size={17} />
            </button>
            <span>
              Page {currentPage + 1} / {pages}
            </span>
            <button
              title="Next icon page"
              disabled={currentPage + 1 >= pages}
              onClick={() => setPage(currentPage + 1)}
            >
              <ChevronRight size={17} />
            </button>
          </div>
        </div>
        <aside className="icon-settings">
          <div
            className={"icon-preview " + (previewDark ? "dark-preview" : "")}
            style={{ color: settings.color }}
          >
            {preview ? (
              <Preview icon={preview} size={100} settings={settings} />
            ) : (
              <Grid2X2 size={42} />
            )}
          </div>
          <button
            className="icon-preview-toggle"
            aria-pressed={previewDark}
            onClick={() => setPreviewDark(!previewDark)}
          >
            {previewDark
              ? "Light preview background"
              : "Dark preview background"}
          </button>
          <div className="icon-preview-name">
            <strong>{preview?.id ?? "No icon selected"}</strong>
            <button
              title={
                preview && favorites.has(preview.id)
                  ? "Remove favorite"
                  : "Add favorite"
              }
              aria-pressed={!!preview && favorites.has(preview.id)}
              disabled={!preview}
              onClick={() => preview && favorite(preview)}
            >
              <Star
                size={17}
                fill={
                  preview && favorites.has(preview.id) ? "currentColor" : "none"
                }
              />
            </button>
          </div>
          <div className="icon-settings-fields">
            <label>
              Size (px)
              <input
                aria-label="Icon size"
                type="number"
                min="16"
                max="512"
                value={settings.size}
                onChange={(e) => change("size", e.target.valueAsNumber)}
              />
            </label>
            <label>
              Stroke weight
              <input
                aria-label="Icon stroke weight"
                type="number"
                min=".5"
                max="4"
                step=".25"
                value={settings.weight}
                onChange={(e) => change("weight", e.target.valueAsNumber)}
              />
            </label>
            <label>
              Color
              <StudioColor
                aria-label="Icon color"
                value={settings.color}
                onChange={(e) => change("color", e.target.value)}
              />
            </label>
            <label>
              Spacing (px)
              <input
                aria-label="Icon spacing"
                type="number"
                min="0"
                max="128"
                value={settings.gap}
                onChange={(e) => change("gap", e.target.valueAsNumber)}
              />
            </label>
            <label>
              Line cap
              <StudioSelect
                aria-label="Icon line cap"
                value={settings.cap}
                onChange={(e) =>
                  change("cap", e.target.value as IconSettings["cap"])
                }
              >
                {["round", "square", "butt"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </StudioSelect>
            </label>
            <label>
              Line join
              <StudioSelect
                aria-label="Icon line join"
                value={settings.join}
                onChange={(e) =>
                  change("join", e.target.value as IconSettings["join"])
                }
              >
                {["round", "bevel", "miter"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </StudioSelect>
            </label>
          </div>
          <div className="icon-selection">
            <strong>{chosen.length} selected</strong>
            <button
              title="Select current page"
              disabled={
                !visible.length || visible.every((i) => picked.has(i.id))
              }
              onClick={selectPage}
            >
              Select page
            </button>
            <button
              disabled={!chosen.length}
              onClick={() => {
                setChosen([]);
                setStatus("");
              }}
            >
              Clear
            </button>
          </div>
          <div className="icon-selected-list" aria-label="Selected icons">
            {chosen.map((icon) => (
              <button
                key={icon.id}
                title={"Remove " + icon.id}
                onClick={() => toggle(icon)}
              >
                {icon.id}
                <X size={11} />
              </button>
            ))}
          </div>
          <button
            className="icon-license-link"
            onClick={() => setLicenses(!licenses)}
            aria-expanded={licenses}
          >
            <Info size={14} /> Lucide {catalog.version} · ISC / MIT
          </button>
          {licenses && <pre className="icon-license">{catalog.license}</pre>}
          {status && (
            <p className="icon-error" role="alert">
              {status}
            </p>
          )}
        </aside>
      </div>
      <footer className="icon-footer">
        <small>
          Editable vector groups · current artboard {width} × {height}
        </small>
        <button disabled={!preview} onClick={() => save(false)}>
          <Download size={14} /> SVG
        </button>
        <button disabled={!chosen.length} onClick={() => save(true)}>
          <Download size={14} /> ZIP + sprite
        </button>
        <button
          className="primary-button"
          disabled={!chosen.length}
          onClick={insertIcons}
        >
          <Plus size={16} /> Insert {chosen.length || ""}{" "}
          {chosen.length === 1 ? "icon" : "icons"}
        </button>
      </footer>
    </DialogShell>
  );
}
