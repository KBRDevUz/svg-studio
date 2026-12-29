import { useRef, useState } from "react";
import {
  ArrowLeft,
  Palette,
  PanelTop,
  Grid3X3,
  Monitor,
  FilePlus2,
  ShieldCheck,
  Search,
  RotateCcw,
  Download,
  Upload,
  Check,
  Settings2,
} from "lucide-react";
import { StudioColor, StudioSelect } from "./StudioControls";
import {
  defaultPreferences,
  exportPreferences,
  importPreferences,
  type Preferences,
} from "./workspace";
import { themes, themeFor } from "./themes";
import { download } from "./format";
import { studioConfirm } from "./studioDialogs";

const groups = [
  {
    id: "appearance",
    name: "Appearance",
    icon: Palette,
    keywords: "theme accent color density font size dark light system motion",
  },
  {
    id: "layout",
    name: "Workspace & panels",
    icon: PanelTop,
    keywords:
      "layout home startup left right inspector layers timeline tools collapse width height reset",
  },
  {
    id: "editing",
    name: "Editing & navigation",
    icon: Grid3X3,
    keywords: "grid snap step nudge keyboard zoom wheel fit dots",
  },
  {
    id: "rendering",
    name: "Rendering",
    icon: Monitor,
    keywords: "renderer SVG Canvas2D WebGL WebGPU",
  },
  {
    id: "documents",
    name: "New documents",
    icon: FilePlus2,
    keywords: "default width height background duration fps artboard",
  },
  {
    id: "storage",
    name: "Storage & recovery",
    icon: ShieldCheck,
    keywords: "local recovery delay export import reset privacy settings file",
  },
] as const;
type Group = (typeof groups)[number]["id"];
export function SettingsPage({
  prefs,
  change,
  close,
}: {
  prefs: Preferences;
  change: (p: Preferences) => void;
  close: () => void;
}) {
  const [group, setGroup] = useState<Group>("appearance"),
    [query, setQuery] = useState(""),
    [status, setStatus] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const set = (p: Partial<Preferences>) => {
    change({ ...prefs, ...p });
    setStatus("");
  };
  const search = query.toLowerCase().trim();
  const matching = groups.filter(
    (g) =>
      !search || (g.name + " " + g.keywords).toLowerCase().includes(search),
  );
  const displayed = search ? matching.map((g) => g.id) : [group];
  const palette = themeFor(prefs.theme).palette;
  const row = (
    title: string,
    description: string,
    control: React.ReactNode,
  ) => (
    <div className="settings-item">
      <div>
        <strong>{title}</strong>
        <small>{description}</small>
      </div>
      <div className="settings-control">{control}</div>
    </div>
  );
  const check = (key: keyof Preferences, title: string, description: string) =>
    row(
      title,
      description,
      <label className="setting-switch">
        <input
          aria-label={title}
          type="checkbox"
          checked={Boolean(prefs[key])}
          onChange={(e) => set({ [key]: e.target.checked })}
        />
        <span>{prefs[key] ? "On" : "Off"}</span>
      </label>,
    );
  const range = (
    key: keyof Preferences,
    title: string,
    desc: string,
    min: number,
    max: number,
    unit: string,
    step = 1,
  ) =>
    row(
      title,
      desc,
      <div className="setting-range">
        <input
          aria-label={title}
          type="range"
          min={min}
          max={max}
          step={step}
          value={Number(prefs[key])}
          onChange={(e) => set({ [key]: e.target.valueAsNumber })}
        />
        <span>
          {prefs[key]}
          {unit}
        </span>
      </div>,
    );
  const numeric = (
    key: keyof Preferences,
    title: string,
    desc: string,
    min: number,
    max: number,
    step = 1,
  ) =>
    row(
      title,
      desc,
      <input
        aria-label={title}
        type="number"
        min={min}
        max={max}
        step={step}
        value={Number(prefs[key])}
        onChange={(e) => {
          if (Number.isFinite(e.target.valueAsNumber))
            set({
              [key]: Math.min(max, Math.max(min, e.target.valueAsNumber)),
            });
        }}
      />,
    );
  const sections: Record<Group, React.ReactNode> = {
    appearance: (
      <>
        <div className="theme-intro">
          <h3>Color theme</h3>
          <p>
            Choose a palette; changes apply to the entire application
            immediately.
          </p>
        </div>
        <StudioSelect
          aria-label="Workspace theme"
          value={prefs.theme}
          onChange={(e) => set({ theme: e.target.value })}
        >
          <option value="system">Follow system</option>
          {themes.map((t) => (
            <option value={t.id} key={t.id}>
              {t.name}
            </option>
          ))}
        </StudioSelect>
        <div className="theme-cards">
          <button
            className={
              "theme-card " + (prefs.theme === "system" ? "selected" : "")
            }
            aria-pressed={prefs.theme === "system"}
            onClick={() => set({ theme: "system" })}
          >
            <div className="theme-preview system-theme-preview">
              <span />
              <span />
              <span />
            </div>
            <span>
              Follow system {prefs.theme === "system" && <Check size={15} />}
            </span>
          </button>
          {themes.map((t) => (
            <button
              key={t.id}
              className={
                "theme-card " + (prefs.theme === t.id ? "selected" : "")
              }
              aria-pressed={prefs.theme === t.id}
              onClick={() => set({ theme: t.id })}
            >
              <div
                className="theme-preview"
                style={{ background: t.palette.chrome, color: t.palette.text }}
              >
                <span style={{ background: t.palette.panel }} />
                <span style={{ background: t.palette.canvas }} />
                <span
                  style={{
                    background: t.palette.surface,
                    borderColor: t.palette.accent,
                  }}
                />
                <i style={{ background: t.palette.accent }} />
              </div>
              <span>
                {t.name}
                {prefs.theme === t.id && <Check size={15} />}
              </span>
            </button>
          ))}
        </div>
        {row(
          "Accent color",
          "Override the selected palette’s accent. Focus colors remain contrast-adjusted.",
          <div className="setting-color">
            <StudioColor
              aria-label="Custom accent color"
              value={prefs.accent || palette.accent}
              onChange={(e) => set({ accent: e.target.value })}
            />
            <span>{prefs.accent || "Theme default"}</span>
            <button
              className="sub-button"
              disabled={!prefs.accent}
              onClick={() => set({ accent: "" })}
            >
              Reset
            </button>
          </div>,
        )}
        {row(
          "Interface density",
          "Compact mode reduces spacing in toolbars and panels.",
          <StudioSelect
            aria-label="Interface density"
            value={prefs.density}
            onChange={(e) =>
              set({ density: e.target.value as Preferences["density"] })
            }
          >
            <option value="comfortable">Comfortable</option>
            <option value="compact">Compact</option>
          </StudioSelect>,
        )}
        {range(
          "fontSize",
          "Interface font size",
          "Text size for menus, panels and settings.",
          11,
          16,
          " px",
        )}
        {check(
          "reducedMotion",
          "Reduce interface motion",
          "Disable decorative transitions; document animation remains available.",
        )}
      </>
    ),
    layout: (
      <>
        {row(
          "Startup screen",
          "Home is the default. You can opt into reopening the Studio directly.",
          <StudioSelect
            aria-label="Startup screen"
            value={prefs.startup}
            onChange={(e) =>
              set({ startup: e.target.value as Preferences["startup"] })
            }
          >
            <option value="home">Home</option>
            <option value="studio">Studio</option>
          </StudioSelect>,
        )}
        {check("leftVisible", "Layers panel", "Show or hide the left dock.")}
        {check(
          "leftCollapsed",
          "Collapse Layers panel",
          "Keep a narrow restore strip instead of the complete panel.",
        )}
        {range(
          "leftWidth",
          "Layers width",
          "Preferred width; drag the panel divider for precision.",
          160,
          520,
          " px",
        )}
        {check(
          "rightVisible",
          "Properties / AI panel",
          "Show or hide the dock on the right.",
        )}
        {check(
          "rightCollapsed",
          "Collapse right panel",
          "Keep a narrow restore strip.",
        )}
        {range(
          "rightWidth",
          "Inspector width",
          "Applies to properties, brush, color and AI tabs.",
          230,
          660,
          " px",
        )}
        {check("toolsVisible", "Tool rail", "Show the vertical tool launcher.")}
        {check(
          "timelineVisible",
          "Timeline panel",
          "Hide the timeline entirely or restore it from the Workspace toolbar.",
        )}
        {check(
          "timeline",
          "Timeline expanded",
          "Show the animation tracks instead of the compact controls.",
        )}
        {range(
          "timelineHeight",
          "Timeline height",
          "Preferred height of the expanded timeline.",
          150,
          580,
          " px",
        )}
        {row(
          "Reset workspace layout",
          "Restore default panel sizes and visibility, preserving theme and documents.",
          <button
            className="sub-button"
            onClick={() =>
              set(
                Object.fromEntries(
                  [
                    "leftWidth",
                    "rightWidth",
                    "timelineHeight",
                    "leftVisible",
                    "rightVisible",
                    "leftCollapsed",
                    "rightCollapsed",
                    "toolsVisible",
                    "timelineVisible",
                    "timeline",
                  ].map((k) => [k, defaultPreferences[k as keyof Preferences]]),
                ) as Partial<Preferences>,
              )
            }
          >
            <RotateCcw size={15} /> Reset layout
          </button>,
        )}
      </>
    ),
    editing: (
      <>
        {check("grid", "Artboard grid", "Display a grid across the artboard.")}
        {check(
          "snap",
          "Snap to grid",
          "Align edits to the configured grid step.",
        )}
        {range(
          "gridSize",
          "Grid spacing",
          "Consistent spacing across SVG, Canvas2D and GPU renderers.",
          2,
          256,
          " px",
        )}
        {numeric(
          "nudge",
          "Arrow key step",
          "Distance moved with the arrow keys.",
          0.1,
          100,
          0.1,
        )}
        {numeric(
          "largeNudge",
          "Shift + arrow step",
          "Distance moved with Shift and an arrow key.",
          1,
          1000,
        )}
        {range(
          "zoomStep",
          "Zoom increment",
          "Percentage used by zoom buttons and wheel zoom.",
          5,
          50,
          "%",
        )}
        {check(
          "wheelZoom",
          "Scroll wheel zooms",
          "When enabled, wheel zooms and Ctrl/Command+wheel pans.",
        )}
        {check(
          "autoFitResize",
          "Fit artboard on resize",
          "Automatically fit when resizing the editor or adjusting docks. Disable to preserve your zoom and pan.",
        )}
        {check(
          "workspaceDots",
          "Workspace dot grid",
          "Show the subtle dotted pattern behind the artboard.",
        )}
      </>
    ),
    rendering: (
      <>
        {row(
          "Viewport renderer",
          "SVG is the reference renderer. Canvas2D, WebGL2 and WebGPU may use raster fallback for unsupported content.",
          <StudioSelect
            aria-label="Viewport renderer"
            value={prefs.renderer}
            onChange={(e) =>
              set({ renderer: e.target.value as Preferences["renderer"] })
            }
          >
            <option value="svg">SVG · reference</option>
            <option value="canvas">Canvas2D</option>
            <option value="gpu">GPU · WebGL2</option>
            <option value="webgpu">GPU · WebGPU</option>
          </StudioSelect>,
        )}
        <p className="settings-note">
          Renderer preferences affect the interactive viewport; exports retain
          their original rendering pipeline and document data.
        </p>
      </>
    ),
    documents: (
      <>
        {numeric(
          "defaultWidth",
          "Default artboard width",
          "Width for new custom documents, in pixels.",
          1,
          16384,
        )}
        {numeric(
          "defaultHeight",
          "Default artboard height",
          "Height for new custom documents, in pixels.",
          1,
          16384,
        )}
        {numeric(
          "defaultFps",
          "Default frame rate",
          "Frames per second of a new animation document.",
          1,
          120,
        )}
        {numeric(
          "defaultDuration",
          "Default duration",
          "Seconds of a new animation document.",
          0.01,
          3600,
          0.01,
        )}
        {row(
          "Default artboard background",
          "Fill for new artboards; clear it for transparent exports. Existing artwork is not recolored.",
          <div className="setting-color">
            <StudioColor
              aria-label="Default artboard background"
              value={prefs.defaultBackground || "#ffffff"}
              onChange={(e) => set({ defaultBackground: e.target.value })}
            />
            <button
              className="sub-button"
              disabled={!prefs.defaultBackground}
              onClick={() => set({ defaultBackground: "" })}
            >
              No background
            </button>
          </div>,
        )}
      </>
    ),
    storage: (
      <>
        {range(
          "recoveryDelay",
          "Recovery save delay",
          "Delay after an edit before the local recovery copy is saved.",
          250,
          5000,
          " ms",
          250,
        )}
        {row(
          "Export preferences",
          "Create a portable JSON file. AI credentials and document data are not included.",
          <button
            className="sub-button"
            onClick={() => {
              download(
                "svg-studio-preferences.json",
                new Blob([exportPreferences(prefs)], {
                  type: "application/json",
                }),
              );
              setStatus("Preferences exported.");
            }}
          >
            <Download size={15} /> Export
          </button>,
        )}
        {row(
          "Import preferences",
          "Validate and restore a previously exported settings file.",
          <button className="sub-button" onClick={() => file.current?.click()}>
            <Upload size={15} /> Import
          </button>,
        )}
        {row(
          "Reset all preferences",
          "Reset UI, editing and defaults without deleting artwork or local project history.",
          <button
            className="sub-button"
            onClick={async () => {
              if (
                await studioConfirm(
                  "Reset all workspace preferences? Your project and local history will not be deleted.",
                )
              ) {
                change({ ...defaultPreferences });
                setStatus("Defaults restored.");
              }
            }}
          >
            <RotateCcw size={15} /> Reset defaults
          </button>,
        )}
        <p className="settings-note">
          Settings and recovery are stored locally on this device. AI keys
          remain session-only and are excluded from preference files.
        </p>
      </>
    ),
  };
  return (
    <div className="settings-page" aria-label="Workspace settings">
      <aside className="settings-sidebar">
        <button
          title="Back to previous workspace"
          className="settings-back"
          onClick={close}
        >
          <ArrowLeft size={18} /> Back
        </button>
        <h2>
          <Settings2 size={19} /> Settings
        </h2>
        <label className="home-search">
          <Search size={16} />
          <input
            aria-label="Search settings"
            placeholder="Search settings"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <nav aria-label="Settings categories">
          {groups.map((g) => (
            <button
              key={g.id}
              aria-current={!search && group === g.id ? "page" : undefined}
              onClick={() => {
                setGroup(g.id);
                setQuery("");
              }}
            >
              <g.icon size={17} />
              {g.name}
            </button>
          ))}
        </nav>
        <div className="spacer" />
        <small>Changes apply immediately.</small>
      </aside>
      <section className="settings-main">
        <header className="settings-page-header">
          <div>
            <h1>Workspace settings</h1>
            <p>Personalize the editor, controls and new-project defaults.</p>
          </div>
          <button
            className="primary-button"
            title="Close Workspace settings"
            aria-label="Close Workspace settings"
            onClick={close}
          >
            <Check size={16} /> Done
          </button>
        </header>
        {displayed.map((id) => (
          <section className="settings-section" key={id}>
            <h2>{groups.find((g) => g.id === id)?.name}</h2>
            {sections[id]}
          </section>
        ))}
        {!displayed.length && <p>No settings match your search.</p>}
        <small role="status">{status}</small>
        <input
          ref={file}
          hidden
          type="file"
          accept=".json,application/json"
          aria-label="Import preferences file"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            try {
              if (f.size > 30000) throw Error("Settings file exceeds 30 KB");
              const next = importPreferences(await f.text());
              if (
                await studioConfirm(
                  "Replace workspace preferences with this file?",
                )
              ) {
                change(next);
                setStatus("Preferences imported.");
              }
            } catch (err) {
              setStatus(String(err));
            }
          }}
        />
      </section>
    </div>
  );
}
