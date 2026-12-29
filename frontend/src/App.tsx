import { useState, useEffect, useRef, useCallback } from "react";
import {
  MousePointer2,
  MousePointer,
  Hand,
  Square,
  Circle,
  Slash,
  Hexagon,
  Star,
  PenTool,
  Pencil,
  Brush,
  Pipette,
  PaintBucket,
  Type,
  FilePlus,
  FolderOpen,
  Save,
  Download,
  Undo2,
  Redo2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Plus,
  Copy,
  Trash2,
  Layers,
  PanelLeftClose,
  PanelLeftOpen,
  Grid3X3,
  Magnet,
  Sun,
  Moon,
  Minus,
  Maximize,
  Search,
  Settings2,
  Image,
  MoveUp,
  MoveDown,
  Frame,
  PanelRightClose,
  PanelRightOpen,
  Check,
} from "lucide-react";
import {
  activeBoard,
  Document,
  Shape,
  newDocument,
  replaceObjects,
  parseDocument,
  uid,
  resize,
  setKey,
  updateKey,
  Track,
  clamp,
} from "./model";
import { validateProject } from "./platform";
import { history, commit, undo, redo } from "./history";
import { Canvas, Tool, toolNames } from "./Canvas";
import {
  booleanShapes,
  arrange,
  groupSelection,
  ungroupSelection,
  type BooleanMode,
  type AlignMode,
} from "./geometry";
import {
  toEditablePath,
  reversePath,
  simplifyPath,
  smoothNodes,
  joinPaths,
} from "./pathEditing";
import { LayerTree } from "./LayerTree";
import { BrushStudio } from "./BrushStudio";
import { ColorStudio } from "./ColorStudio";
import { importSketch, type CompatibilityReport } from "./sketch";
import { SketchReport } from "./SketchReport";
import { imageObject } from "./images";
import { animatedSvg, exportPngSequence } from "./animationExport";
import { AIStudio, type AISession } from "./AIStudio";
import { McpStudio } from "./McpStudio";
import { PluginStudio } from "./PluginStudio";
import { replaceColor, channels, fromChannels } from "./color";
import { brushPresets, regenerateBrush } from "./brush";
import type { BrushConfig } from "./brushTypes";
import { Inspector } from "./Inspector";
import { Timeline } from "./Timeline";
import { exampleDocument } from "./example";
import { download, svgMarkup, exportPng, importSvg } from "./format";
const tools = [
  { id: "select", icon: MousePointer2, key: "V" },
  { id: "node", icon: MousePointer, key: "A" },
  { id: "hand", icon: Hand, key: "H" },
  { id: "rect", icon: Square, key: "R" },
  { id: "ellipse", icon: Circle, key: "O" },
  { id: "line", icon: Slash, key: "L" },
  { id: "polygon", icon: Hexagon, key: "G" },
  { id: "star", icon: Star, key: "S" },
  { id: "pen", icon: PenTool, key: "P" },
  { id: "pencil", icon: Pencil, key: "B" },
  { id: "brush", icon: Brush, key: "J" },
  { id: "eyedropper", icon: Pipette, key: "I" },
  { id: "bucket", icon: PaintBucket, key: "F" },
  { id: "text", icon: Type, key: "T" },
] as const;
const STORAGE = "svg-studio.recovery.v1";
function initial(): Document {
  try {
    const raw = localStorage.getItem(STORAGE);
    if (raw) return parseDocument(raw);
  } catch {}
  return newDocument();
}
function IconButton({
  title,
  children,
  onClick,
  disabled = false,
  active = false,
}: {
  title: string;
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      className={"icon-button " + (active ? "active" : "")}
      aria-label={title}
      title={title}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  );
}
export default function App() {
  const [h, setHistory] = useState(() => history(initial())),
    doc = h.present,
    b = activeBoard(doc),
    [selected, select] = useState<string[]>([]),
    [tool, setTool] = useState<Tool>("select"),
    [zoom, setZoom] = useState(1),
    [fitSignal, setFitSignal] = useState(0),
    [grid, setGrid] = useState(false),
    [snap, setSnap] = useState(false),
    [query, setQuery] = useState(""),
    [left, setLeft] = useState(true),
    [right, setRight] = useState(true),
    [timeline, setTimeline] = useState(true),
    [time, setTime] = useState(0),
    [playing, setPlaying] = useState(false),
    [loop, setLoop] = useState(true),
    [preview, setPreview] = useState(false),
    [light, setLight] = useState(false),
    [menu, setMenu] = useState(""),
    [notice, setNotice] = useState(""),
    [saved, setSaved] = useState(true),
    [studio, setStudio] = useState<"inspector" | "brush" | "color">(
      "inspector",
    ),
    [brush, setBrush] = useState<BrushConfig>(brushPresets[0]),
    [brushColor, setBrushColor] = useState("#8470ef"),
    [sketchReport, setSketchReport] = useState<CompatibilityReport | null>(
      null,
    ),
    [exporting, setExporting] = useState(false),
    [aiOpen, setAiOpen] = useState(false),
    [mcpOpen, setMcpOpen] = useState(false),
    [pluginsOpen, setPluginsOpen] = useState(false),
    [aiSession, setAiSession] = useState<AISession>({
      providers: [],
      current: "",
      messages: [],
    });
  const file = useRef<HTMLInputElement>(null),
    noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined),
    primary = b.objects.find((s) => s.id === selected[0]);
  function activateTool(t: Tool) {
    setTool(t);
    setPreview(false);
    if (t === "brush") {
      setStudio("brush");
      setRight(true);
    } else if (t === "eyedropper" || t === "bucket") {
      setStudio("color");
      setRight(true);
    } else setStudio("inspector");
  }
  function flash(message: string) {
    setNotice(message);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(""), 6000);
  }
  const apply = (d: Document) => {
    setHistory((old) => commit(old, d));
    setSaved(false);
  };
  const objects = (next: Shape[]) => apply(replaceObjects(doc, next));
  const patch = (s: Shape) =>
    objects(b.objects.map((o) => (o.id === s.id ? s : o)));
  const patchBoard = (p: Partial<typeof b>) =>
    apply({
      ...doc,
      boards: doc.boards.map((board) =>
        board.id === b.id ? { ...board, ...p } : board,
      ),
    });
  function openDocument(d: Document) {
    setHistory(history(d));
    select([]);
    setTime(0);
    setPlaying(false);
    setPreview(false);
    setFitSignal((i) => i + 1);
    setSaved(true);
  }
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE, JSON.stringify(doc));
        setSaved(true);
      } catch {
        setSaved(false);
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [doc]);
  useEffect(() => {
    document.documentElement.dataset.theme = light ? "light" : "dark";
  }, [light]);
  async function save() {
    try {
      const data = JSON.stringify(doc, null, 2);
      await validateProject(data);
      download(
        doc.name + ".svgstudio",
        new Blob([data], { type: "application/json" }),
      );
      flash("Project saved to downloads");
    } catch (e) {
      flash(String(e));
    }
  }
  async function importFile(f: File) {
    try {
      if (f.name.toLowerCase().endsWith(".sketch")) {
        if (f.size > 32_000_000) throw Error("Sketch exceeds 32 MB");
        const out = importSketch(new Uint8Array(await f.arrayBuffer()), f.name);
        openDocument(out.document);
        setSketchReport(out.report);
        return;
      }
      if (/\.(png|jpe?g|webp|gif)$/i.test(f.name)) {
        const s = await imageObject(f, b.width, b.height);
        objects([...b.objects, s]);
        select([s.id]);
        flash("Embedded image added");
        return;
      }
      if (f.size > 20_000_000) throw Error("File exceeds size limit");
      const raw = await f.text();
      if (f.name.toLowerCase().endsWith(".svg")) {
        const out = importSvg(raw);
        out.document.name = f.name.replace(/\.svg$/i, "");
        openDocument(out.document);
        flash(
          out.warnings.length
            ? "Imported with notes: " + out.warnings.join("; ")
            : "SVG imported as editable objects",
        );
      } else {
        openDocument(await validateProject(raw));
        flash("Project opened");
      }
    } catch (e) {
      flash("Could not open file: " + String(e));
    }
  }
  function svg() {
    download(
      doc.name + ".svg",
      new Blob([svgMarkup(doc)], { type: "image/svg+xml" }),
    );
    flash("SVG exported");
  }
  async function png() {
    try {
      await exportPng(doc);
      flash("PNG exported");
    } catch (e) {
      flash(String(e));
    }
  }
  function exportAnimated() {
    const out = animatedSvg(doc);
    if (
      out.warnings.length &&
      !confirm(out.warnings.join("\n") + "\nContinue?")
    )
      return;
    download(
      doc.name + "-animated.svg",
      new Blob([out.markup], { type: "image/svg+xml" }),
    );
    flash("Animated SVG exported");
  }
  async function frames() {
    if (exporting) return;
    setExporting(true);
    try {
      await exportPngSequence(doc, (n, total) =>
        flash("Rendering " + n + "/" + total),
      );
      flash("PNG sequence exported");
    } catch (e) {
      flash(String(e));
    } finally {
      setExporting(false);
    }
  }
  const remove = () => {
    objects(b.objects.filter((s) => !selected.includes(s.id) || s.locked));
    select([]);
  };
  function duplicate() {
    const copies = b.objects
      .filter((s) => selected.includes(s.id) && !s.locked)
      .map((s) => ({
        ...s,
        id: uid(),
        name: s.name + " copy",
        x: s.x + 18,
        y: s.y + 18,
      }));
    if (copies.length) {
      objects([...b.objects, ...copies]);
      select(copies.map((s) => s.id));
    }
  }
  function pathEdit(fn: (s: Shape) => Shape) {
    try {
      const next = b.objects.map((s) =>
        selected.includes(s.id) && !s.locked ? fn(s) : s,
      );
      objects(next);
      setTool("node");
      setStudio("inspector");
    } catch (e) {
      flash(String(e));
    }
  }
  function joinSelected() {
    try {
      const a = b.objects.filter((s) => selected.includes(s.id) && !s.locked);
      if (a.length !== 2) throw Error("Select two open paths");
      const s = joinPaths(a[0], a[1]);
      objects(
        b.objects.flatMap((o) =>
          o.id === a[1].id ? [s] : o.id === a[0].id ? [] : [o],
        ),
      );
      select([s.id]);
      setTool("node");
    } catch (e) {
      flash(String(e));
    }
  }
  function boolean(mode: BooleanMode) {
    try {
      const chosen = b.objects.filter(
        (s) => selected.includes(s.id) && !s.locked && !s.hidden,
      );
      const next = booleanShapes(chosen, mode);
      if (!next) {
        flash("The Boolean result is empty; original objects preserved.");
        return;
      }
      const ids = new Set(chosen.map((s) => s.id));
      const last = b.objects.findLastIndex((s) => ids.has(s.id));
      objects(
        b.objects.flatMap((s, i) =>
          i === last ? [next] : ids.has(s.id) ? [] : [s],
        ),
      );
      select([next.id]);
      flash("Boolean " + mode + " applied");
    } catch (e) {
      flash(String(e));
    }
  }
  function align(mode: AlignMode) {
    objects(arrange(b.objects, selected, mode));
  }
  function group() {
    try {
      objects(groupSelection(b.objects, selected));
      flash("Grouped selection");
    } catch (e) {
      flash(String(e));
    }
  }
  function ungroup() {
    objects(ungroupSelection(b.objects, selected));
  }
  function reorder(direction: number) {
    if (!primary || primary.locked) return;
    const next = [...b.objects],
      i = next.findIndex((s) => s.id === primary.id),
      j = i + direction;
    if (j >= 0 && j < next.length) {
      [next[i], next[j]] = [next[j], next[i]];
      objects(next);
    }
  }
  function addBoard() {
    const id = uid();
    apply({
      ...doc,
      activeBoard: id,
      boards: [
        ...doc.boards,
        {
          id,
          name: "Artboard " + (doc.boards.length + 1),
          width: 960,
          height: 640,
          objects: [],
        },
      ],
    });
    select([]);
    setFitSignal((v) => v + 1);
  }
  function newFile() {
    if (
      confirm(
        "Create a new document? Save the current project first if you need it.",
      )
    )
      openDocument(newDocument());
  }
  function addKey(p: Track["property"]) {
    if (primary && !primary.locked) {
      apply(setKey(doc, primary, p, Math.round(time * doc.fps) / doc.fps));
      flash("Added " + p + " keyframe");
      setTimeline(true);
    }
  }
  function changeDuration(duration: number) {
    setTime((t) => Math.min(t, duration));
    apply({
      ...doc,
      duration,
      markers: doc.markers?.filter((m) => m.time <= duration),
      tracks: doc.tracks.map((t) => ({
        ...t,
        keys: t.keys.filter((k) => k.time <= duration),
      })),
    });
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      )
        return;
      const mod = e.ctrlKey || e.metaKey,
        k = e.key.toLowerCase();
      if (mod) {
        if (k === "z") {
          e.preventDefault();
          setHistory((old) => (e.shiftKey ? redo(old) : undo(old)));
        } else if (k === "y") {
          e.preventDefault();
          setHistory(redo);
        } else if (k === "s") {
          e.preventDefault();
          save();
        } else if (k === "d") {
          e.preventDefault();
          duplicate();
        } else if (k === "o") {
          e.preventDefault();
          file.current?.click();
        } else if (k === "g") {
          e.preventDefault();
          e.shiftKey ? ungroup() : group();
        } else if (k === "a") {
          e.preventDefault();
          select(
            b.objects.filter((s) => !s.locked && !s.hidden).map((s) => s.id),
          );
        }
        return;
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        remove();
      } else if (e.key === "Escape") {
        select([]);
        setMenu("");
      } else if (e.key === " ") {
        e.preventDefault();
        setTool("hand");
      } else if (e.key.startsWith("Arrow")) {
        const delta = e.shiftKey ? 10 : 1;
        objects(
          b.objects.map((s) =>
            selected.includes(s.id) && !s.locked
              ? {
                  ...s,
                  x:
                    s.x +
                    (e.key === "ArrowRight"
                      ? delta
                      : e.key === "ArrowLeft"
                        ? -delta
                        : 0),
                  y:
                    s.y +
                    (e.key === "ArrowDown"
                      ? delta
                      : e.key === "ArrowUp"
                        ? -delta
                        : 0),
                }
              : s,
          ),
        );
        e.preventDefault();
      } else {
        const match = tools.find((t) => t.key.toLowerCase() === k);
        if (match) activateTool(match.id);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [doc, selected]);
  const menus: Record<string, Array<[string, () => void]>> = {
    File: [
      ["New document", newFile],
      ["Open / import…", () => file.current?.click()],
      ["Save project", save],
      ["Export SVG", svg],
      ["Export PNG", png],
      ["Export animated SVG", exportAnimated],
      ["Export PNG frame sequence", () => void frames()],
      [
        "Open editable example",
        () => {
          if (
            confirm(
              "Replace the current document with the editable Orbit example?",
            )
          )
            openDocument(exampleDocument());
        },
      ],
    ],
    Edit: [
      ["Undo", () => setHistory(undo)],
      ["Redo", () => setHistory(redo)],
      ["Duplicate selection", duplicate],
      ["Delete selection", remove],
    ],
    Object: [
      ["Bring forward", () => reorder(1)],
      ["Send backward", () => reorder(-1)],
      ["Duplicate", duplicate],
      ["Group selection · Ctrl+G", group],
      ["Ungroup · Ctrl+Shift+G", ungroup],
      ["Union", () => boolean("union")],
      ["Subtract (back minus front)", () => boolean("subtract")],
      ["Intersect", () => boolean("intersect")],
      ["Exclude / XOR", () => boolean("exclude")],
      ["Convert to editable path", () => pathEdit(toEditablePath)],
      ["Reverse path", () => pathEdit(reversePath)],
      ["Smooth path", () => pathEdit((s) => smoothNodes(toEditablePath(s)))],
      [
        "Simplify polyline",
        () => pathEdit((s) => simplifyPath(toEditablePath(s))),
      ],
      ["Join two open paths", joinSelected],
    ],
    Draw: [
      ["Rounded rectangle", () => activateTool("rounded")],
      ["Circle", () => activateTool("circle")],
      ["Triangle", () => activateTool("triangle")],
      ["Spiral", () => activateTool("spiral")],
      ["Arc", () => activateTool("arc")],
      ["Ring / donut", () => activateTool("ring")],
      ["Measure", () => activateTool("measure")],
    ],
    Arrange: [
      ["Align left", () => align("left")],
      ["Align center", () => align("center")],
      ["Align right", () => align("right")],
      ["Align top", () => align("top")],
      ["Align middle", () => align("middle")],
      ["Align bottom", () => align("bottom")],
      ["Distribute horizontally", () => align("distribute-x")],
      ["Distribute vertically", () => align("distribute-y")],
    ],
    Studio: [
      ["Brush Studio", () => activateTool("brush")],
      [
        "Color Studio",
        () => {
          setStudio("color");
          setRight(true);
        },
      ],
      ["Object Inspector", () => setStudio("inspector")],
    ],
    View: [
      ["Fit artboard", () => setFitSignal((i) => i + 1)],
      ["Toggle grid", () => setGrid(!grid)],
      ["Toggle snapping", () => setSnap(!snap)],
      ["Toggle theme", () => setLight(!light)],
      ["Hide / show timeline", () => setTimeline(!timeline)],
    ],
    Animation: [
      ["Preview animation", () => setPreview(!preview)],
      ["Play / pause", () => setPlaying(!playing)],
      ["Go to start", () => setTime(0)],
    ],
    AI: [["AI Studio", () => setAiOpen(true)]],
    MCP: [["MCP connections", () => setMcpOpen(true)]],
    Plugins: [["Plugin Studio", () => setPluginsOpen(true)]],
    Help: [
      [
        "Show keyboard shortcuts",
        () =>
          flash(
            "V Selection · A Nodes · R Rectangle · O Ellipse · P Pen · B Pencil · J Brush · I Eyedropper · F Fill · H Pan · Ctrl+G Group · Ctrl+S Save · Ctrl+Z Undo · Delete Remove",
          ),
      ],
      [
        "About SVG Studio",
        () =>
          flash(
            "SVG Studio 0.1.0 — vector design, illustration, animation and creative automation. Developed by KBRDevUz and contributors. GPL-3.0-only. Development preview; see README for limitations.",
          ),
      ],
    ],
  };
  return (
    <main className="studio">
      <header className="topbar">
        <div className="brand">
          <img src="./icon.svg" alt="" />
          <strong>SVG Studio</strong>
        </div>
        <nav className="main-menu">
          {Object.entries(menus).map(([label, entries]) => (
            <div className="menu" key={label}>
              <button
                className={"menu-trigger " + (menu === label ? "active" : "")}
                onClick={() => setMenu(menu === label ? "" : label)}
              >
                {label}
              </button>
              {menu === label && (
                <div className="dropdown">
                  {entries.map(([label, fn]) => (
                    <button
                      key={label}
                      onClick={() => {
                        setMenu("");
                        fn();
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </nav>
        <div className="spacer" />
        <div className="saved-label">
          {saved ? <Check size={13} /> : <span className="saving-dot" />}
          {saved ? "Saved locally" : "Saving locally…"}
        </div>
        <IconButton title="Toggle theme" onClick={() => setLight(!light)}>
          {light ? <Moon size={17} /> : <Sun size={17} />}
        </IconButton>
        <button
          className="primary-button"
          onClick={() => {
            setMenu(menu === "Export" ? "" : "Export");
          }}
        >
          <Download size={15} /> Export <ChevronDown size={13} />
        </button>
        {menu === "Export" && (
          <div className="dropdown export-menu">
            <button
              onClick={() => {
                setMenu("");
                svg();
              }}
            >
              Export SVG
            </button>
            <button
              onClick={() => {
                setMenu("");
                png();
              }}
            >
              Export PNG
            </button>
            <button
              onClick={() => {
                setMenu("");
                save();
              }}
            >
              Save native project
            </button>
          </div>
        )}
      </header>
      <div className="contextbar">
        <div className="document-tab">
          <FilePlus size={16} />
          <input
            aria-label="Document name"
            value={doc.name}
            onChange={(e) => apply({ ...doc, name: e.target.value })}
          />
        </div>
        <div className="toolbar-group">
          <IconButton title="New document" onClick={newFile}>
            <FilePlus size={16} />
          </IconButton>
          <IconButton
            title="Open project or SVG"
            onClick={() => file.current?.click()}
          >
            <FolderOpen size={17} />
          </IconButton>
          <IconButton title="Save project" onClick={save}>
            <Save size={16} />
          </IconButton>
        </div>
        <div className="toolbar-group">
          <IconButton
            title="Undo"
            onClick={() => setHistory(undo)}
            disabled={!h.past.length}
          >
            <Undo2 size={17} />
          </IconButton>
          <IconButton
            title="Redo"
            onClick={() => setHistory(redo)}
            disabled={!h.future.length}
          >
            <Redo2 size={17} />
          </IconButton>
        </div>
        <div className="spacer" />
        <span className="active-tool-label">{toolNames[tool]}</span>
        <div className="toolbar-group">
          <IconButton title="Grid" active={grid} onClick={() => setGrid(!grid)}>
            <Grid3X3 size={16} />
          </IconButton>
          <IconButton
            title="Snap to grid"
            active={snap}
            onClick={() => setSnap(!snap)}
          >
            <Magnet size={16} />
          </IconButton>
          <IconButton
            title="Preview animation"
            active={preview}
            onClick={() => {
              setPlaying(false);
              setPreview(!preview);
            }}
          >
            <Eye size={16} />
          </IconButton>
        </div>
        <div className="toolbar-group zoom-group">
          <IconButton
            title="Zoom out"
            onClick={() => setZoom((z) => clamp(z / 1.15, 0.05, 8))}
          >
            <Minus size={15} />
          </IconButton>
          <button
            className="zoom-value"
            title="Fit artboard"
            onClick={() => setFitSignal((i) => i + 1)}
          >
            {Math.round(zoom * 100)}%
          </button>
          <IconButton
            title="Zoom in"
            onClick={() => setZoom((z) => clamp(z * 1.15, 0.05, 8))}
          >
            <Plus size={15} />
          </IconButton>
          <IconButton
            title="Fit artboard"
            onClick={() => setFitSignal((i) => i + 1)}
          >
            <Maximize size={15} />
          </IconButton>
        </div>
      </div>
      <div className="editor">
        <div className="toolrail">
          {tools.map(({ id, icon: Icon, key }, i) => (
            <div key={id} className={[3, 8].includes(i) ? "tool-gap" : ""}>
              <IconButton
                title={toolNames[id] + " (" + key + ")"}
                active={tool === id}
                onClick={() => {
                  setPreview(false);
                  activateTool(id);
                }}
              >
                <Icon size={19} strokeWidth={1.7} />
              </IconButton>
            </div>
          ))}
          <div className="spacer" />
          <IconButton
            title="Show or hide layers"
            onClick={() => setLeft(!left)}
          >
            {left ? <PanelLeftClose size={17} /> : <PanelLeftOpen size={17} />}
          </IconButton>
          <IconButton
            title="Show or hide inspector"
            onClick={() => setRight(!right)}
          >
            {right ? (
              <PanelRightClose size={17} />
            ) : (
              <PanelRightOpen size={17} />
            )}
          </IconButton>
        </div>
        {left && (
          <aside className="layers-panel">
            <div className="panel-heading">
              <span>
                <Layers size={15} /> Layers
              </span>
              <button title="Add artboard" onClick={addBoard}>
                <Plus size={16} />
              </button>
            </div>
            <div className="board-select">
              <span>Artboards</span>
              <select
                aria-label="Current artboard"
                value={b.id}
                onChange={(e) => {
                  apply({ ...doc, activeBoard: e.target.value });
                  select([]);
                }}
              >
                {doc.boards.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <label className="search">
              <Search size={15} />
              <input
                placeholder="Find a layer…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <div className="layers-list">
              <div className="layer-group">
                <ChevronDown size={13} />
                <Frame size={15} />
                <span>{b.name}</span>
                <span className="spacer" />
                <span className="panel-small">{b.objects.length}</span>
              </div>
              <LayerTree
                objects={b.objects}
                selected={selected}
                select={select}
                apply={objects}
                query={query}
              />
              {!b.objects.length && (
                <div className="empty-info">
                  Draw your first shape using the tools on the left.
                  <button
                    className="sub-button"
                    onClick={() => openDocument(exampleDocument())}
                  >
                    Open editable example
                  </button>
                </div>
              )}
            </div>
            <div className="layer-actions">
              <IconButton
                title="Duplicate"
                onClick={duplicate}
                disabled={!primary || primary.locked}
              >
                <Copy size={15} />
              </IconButton>
              <IconButton
                title="Bring forward"
                onClick={() => reorder(1)}
                disabled={!primary || primary.locked}
              >
                <MoveUp size={15} />
              </IconButton>
              <IconButton
                title="Send backward"
                onClick={() => reorder(-1)}
                disabled={!primary || primary.locked}
              >
                <MoveDown size={15} />
              </IconButton>
              <div className="spacer" />
              <IconButton
                title="Delete selected"
                onClick={remove}
                disabled={!selected.length}
              >
                <Trash2 size={15} />
              </IconButton>
            </div>
          </aside>
        )}
        <div className="center">
          <Canvas
            doc={doc}
            selected={selected}
            select={select}
            apply={objects}
            tool={tool}
            setTool={setTool}
            brush={brush}
            brushColor={brushColor}
            onSample={(c) =>
              setBrushColor(fromChannels("RGB", channels(c, "RGB")))
            }
            zoom={zoom}
            setZoom={setZoom}
            grid={grid}
            snap={snap}
            time={time}
            preview={preview || playing}
            fitSignal={fitSignal}
          />
          <Timeline
            doc={doc}
            time={time}
            setTime={(v) => {
              setTime(v);
              setPreview(v !== 0);
            }}
            playing={playing}
            setPlaying={(v) => {
              setPlaying(v);
              if (v) setPreview(true);
            }}
            open={timeline}
            setOpen={setTimeline}
            loop={loop}
            setLoop={setLoop}
            select={select}
            removeKey={(t, k) =>
              apply({
                ...doc,
                tracks: doc.tracks.map((x) =>
                  x === t
                    ? { ...x, keys: x.keys.filter((v) => v.time !== k) }
                    : x,
                ),
              })
            }
            setDuration={changeDuration}
            setFps={(fps) => apply({ ...doc, fps })}
            editKey={(t, old, key) =>
              apply(updateKey(doc, t.objectId, t.property, old, key))
            }
            setMarkers={(markers) => apply({ ...doc, markers })}
          />
        </div>
        {right &&
          (studio === "brush" ? (
            <BrushStudio
              config={brush}
              setConfig={setBrush}
              color={brushColor}
              setColor={setBrushColor}
              notice={flash}
              close={() => setStudio("inspector")}
              applyStroke={
                primary?.brush && !primary.locked
                  ? () => patch(regenerateBrush(primary, brush))
                  : undefined
              }
            />
          ) : studio === "color" ? (
            <ColorStudio
              color={brushColor}
              setColor={setBrushColor}
              objects={b.objects}
              apply={(color, target) => {
                if (!selected.length) {
                  flash("Select objects first");
                  return;
                }
                objects(
                  b.objects.map((s) =>
                    selected.includes(s.id) && !s.locked
                      ? target === "fill"
                        ? { ...s, fill: { kind: "solid", color } }
                        : { ...s, stroke: color }
                      : s,
                  ),
                );
              }}
              replace={(old, next) =>
                objects(replaceColor(b.objects, old, next))
              }
              eyedrop={() => activateTool("eyedropper")}
              bucket={() => activateTool("bucket")}
              close={() => setStudio("inspector")}
              notify={flash}
            />
          ) : (
            <Inspector
              s={primary}
              board={b}
              count={selected.length}
              patch={patch}
              patchBoard={patchBoard}
              keyframe={addKey}
            />
          ))}
      </div>
      <footer className="statusbar">
        <span>
          <span className="status-dot" />{" "}
          {preview ? "Animation preview — toggle eye to edit" : "Ready"}
        </span>
        <span>
          {selected.length
            ? selected.length + " selected"
            : b.objects.length + " objects"}
        </span>
        <div className="spacer" />
        <span>
          {b.width} × {b.height} px
        </span>
        <span>{doc.fps} fps</span>
        <span>0.1.0 · Development</span>
      </footer>
      <input
        ref={file}
        type="file"
        accept=".svgstudio,.svg,.json,.sketch,.png,.jpg,.jpeg,.webp,.gif"
        hidden
        onChange={(e) => {
          if (e.target.files?.[0]) void importFile(e.target.files[0]);
          e.target.value = "";
        }}
      />
      {notice && (
        <div role="status" className="toast" onClick={() => setNotice("")}>
          {notice}
        </div>
      )}
      {pluginsOpen && (
        <PluginStudio
          doc={doc}
          selected={selected}
          apply={apply}
          close={() => setPluginsOpen(false)}
        />
      )}
      {mcpOpen && <McpStudio close={() => setMcpOpen(false)} />}
      {aiOpen && (
        <AIStudio
          doc={doc}
          selected={selected}
          apply={apply}
          close={() => setAiOpen(false)}
          session={aiSession}
          setSession={setAiSession}
        />
      )}
      {sketchReport && (
        <SketchReport
          report={sketchReport}
          close={() => setSketchReport(null)}
        />
      )}
    </main>
  );
}
