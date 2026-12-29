import { studioConfirm, studioPrompt } from "./studioDialogs";
import { StudioSelect } from "./StudioControls";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Search,
  FolderOpen,
  FilePlus,
  Clock,
  Trash2,
  Settings2,
  X,
  Command,
  Boxes,
  Plus,
  Download,
  Image as ImageIcon,
  Check,
  ArrowRight,
} from "lucide-react";
import {
  type Document,
  Shape,
  activeBoard,
  newDocument,
  uid,
  parseDocument,
} from "./model";
import {
  type Preferences,
  defaultPreferences,
  recentProjects,
  removeProject,
  library,
  saveLibrary,
  createAsset,
  instantiateAsset,
  styleToken,
  Library,
  Token,
} from "./workspace";
import { svgMarkup, download } from "./format";
export function DialogShell({
  title,
  icon,
  close,
  children,
  wide = false,
}: {
  title: string;
  icon: ReactNode;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    const el = root.current;
    const first =
      el?.querySelector<HTMLElement>("[autofocus],input:not([type=hidden])") ??
      el?.querySelector<HTMLElement>("button");
    first?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
        return;
      }
      if (e.key !== "Tab" || !el) return;
      const nodes = [
        ...el.querySelectorAll<HTMLElement>(
          'button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]',
        ),
      ].filter((n) => n.getClientRects().length > 0);
      if (!nodes.length) return;
      const i = nodes.indexOf(document.activeElement as HTMLElement);
      if ((!e.shiftKey && i === nodes.length - 1) || (e.shiftKey && i === 0)) {
        e.preventDefault();
        nodes[e.shiftKey ? nodes.length - 1 : 0].focus();
      }
    };
    el?.addEventListener("keydown", key);
    return () => {
      el?.removeEventListener("keydown", key);
      previous?.focus();
    };
  }, []);
  return (
    <div
      className="modal-backdrop"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <section
        ref={root}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={
          "studio-modal workspace-dialog " + (wide ? "wide-dialog" : "")
        }
      >
        <header>
          <div>
            {icon}
            {title}
          </div>
          <button title={"Close " + title} onClick={close}>
            <X size={18} />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}
