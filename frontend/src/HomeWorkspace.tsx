import { useEffect, useMemo, useState } from "react";
import {
  House,
  Clock3,
  LayoutTemplate,
  Settings2,
  FolderOpen,
  FilePlus2,
  ArrowUpRight,
  ArrowRight,
  FileText,
  Search,
  Trash2,
  Monitor,
  Smartphone,
  Square,
  Film,
  File,
  Frame,
  Grid2X2,
  List,
  RefreshCw,
  PenTool,
  Layers3,
  Sparkles,
} from "lucide-react";
import {
  recentProjects,
  removeProject,
  documentFromPreferences,
  type Preferences,
} from "./workspace";
import { activeBoard, parseDocument, type Document } from "./model";
import { StudioSelect } from "./StudioControls";
import { studioConfirm } from "./studioDialogs";

const templates = [
  {
    name: "Desktop interface",
    group: "Interface",
    w: 1440,
    h: 900,
    icon: Monitor,
  },
  {
    name: "Mobile interface",
    group: "Interface",
    w: 390,
    h: 844,
    icon: Smartphone,
  },
  { name: "Tablet", group: "Interface", w: 1024, h: 1366, icon: Monitor },
  { name: "Social square", group: "Social", w: 1080, h: 1080, icon: Square },
  { name: "Story / Reel", group: "Social", w: 1080, h: 1920, icon: Smartphone },
  { name: "HD motion", group: "Motion", w: 1920, h: 1080, icon: Film },
  { name: "4K UHD", group: "Motion", w: 3840, h: 2160, icon: Film },
  { name: "A4 portrait", group: "Print", w: 794, h: 1123, icon: File },
  { name: "A4 landscape", group: "Print", w: 1123, h: 794, icon: File },
  { name: "Icon sheet", group: "Illustration", w: 512, h: 512, icon: Grid2X2 },
  {
    name: "Vector illustration",
    group: "Illustration",
    w: 1600,
    h: 1200,
    icon: PenTool,
  },
  { name: "Presentation", group: "Motion", w: 1920, h: 1080, icon: Frame },
] as const;
type Scope = "home" | "recent" | "templates";
type Props = {
  doc: Document;
  ready: boolean;
  saved: boolean;
  prefs: Preferences;
  resume: () => void;
  create: (d: Document) => void;
  open: (d: Document) => void;
  importFile: () => void;
  settings: () => void;
  example: () => void;
};
export function HomeWorkspace({
  doc,
  ready,
  saved,
  prefs,
  resume,
  create,
  open,
  importFile,
  settings,
  example,
}: Props) {
  const [scope, setScope] = useState<Scope>("home"),
    [query, setQuery] = useState(""),
    [category, setCategory] = useState("All"),
    [layout, setLayout] = useState<"grid" | "list">("grid"),
    [sort, setSort] = useState("recent"),
    [name, setName] = useState("Untitled design"),
    [width, setWidth] = useState(prefs.defaultWidth),
    [height, setHeight] = useState(prefs.defaultHeight),
    [records, setRecords] = useState<
      Awaited<ReturnType<typeof recentProjects>>
    >([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const board = activeBoard(doc),
    objects = doc.boards.reduce((n, b) => n + b.objects.length, 0);
  async function refresh() {
    setLoading(true);
    setError("");
    try {
      setRecords(await recentProjects());
    } catch (e) {
      setError(
        "Local project history is unavailable. You can still open files.",
      );
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  const shown = useMemo(
    () =>
      records
        .filter((p) =>
          p.name.toLowerCase().includes(query.toLowerCase().trim()),
        )
        .sort((a, b) =>
          sort === "name"
            ? a.name.localeCompare(b.name)
            : sort === "oldest"
              ? a.time - b.time
              : b.time - a.time,
        ),
    [records, query, sort],
  );
  const selectedTemplates = templates
    .filter((t) => category === "All" || t.group === category)
    .filter(
      (t) =>
        scope !== "templates" ||
        t.name.toLowerCase().includes(query.toLowerCase().trim()),
    );
  const nav = (next: Scope) => {
    setScope(next);
    setQuery("");
  };
  function useTemplate(t: (typeof templates)[number]) {
    setWidth(t.w);
    setHeight(t.h);
    setName(t.name);
  }
  async function forget(id: string) {
    if (
      !(await studioConfirm(
        "Remove this local history snapshot? Downloaded project files are not deleted.",
      ))
    )
      return;
    try {
      await removeProject(id);
      await refresh();
    } catch (e) {
      setError("Could not remove the snapshot: " + String(e));
    }
  }
  const valid =
    Number.isFinite(width) &&
    Number.isFinite(height) &&
    width >= 1 &&
    height >= 1 &&
    width <= 16384 &&
    height <= 16384;
  return (
    <div className="home-workspace" aria-label="Home workspace">
      <aside className="home-sidebar">
        <div className="home-brand">
          <img src="./logo.webp" alt="" />
          <div>
            <strong>SVG Studio</strong>
            <small>Creative workspace</small>
          </div>
        </div>
        <button
          className="primary-button home-new"
          onClick={() => {
            nav("home");
            setName("Untitled design");
            setWidth(prefs.defaultWidth);
            setHeight(prefs.defaultHeight);
            requestAnimationFrame(() =>
              document.getElementById("home-document-name")?.focus(),
            );
          }}
        >
          <FilePlus2 size={17} /> New project
        </button>
        <nav aria-label="Home navigation">
          <button
            aria-current={scope === "home" ? "page" : undefined}
            onClick={() => nav("home")}
          >
            <House size={17} /> Home
          </button>
          <button
            aria-current={scope === "recent" ? "page" : undefined}
            onClick={() => nav("recent")}
          >
            <Clock3 size={17} /> Recent projects
          </button>
          <button
            aria-current={scope === "templates" ? "page" : undefined}
            onClick={() => nav("templates")}
          >
            <LayoutTemplate size={17} /> Templates
          </button>
          <button onClick={importFile}>
            <FolderOpen size={17} /> Open file
          </button>
        </nav>
        <div className="spacer" />
        <button className="home-nav-bottom" onClick={settings}>
          <Settings2 size={17} /> Workspace settings
        </button>
        <div className="home-local">
          <span className="status-dot" /> Local workspace{" "}
          <small>0.1.0 · Development</small>
        </div>
      </aside>
      <section className="home-content">
        <header className="home-page-header">
          <div>
            <h1>
              {scope === "home"
                ? "Home"
                : scope === "recent"
                  ? "Recent projects"
                  : "Templates"}
            </h1>
            <p>
              {scope === "home"
                ? "Start a new project or continue your current work."
                : scope === "recent"
                  ? "Manage the history stored on this device."
                  : "Choose an artboard preset for your next project."}
            </p>
          </div>
          <button className="sub-button" onClick={resume} disabled={!ready}>
            Continue editing <ArrowRight size={16} />
          </button>
        </header>
        {scope === "home" && (
          <section className="home-resume">
            <div className="resume-visual">
              <Layers3 size={32} />
              <span>
                {board.width} × {board.height}
              </span>
            </div>
            <div className="resume-info">
              <small>
                <span className="status-dot" />{" "}
                {ready
                  ? saved
                    ? "Recovery saved"
                    : "Current working document"
                  : "Restoring recovery…"}
              </small>
              <h2>{doc.name}</h2>
              <p>
                {doc.boards.length} artboard{doc.boards.length === 1 ? "" : "s"}{" "}
                · {objects} object{objects === 1 ? "" : "s"} · {doc.fps} fps
              </p>
            </div>
            <button
              className="primary-button"
              disabled={!ready}
              onClick={resume}
            >
              Open Studio <ArrowUpRight size={16} />
            </button>
          </section>
        )}
        {scope !== "recent" && (
          <section className="home-create">
            <div className="home-section-heading">
              <div>
                <h2>New document</h2>
                <p>Select a preset or enter a custom size.</p>
              </div>
              <StudioSelect
                aria-label="Template category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {[
                  "All",
                  "Interface",
                  "Social",
                  "Motion",
                  "Print",
                  "Illustration",
                ].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </StudioSelect>
            </div>
            {scope === "templates" && (
              <label className="home-search">
                <Search size={15} />
                <input
                  aria-label="Search templates"
                  placeholder="Search templates"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
            )}
            <div className="home-create-grid">
              <div className="home-templates">
                {selectedTemplates
                  .slice(0, scope === "home" && category === "All" ? 6 : 12)
                  .map((t) => (
                    <button
                      key={t.name}
                      className={
                        width === t.w && height === t.h && name === t.name
                          ? "selected"
                          : ""
                      }
                      onClick={() => useTemplate(t)}
                    >
                      <div className="template-icon">
                        <t.icon size={23} strokeWidth={1.6} />
                      </div>
                      <strong>{t.name}</strong>
                      <small>
                        {t.w} × {t.h}
                      </small>
                    </button>
                  ))}
                {!selectedTemplates.length && (
                  <p>No templates match your search.</p>
                )}
                {scope === "home" && category === "All" && (
                  <button
                    className="all-templates"
                    onClick={() => nav("templates")}
                  >
                    <LayoutTemplate size={22} />
                    <strong>All templates</strong>
                    <small>{templates.length} presets</small>
                  </button>
                )}
              </div>
              <form
                className="home-document-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (valid && ready)
                    create(documentFromPreferences(prefs, name, width, height));
                }}
              >
                <h3>Document properties</h3>
                <label>
                  Project name
                  <input
                    id="home-document-name"
                    aria-label="New document name"
                    value={name}
                    maxLength={200}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
                <div className="home-size-inputs">
                  <label>
                    Width
                    <input
                      type="number"
                      aria-label="New width"
                      min={1}
                      max={16384}
                      step={1}
                      value={Number.isNaN(width) ? "" : width}
                      onChange={(e) => setWidth(e.target.valueAsNumber)}
                    />
                  </label>
                  <label>
                    Height
                    <input
                      type="number"
                      aria-label="New height"
                      min={1}
                      max={16384}
                      step={1}
                      value={Number.isNaN(height) ? "" : height}
                      onChange={(e) => setHeight(e.target.valueAsNumber)}
                    />
                  </label>
                </div>
                <small>
                  {prefs.defaultFps} fps · {prefs.defaultDuration}s · px
                </small>
                <button
                  type="submit"
                  className="primary-button"
                  disabled={!valid || !ready}
                >
                  <FilePlus2 size={16} /> Create document
                </button>
                <button
                  type="button"
                  className="sub-button"
                  onClick={example}
                  disabled={!ready}
                >
                  <Sparkles size={15} /> Open editable example
                </button>
              </form>
            </div>
          </section>
        )}
        {scope !== "templates" && (
          <section className="home-recent">
            <div className="home-section-heading">
              <div>
                <h2>Recent projects</h2>
                <p>Local history · {records.length} snapshots</p>
              </div>
              <div className="home-recent-tools">
                <label className="home-search">
                  <Search size={15} />
                  <input
                    aria-label="Search recent projects"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search projects"
                  />
                </label>
                <StudioSelect
                  aria-label="Sort recent projects"
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                >
                  <option value="recent">Most recent</option>
                  <option value="oldest">Oldest</option>
                  <option value="name">Name</option>
                </StudioSelect>
                <button
                  title="Grid view"
                  aria-pressed={layout === "grid"}
                  onClick={() => setLayout("grid")}
                >
                  <Grid2X2 size={16} />
                </button>
                <button
                  title="List view"
                  aria-pressed={layout === "list"}
                  onClick={() => setLayout("list")}
                >
                  <List size={17} />
                </button>
                <button title="Refresh projects" onClick={() => void refresh()}>
                  <RefreshCw size={16} />
                </button>
              </div>
            </div>
            {loading ? <p role="status">Loading local projects…</p> : null}
            {error && <p role="alert">{error}</p>}
            {!loading && !shown.length && (
              <div className="home-empty">
                <FileText size={25} />
                <p>
                  {records.length
                    ? "No projects match your search."
                    : "Your opened and saved projects will appear here."}
                </p>
                <button className="sub-button" onClick={importFile}>
                  <FolderOpen size={15} /> Open file
                </button>
              </div>
            )}
            <div className={"home-projects " + layout}>
              {shown.slice(0, scope === "home" ? 6 : 12).map((p) => {
                const b = p.doc.boards?.[0];
                return (
                  <article key={p.id} className="home-project-card">
                    <button
                      className="home-project-open"
                      disabled={!ready}
                      onClick={() => {
                        try {
                          open(parseDocument(JSON.stringify(p.doc)));
                        } catch (e) {
                          setError(String(e));
                        }
                      }}
                    >
                      <div className="project-thumb">
                        <Frame size={24} />
                        <span>
                          {b?.width ?? "?"} × {b?.height ?? "?"}
                        </span>
                      </div>
                      <div className="project-card-info">
                        <b>{p.name}</b>
                        <small>
                          {new Date(p.time).toLocaleDateString()} ·{" "}
                          {p.doc.boards?.length ?? 0} artboards
                        </small>
                      </div>
                    </button>
                    <button
                      className="forget-project"
                      title={"Forget " + p.name}
                      onClick={() => void forget(p.id)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </article>
                );
              })}
            </div>
            {scope === "home" && records.length > 6 && (
              <button className="sub-button" onClick={() => nav("recent")}>
                View all projects <ArrowRight size={15} />
              </button>
            )}
          </section>
        )}
      </section>
    </div>
  );
}