export type Action = { category: string; label: string; action: () => void };
export function CommandPalette({
  actions,
  close,
}: {
  actions: Action[];
  close: () => void;
}) {
  const [query, setQuery] = useState(""),
    [active, setActive] = useState(0);
  const list = actions.filter((a) =>
    (a.category + " " + a.label)
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const go = (i: number) => {
    const a = list[i];
    if (a) {
      close();
      a.action();
    }
  };
  return (
    <DialogShell
      title="Command palette"
      icon={<Command size={18} />}
      close={close}
    >
      <div className="palette-search">
        <Search size={19} />
        <input
          autoFocus
          value={query}
          placeholder="Find a tool or command…"
          aria-label="Find command"
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setActive((i) =>
                Math.max(
                  0,
                  Math.min(
                    list.length - 1,
                    i + (e.key === "ArrowDown" ? 1 : -1),
                  ),
                ),
              );
            } else if (e.key === "Enter") {
              e.preventDefault();
              go(active);
            }
          }}
        />
      </div>
      <div className="palette-results">
        {list.map((a, i) => (
          <button
            key={a.category + a.label}
            className={active === i ? "chosen" : ""}
            onMouseEnter={() => setActive(i)}
            onClick={() => go(i)}
          >
            <div>
              <small>{a.category}</small>
              <b>{a.label}</b>
            </div>
            <ArrowRight size={15} />
          </button>
        ))}
        {!list.length && <p className="empty-info">No matching command.</p>}
      </div>
      <footer>
        <small>↑ ↓ Navigate · Enter Run · Esc Close</small>
      </footer>
    </DialogShell>
  );
}
export function PreferencesDialog({
  prefs,
  change,
  close,
}: {
  prefs: Preferences;
  change: (p: Preferences) => void;
  close: () => void;
}) {
  const set = (p: Partial<Preferences>) => change({ ...prefs, ...p });
  return (
    <DialogShell
      title="Workspace settings"
      icon={<Settings2 size={18} />}
      close={close}
    >
      <div className="settings-content">
        <h3>Appearance</h3>
        <div className="settings-row">
          <div>
            <b>Theme</b>
            <small>Editor chrome and panels</small>
          </div>
          <StudioSelect
            aria-label="Workspace theme"
            value={prefs.theme}
            onChange={(e) =>
              set({ theme: e.target.value as Preferences["theme"] })
            }
          >
            <option value="dark">Graphite dark</option>
            <option value="light">Light</option>
          </StudioSelect>
        </div>
        <div className="settings-row">
          <div>
            <b>Viewport renderer</b>
            <small>
              SVG for precise markup; Canvas2D for batched drawing; WebGL2 for
              shader-based geometry; WebGPU for WGSL vector rendering with
              automatic CPU fallback.
            </small>
          </div>
          <StudioSelect
            aria-label="Viewport renderer"
            value={prefs.renderer}
            onChange={(e) =>
              set({ renderer: e.target.value as Preferences["renderer"] })
            }
          >
            <option value="svg">SVG</option>
            <option value="canvas">Canvas2D</option>
            <option value="gpu">GPU · WebGL2</option>
            <option value="webgpu">GPU · WebGPU</option>
          </StudioSelect>
        </div>
        <h3>Layout</h3>
        <div className="settings-row">
          <b>Layers width</b>
          <input
            type="range"
            aria-label="Layers width"
            min={160}
            max={380}
            value={prefs.leftWidth}
            onChange={(e) => set({ leftWidth: e.target.valueAsNumber })}
          />
          <span>{prefs.leftWidth}px</span>
        </div>
        <div className="settings-row">
          <b>Inspector width</b>
          <input
            type="range"
            aria-label="Inspector width"
            min={220}
            max={430}
            value={prefs.rightWidth}
            onChange={(e) => set({ rightWidth: e.target.valueAsNumber })}
          />
          <span>{prefs.rightWidth}px</span>
        </div>
        <h3>Editing</h3>
        {(["grid", "snap", "timeline"] as const).map((k) => (
          <label className="settings-row" key={k}>
            <b>
              {k === "grid"
                ? "Artboard grid"
                : k === "snap"
                  ? "Snap to grid"
                  : "Timeline visible"}
            </b>
            <input
              type="checkbox"
              checked={prefs[k]}
              onChange={(e) => set({ [k]: e.target.checked })}
            />
          </label>
        ))}
      </div>
      <footer>
        <button
          className="sub-button"
          onClick={() => change({ ...defaultPreferences })}
        >
          Reset defaults
        </button>
        <button className="primary-button" onClick={close}>
          Done
        </button>
      </footer>
    </DialogShell>
  );
}
const presets = [
  ["Blank canvas", 960, 640],
  ["Desktop UI", 1440, 900],
  ["Mobile UI", 390, 844],
  ["Social square", 1080, 1080],
  ["HD video", 1920, 1080],
  ["A4 portrait", 794, 1123],
] as const;
export function ProjectHub({
  close,
  open,
  create,
  importFile,
}: {
  close: () => void;
  open: (d: Document) => void;
  create: (d: Document) => void;
  importFile: () => void;
}) {
  const [list, setList] = useState<Awaited<ReturnType<typeof recentProjects>>>(
      [],
    ),
    [error, setError] = useState(""),
    [name, setName] = useState("Untitled design"),
    [w, setW] = useState(960),
    [h, setH] = useState(640);
  const refresh = () =>
    recentProjects()
      .then(setList)
      .catch(() =>
        setError("Local project history is unavailable in this browser."),
      );
  useEffect(() => {
    void refresh();
  }, []);
  return (
    <DialogShell
      title="Projects"
      icon={<FolderOpen size={18} />}
      close={close}
      wide
    >
      <div className="project-hub">
        <section className="project-create">
          <div className="project-brand">
            <img src="./logo.webp" alt="SVG Studio logo" />
            <div>
              <h2>Create a document</h2>
              <p>Start from a valid artboard size.</p>
            </div>
          </div>
          <div className="preset-grid">
            {presets.map(([title, width, height]) => (
              <button
                className={w === width && h === height ? "chosen" : ""}
                key={title}
                onClick={() => {
                  setW(width);
                  setH(height);
                }}
              >
                <span
                  className="preset-shape"
                  style={{ aspectRatio: width + "/" + height }}
                />
                <b>{title}</b>
                <small>
                  {width} × {height}
                </small>
              </button>
            ))}
          </div>
          <label className="field-label">
            Document name
            <input
              aria-label="New document name"
              value={name}
              onChange={(e) => setName(e.target.value.slice(0, 200))}
            />
          </label>
          <div className="field-grid">
            <label className="field-label">
              Width
              <input
                aria-label="New width"
                type="number"
                min={1}
                max={16384}
                value={w}
                onChange={(e) =>
                  setW(
                    Math.max(1, Math.min(16384, e.target.valueAsNumber || 1)),
                  )
                }
              />
            </label>
            <label className="field-label">
              Height
              <input
                aria-label="New height"
                type="number"
                min={1}
                max={16384}
                value={h}
                onChange={(e) =>
                  setH(
                    Math.max(1, Math.min(16384, e.target.valueAsNumber || 1)),
                  )
                }
              />
            </label>
          </div>
          <div className="studio-buttons">
            <button
              className="primary-button"
              onClick={() => {
                const d = newDocument();
                d.name = name.trim() || "Untitled design";
                d.boards[0].width = w;
                d.boards[0].height = h;
                create(d);
                close();
              }}
            >
              <FilePlus size={15} /> Create
            </button>
            <button
              className="sub-button"
              onClick={() => {
                close();
                importFile();
              }}
            >
              <FolderOpen size={15} /> Open file
            </button>
          </div>
        </section>
        <section className="recent-projects">
          <h3>
            <Clock size={15} /> Recent local projects
          </h3>
          {list.map((p) => (
            <div className="recent-row" key={p.id}>
              <button
                onClick={() => {
                  try {
                    open(parseDocument(JSON.stringify(p.doc)));
                    close();
                  } catch (e) {
                    setError(String(e));
                  }
                }}
              >
                <b>{p.name}</b>
                <small>
                  {p.doc.boards.length} artboards ·{" "}
                  {new Date(p.time).toLocaleDateString()}
                </small>
              </button>
              <button
                title={"Forget " + p.name}
                onClick={async () => {
                  if (
                    await studioConfirm(
                      "Remove local history snapshot? Downloaded files are not deleted.",
                    )
                  ) {
                    await removeProject(p.id);
                    await refresh();
                  }
                }}
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
          {!list.length && (
            <p className="empty-info">
              Saved and opened documents appear here. All history stays on this
              device.
            </p>
          )}
          <small role="status">{error}</small>
        </section>
      </div>
    </DialogShell>
  );
}
export function AssetStudio({
  doc,
  selected,
  apply,
  close,
}: {
  doc: Document;
  selected: string[];
  apply: (objects: Shape[], ids?: string[]) => void;
  close: () => void;
}) {
  const [lib, setLib] = useState<Library>(library),
    [query, setQuery] = useState(""),
    [error, setError] = useState(""),
    [tab, setTab] = useState<"assets" | "tokens">("assets");
  const b = activeBoard(doc),
    selection = b.objects.filter((s) => selected.includes(s.id) && !s.locked),
    primary = selection[0];
  function preview(a: Library["assets"][number]) {
    try {
      const d = newDocument(),
        b = d.boards[0];
      b.objects = instantiateAsset(a, 8, 8);
      b.width = Math.min(
        16384,
        Math.max(1, ...b.objects.map((s) => s.x + s.w + 8)),
      );
      b.height = Math.min(
        16384,
        Math.max(1, ...b.objects.map((s) => s.y + s.h + 8)),
      );
      return (
        "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgMarkup(d))
      );
    } catch {
      return undefined;
    }
  }
  function persist(next: Library) {
    try {
      saveLibrary(next);
      setLib(next);
      setError("");
    } catch (e) {
      setError(String(e));
    }
  }
  function useToken(token: Token) {
    try {
      const d = newDocument();
      d.boards[0].objects = selection.map((s) => ({
        ...s,
        fill: token.fill,
        stroke: token.stroke,
        strokeWidth: token.strokeWidth,
        typography: s.kind === "text" ? token.typography : s.typography,
        fontSize: s.kind === "text" ? token.fontSize : s.fontSize,
      }));
      const verified = parseDocument(JSON.stringify(d)).boards[0].objects;
      apply(b.objects.map((s) => verified.find((v) => v.id === s.id) ?? s));
    } catch (e) {
      setError(String(e));
    }
  }
  return (
    <DialogShell
      title="Assets & styles"
      icon={<Boxes size={18} />}
      close={close}
      wide
    >
      <div className="assets-content">
        <div className="asset-tabs">
          <button
            className={tab === "assets" ? "active" : ""}
            onClick={() => setTab("assets")}
          >
            Reusable assets
          </button>
          <button
            className={tab === "tokens" ? "active" : ""}
            onClick={() => setTab("tokens")}
          >
            Style tokens
          </button>
          <span className="spacer" />
          <input
            placeholder="Search library…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {tab === "assets" ? (
            <button
              className="primary-button"
              disabled={!selection.length}
              onClick={async () => {
                const name = await studioPrompt(
                  "Asset name",
                  primary?.name ?? "Asset",
                );
                if (name)
                  try {
                    persist({
                      ...lib,
                      assets: [
                        ...lib.assets,
                        createAsset(name, selection),
                      ].slice(-100),
                    });
                  } catch (e) {
                    setError(String(e));
                  }
              }}
            >
              <Plus size={15} /> Save selection
            </button>
          ) : (
            <button
              className="primary-button"
              disabled={!primary}
              onClick={async () => {
                const name = await studioPrompt(
                  "Style token name",
                  primary?.name ?? "Style",
                );
                if (name && primary)
                  persist({
                    ...lib,
                    tokens: [...lib.tokens, styleToken(name, primary)].slice(
                      -300,
                    ),
                  });
              }}
            >
              <Plus size={15} /> Capture style
            </button>
          )}
        </div>
        {tab === "assets" ? (
          <div className="asset-grid">
            {lib.assets
              .filter((a) => a.name.toLowerCase().includes(query.toLowerCase()))
              .map((a) => (
                <div className="asset-card" key={a.id}>
                  <button
                    className="asset-preview"
                    onClick={() => {
                      try {
                        const next = instantiateAsset(a, 36, 36);
                        apply(
                          [...b.objects, ...next],
                          next.map((s) => s.id),
                        );
                        close();
                      } catch (e) {
                        setError(String(e));
                      }
                    }}
                  >
                    <img src={preview(a)} alt={"Preview: " + a.name} />
                  </button>
                  <div>
                    <b>{a.name}</b>
                    <small>{a.objects.length} layers</small>
                    <button
                      title={"Delete " + a.name}
                      onClick={() =>
                        persist({
                          ...lib,
                          assets: lib.assets.filter((v) => v.id !== a.id),
                        })
                      }
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
          </div>
        ) : (
          <div className="token-list">
            {lib.tokens
              .filter((t) => t.name.toLowerCase().includes(query.toLowerCase()))
              .map((t) => (
                <div className="settings-row" key={t.id}>
                  <span
                    className="token-swatch"
                    style={{
                      background:
                        t.fill.kind === "solid"
                          ? t.fill.color
                          : t.fill.stops[0].color,
                    }}
                  />
                  <b>{t.name}</b>
                  <span className="spacer" />
                  <button
                    className="sub-button"
                    disabled={!selection.length}
                    onClick={() => useToken(t)}
                  >
                    Apply
                  </button>
                  <button
                    title={"Delete " + t.name}
                    onClick={() =>
                      persist({
                        ...lib,
                        tokens: lib.tokens.filter((v) => v.id !== t.id),
                      })
                    }
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
          </div>
        )}
        {(tab === "assets" ? !lib.assets.length : !lib.tokens.length) && (
          <p className="empty-info">
            Select artwork and capture it into the local reusable library.
            Inserted copies remain independently editable.
          </p>
        )}
        <small role="status">{error}</small>
      </div>
      <footer>
        <button
          className="sub-button"
          onClick={() =>
            download(
              "svg-studio-assets.json",
              new Blob([JSON.stringify(lib, null, 2)], {
                type: "application/json",
              }),
            )
          }
        >
          <Download size={14} /> Export library JSON
        </button>
        <button className="primary-button" onClick={close}>
          Done
        </button>
      </footer>
    </DialogShell>
  );
}
