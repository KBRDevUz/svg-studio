import { VideoExportDialog } from "./VideoExportDialog";
import type { VideoFormat } from "./videoExport";
import { cloneAnimationTracks, trackSpan } from "./timelineOps";
import { WindowChrome } from "./WindowChrome";
import { studioConfirm, studioPrompt } from "./studioDialogs";
import { studioDialogOpen } from "./studioDialogs";
import { StudioSelect } from "./StudioControls";
import { attachTextPath } from "./textPath";
import { applyAlphaMask } from "./alphaMask";
import { ComponentStudio } from "./ComponentStudio";
import { reconcileComponents } from "./components";
import {
  useState,
  useEffect,
  useRef,
  useCallback,
  lazy,
  Suspense,
} from "react";
import {
  MousePointer2,
  LibraryBig,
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
  Command,
  Boxes,
  PanelsTopLeft,
  MonitorPlay,
  Paintbrush,
  House,
  Settings,
  Info,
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
  interpolated,
  animatedProperties,
  Track,
  clamp,
} from "./model";
import { validateProject, flattenGeometry } from "./platform";
import { clipToRegion, maskRegions } from "./clipping";
import { exportArtboards } from "./batchExport";
import { exportSketch } from "./sketchExport";
import {
  preferences,
  savePreferences,
  archiveProject,
  loadRecovery,
  saveRecovery,
  createAsset,
  instantiateAsset,
  type Preferences,
} from "./workspace";
import {
  DialogShell,
  CommandPalette,
  ProjectHub,
  PreferencesDialog,
  AssetStudio,
} from "./WorkspaceDialogs";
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
import { RasterPaintStudio } from "./RasterPaintStudio";
import { BrushStudio } from "./BrushStudio";
import { ColorStudio } from "./ColorStudio";
import { importSketch, type CompatibilityReport } from "./sketch";
import { SketchReport } from "./SketchReport";
import { imageObject } from "./images";
import { animatedSvg, exportPngSequence, exportGif } from "./animationExport";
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
const IconStudio = lazy(() => import("./IconStudio"));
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
  const [prefs, setPrefs] = useState(preferences);
  const [recoveryReady, setRecoveryReady] = useState(() => {
    try {
      return localStorage.getItem(STORAGE) !== "@indexeddb";
    } catch {
      return false;
    }
  });
  const [rendererStatus, setRendererStatus] = useState("SVG");
  const [palette, setPalette] = useState(false),
    [hub, setHub] = useState(false),
    [settings, setSettings] = useState(false),
    [assets, setAssets] = useState(false),
    [about, setAbout] = useState(false);
  const [iconsOpen, setIconsOpen] = useState(false);
  const [componentsOpen, setComponentsOpen] = useState(false);
  const [rasterPaint, setRasterPaint] = useState<{ layer?: Shape } | null>(
    null,
  );
  const [sketchBytes, setSketchBytes] = useState<{
    bytes: Uint8Array;
    name: string;
  } | null>(null);
  const [h, setHistory] = useState(() => history(initial())),
    doc = h.present,
    b = activeBoard(doc),
    [selected, select] = useState<string[]>([]),
    [tool, setTool] = useState<Tool>("select"),
    [zoom, setZoom] = useState(1),
    [fitSignal, setFitSignal] = useState(0),
    [grid, setGrid] = useState(prefs.grid),
    [snap, setSnap] = useState(prefs.snap),
    [query, setQuery] = useState(""),
    [left, setLeft] = useState(true),
    [right, setRight] = useState(true),
    [timeline, setTimeline] = useState(prefs.timeline),
    [time, setTime] = useState(0),
    [playing, setPlaying] = useState(false),
    [loop, setLoop] = useState(true),
    [preview, setPreview] = useState(false),
    [autoKey, setAutoKey] = useState(false),
    [light, setLight] = useState(prefs.theme === "light"),
    [menu, setMenu] = useState(""),
    [notice, setNotice] = useState(""),
    [saved, setSaved] = useState(recoveryReady),
    [studio, setStudio] = useState<"inspector" | "brush" | "color">(
      "inspector",
    ),
    [brush, setBrush] = useState<BrushConfig>(brushPresets[0]),
    [brushColor, setBrushColor] = useState("#8470ef"),
    [sketchReport, setSketchReport] = useState<CompatibilityReport | null>(
      null,
    ),
    [exporting, setExporting] = useState(false),
    [videoDialog, setVideoDialog] = useState<VideoFormat | null>(null),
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
    primary = b.objects.find((s) => s.id === selected[0]),
    inspected =
      primary && preview && autoKey
        ? interpolated(primary, doc.tracks, time)
        : primary;
  const exportAbort = useRef<AbortController | null>(null);
  const latestDoc = useRef(doc);
  const recoveryFailedRevision = useRef<Document | null>(null);
  latestDoc.current = doc;
  const previousTool = useRef<Tool | null>(null),
    clipboard = useRef<Shape[]>([]),
    clipboardTracks = useRef<Track[]>([]);
  const modalOpen =
    palette ||
    hub ||
    settings ||
    assets ||
    iconsOpen ||
    about ||
    aiOpen ||
    mcpOpen ||
    pluginsOpen ||
    !!sketchReport ||
    !!rasterPaint ||
    componentsOpen ||
    !!videoDialog;
  useEffect(() => {
    savePreferences({
      ...prefs,
      theme: light ? "light" : "dark",
      grid,
      snap,
      timeline,
    });
  }, [prefs, light, grid, snap, timeline]);
  function changePrefs(p: Preferences) {
    setPrefs(p);
    setLight(p.theme === "light");
    setGrid(p.grid);
    setSnap(p.snap);
    setTimeline(p.timeline);
  }
  function activateTool(t: Tool) {
    setTool(t);
    setPlaying(false);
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
    setHistory((old) => commit(old, reconcileComponents(old.present, d)));
    setSaved(false);
  };
  const objects = (next: Shape[]) => apply(replaceObjects(doc, next));
  const patch = (s: Shape) => {
    if (playing) {
      flash("Pause playback before editing");
      return;
    }
    if (preview && autoKey && inspected && primary && s.id === primary.id) {
      let next = doc;
      for (const property of animatedProperties) {
        if (s[property] !== inspected[property]) {
          // Auto-key creates a starting key so a first edit at a later frame
          // does not retroactively change all the earlier frames.
          if (
            time > 0 &&
            !next.tracks.some(
              (t) =>
                t.objectId === s.id && t.property === property && t.keys.length,
            )
          ) {
            next = setKey(next, primary, property, 0);
          }
          next = setKey(next, s, property, time);
        }
      }
      if (next !== doc) apply(next);
      else flash("Exit animation preview to edit non-animated properties");
      return;
    }
    objects(b.objects.map((o) => (o.id === s.id ? s : o)));
  };
  const patchBoard = (p: Partial<typeof b>) =>
    apply({
      ...doc,
      boards: doc.boards.map((board) =>
        board.id === b.id ? { ...board, ...p } : board,
      ),
    });
  function openRaster(edit = false) {
    if (edit && (!primary || primary.kind !== "image" || primary.locked)) {
      flash("Select an unlocked image layer");
      return;
    }
    setPlaying(false);
    setPreview(false);
    setRasterPaint(edit ? { layer: primary } : {});
  }
  function openDocument(d: Document) {
    if (doc !== d && doc.boards.some((b) => b.objects.length))
      void archiveProject(doc).catch(() => {});
    setHistory(history(d));
    setAutoKey(false);
    select([]);
    setTime(0);
    setPlaying(false);
    setPreview(false);
    setFitSignal((i) => i + 1);
    setSaved(false);
  }
  useEffect(() => {
    if (recoveryReady) return;
    let live = true;
    const initial = latestDoc.current;
    void loadRecovery()
      .then((restored) => {
        if (live && restored && latestDoc.current === initial) {
          setHistory(history(restored));
          setFitSignal((v) => v + 1);
          setSaved(true);
        } else if (live && !restored) {
          recoveryFailedRevision.current = initial;
          setSaved(false);
        }
      })
      .catch(() => {
        if (live) {
          recoveryFailedRevision.current = initial;
          setSaved(false);
        }
      })
      .finally(() => {
        if (live) setRecoveryReady(true);
      });
    return () => {
      live = false;
    };
  }, [recoveryReady]);
  useEffect(() => {
    if (!recoveryReady || doc === recoveryFailedRevision.current) return;
    let live = true;
    setSaved(false);
    // Flush the current small document synchronously before reload/navigation.
    // Large snapshots still use the existing IndexedDB recovery path.
    const flush = () => {
      if (latestDoc.current !== doc) return;
      try {
        localStorage.setItem(STORAGE, JSON.stringify(doc));
      } catch {
        /* IndexedDB fallback is asynchronous. */
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVisibility);
    const timer = setTimeout(async () => {
      if (latestDoc.current !== doc) return;
      const raw = JSON.stringify(doc);
      try {
        localStorage.setItem(STORAGE, raw);
        if (live) setSaved(true);
      } catch {
        try {
          await saveRecovery(raw);
          if (live && latestDoc.current === doc) {
            localStorage.setItem(STORAGE, "@indexeddb");
            setSaved(true);
          }
        } catch {
          if (live) setSaved(false);
        }
      }
    }, 500);
    return () => {
      live = false;
      clearTimeout(timer);
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [doc, recoveryReady]);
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
      void archiveProject(doc).catch(() => {});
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
        setSketchBytes(null);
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
  function sketch() {
    try {
      const out = exportSketch(doc);
      setSketchBytes({ bytes: out.bytes, name: doc.name + ".sketch" });
      setSketchReport(out.report);
    } catch (e) {
      flash("Sketch export failed: " + String(e));
    }
  }
  async function flattenSelection() {
    const base = doc;
    try {
      const next = await Promise.all(
        b.objects.map(async (s) => {
          if (!selected.includes(s.id) || s.locked) return s;
          const p = toEditablePath(s);
          return {
            ...p,
            points: await flattenGeometry(p.points, p.closed, 0.25),
          };
        }),
      );
      if (latestDoc.current !== base) {
        flash("Document changed; repeat flatten");
        return;
      }
      objects(next);
      setTool("node");
      flash("Converted curves to editable polyline (0.25px tolerance)");
    } catch (e) {
      flash(String(e));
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
  async function batch(format: "svg" | "png" | "both") {
    if (exporting) return;
    setExporting(true);
    try {
      await exportArtboards(doc, format, (n, total) =>
        flash("Exporting artboard " + n + "/" + total),
      );
      flash("Artboard ZIP exported");
    } catch (e) {
      flash(String(e));
    } finally {
      setExporting(false);
    }
  }
  function openVideo(format: VideoFormat = "webm") {
    if (exporting) return;
    setPlaying(false);
    setVideoDialog(format);
  }
  async function exportAnimated(work = false) {
    const range = work ? doc.workArea : undefined;
    if (work && !range) return;
    let out: ReturnType<typeof animatedSvg>;
    try {
      out = animatedSvg(doc, { loop, range });
    } catch (e) {
      flash(String(e));
      return;
    }
    if (
      out.warnings.length &&
      !(await studioConfirm(out.warnings.join("\n") + "\nContinue?"))
    )
      return;
    download(
      doc.name + (work ? "-work-animated.svg" : "-animated.svg"),
      new Blob([out.markup], { type: "image/svg+xml" }),
    );
    flash("Animated SVG exported");
  }
  async function frames(format: "png" | "gif" = "png", work = false) {
    const range = work ? doc.workArea : undefined;
    if (work && !range) return;
    if (exporting) return;
    if (
      format === "gif" &&
      !(await studioConfirm(
        "GIF uses adaptive 256-color frames, binary transparency and at most 50 fps. Continue?",
      ))
    )
      return;
    setExporting(true);
    const controller = new AbortController();
    exportAbort.current = controller;
    const progress = (n: number, total: number) =>
      flash("Rendering " + n + "/" + total);
    try {
      if (format === "gif")
        await exportGif(doc, loop, progress, controller.signal, range);
      else await exportPngSequence(doc, progress, controller.signal, range);
      flash(
        format === "gif" ? "Animated GIF exported" : "PNG sequence exported",
      );
    } catch (e) {
      flash(String(e));
    } finally {
      exportAbort.current = null;
      setExporting(false);
    }
  }
  const remove = () => {
    if (!selected.length) return;
    objects(b.objects.filter((s) => !selected.includes(s.id) || s.locked));
    select([]);
  };
  function duplicate() {
    const groupIds = new Map<string, string>();
    const original = b.objects.filter(
      (s) => selected.includes(s.id) && !s.locked,
    );
    const copies = original.map((s) => ({
      ...s,
      id: uid(),
      name: s.name + " copy",
      component: undefined,
      groupPath: s.groupPath?.map((g) => {
        if (!groupIds.has(g.id)) groupIds.set(g.id, uid());
        return { ...g, id: groupIds.get(g.id)! };
      }),
      x: s.x + 18,
      y: s.y + 18,
    }));
    if (copies.length) {
      const next = replaceObjects(doc, [...b.objects, ...copies]);
      apply({
        ...next,
        tracks: [
          ...next.tracks,
          ...cloneAnimationTracks(doc.tracks, original, copies),
        ],
      });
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
    if (doc.boards.length >= 100) {
      flash("Artboard limit reached");
      return;
    }
    const id = uid();
    apply({
      ...doc,
      activeBoard: id,
      boards: [
        ...doc.boards,
        {
          id,
          name: "Artboard " + (doc.boards.length + 1),
          pageId: b.pageId,
          pageName: b.pageName,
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
    setHub(true);
  }
  function duplicateBoard() {
    if (doc.boards.length >= 100) {
      flash("Artboard limit reached");
      return;
    }
    const copyId = uid(),
      map = new Map<string, string>(),
      groups = new Map<string, string>();
    const copies = b.objects.map((s) => {
      const id = uid();
      map.set(s.id, id);
      return {
        ...s,
        id,
        groupPath: s.groupPath?.map((g) => {
          if (!groups.has(g.id)) groups.set(g.id, uid());
          return { ...g, id: groups.get(g.id)! };
        }),
      };
    });
    apply({
      ...doc,
      activeBoard: copyId,
      boards: [
        ...doc.boards,
        {
          ...b,
          id: copyId,
          name: b.name + " copy",
          objects: copies,
          pageX: b.pageX === undefined ? undefined : b.pageX + b.width + 100,
        },
      ],
      tracks: [
        ...doc.tracks,
        ...doc.tracks
          .filter((t) => map.has(t.objectId))
          .map((t) => ({ ...t, objectId: map.get(t.objectId)! })),
      ],
    });
    select([]);
  }
  async function deleteBoard() {
    if (doc.boards.length === 1) {
      flash("At least one artboard is required");
      return;
    }
    if (
      !(await studioConfirm(
        "Delete this artboard and its tracks? This can be undone.",
      ))
    )
      return;
    const boards = doc.boards.filter((v) => v.id !== b.id),
      ids = new Set(b.objects.map((s) => s.id));
    apply({
      ...doc,
      boards,
      activeBoard: boards[0].id,
      tracks: doc.tracks.filter((t) => !ids.has(t.objectId)),
    });
    select([]);
  }
  async function changePage() {
    const name = (
      await studioPrompt("Page name", b.pageName ?? "Page 1")
    )?.trim();
    if (name) {
      const existing = doc.boards.find((v) => v.pageName === name);
      patchBoard({
        pageName: name.slice(0, 200),
        pageId: existing?.pageId ?? uid(),
      });
    }
  }
  function copySelection() {
    clipboard.current = b.objects.filter(
      (s) => selected.includes(s.id) && !s.hidden,
    );
    const ids = new Set(clipboard.current.map((s) => s.id));
    clipboardTracks.current = doc.tracks.filter((t) => ids.has(t.objectId));
    flash(
      "Selection copied" +
        (clipboardTracks.current.length ? " with animation" : ""),
    );
  }
  function paste() {
    if (!clipboard.current.length) return;
    try {
      const a = createAsset("Pasted objects", clipboard.current),
        x = Math.min(...clipboard.current.map((s) => s.x)) + 18,
        y = Math.min(...clipboard.current.map((s) => s.y)) + 18,
        next = instantiateAsset(a, x, y);
      const pastedTracks = cloneAnimationTracks(
        clipboardTracks.current,
        clipboard.current,
        next,
      );
      const duration = Math.max(
        doc.duration,
        trackSpan(pastedTracks)?.end ?? 0,
      );
      const updated = replaceObjects(doc, [...b.objects, ...next]);
      apply({
        ...updated,
        duration,
        tracks: [...updated.tracks, ...pastedTracks],
      });
      select(next.map((s) => s.id));
      if (duration > doc.duration)
        flash(
          "Pasted animation · duration extended to " +
            duration.toFixed(3) +
            "s",
        );
    } catch (e) {
      flash(String(e));
    }
  }

  function addKey(p: Track["property"]) {
    if (primary && !primary.locked) {
      if (playing) {
        flash("Pause playback before adding keyframes");
        return;
      }
      apply(setKey(doc, inspected ?? primary, p, time));
      flash("Added " + p + " keyframe");
      setTimeline(true);
    }
  }
  async function changeDuration(duration: number) {
    const lost =
      doc.tracks.reduce(
        (sum, t) => sum + t.keys.filter((k) => k.time > duration).length,
        0,
      ) + (doc.markers?.filter((m) => m.time > duration).length ?? 0);
    if (
      lost &&
      !(await studioConfirm(
        `Shortening the animation removes ${lost} keyframes or markers. Continue? You can undo this change.`,
      ))
    )
      return;
    if (latestDoc.current !== doc) {
      flash("Document changed. Set duration again.");
      return;
    }
    setPlaying(false);
    setTime((t) => Math.min(t, duration));
    apply({
      ...doc,
      duration,
      workArea:
        doc.workArea && doc.workArea[0] < duration
          ? [doc.workArea[0], Math.min(doc.workArea[1], duration)]
          : undefined,
      markers: doc.markers?.filter((m) => m.time <= duration),
      tracks: doc.tracks
        .map((t) => ({ ...t, keys: t.keys.filter((k) => k.time <= duration) }))
        .filter((t) => t.keys.length),
    });
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (studioDialogOpen()) return;
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        !modalOpen
      ) {
        e.preventDefault();
        setMenu("");
        setPalette(true);
        return;
      }
      if (modalOpen) return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        (e.target instanceof HTMLElement && e.target.isContentEditable)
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
        } else if (k === "c") {
          if (selected.length) {
            e.preventDefault();
            copySelection();
          }
        } else if (k === "v") {
          if (clipboard.current.length) {
            e.preventDefault();
            paste();
          }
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
        if (!previousTool.current) {
          previousTool.current = tool;
          setTool("hand");
        }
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
    const keyup = (e: KeyboardEvent) => {
      if (e.key === " " && previousTool.current) {
        setTool(previousTool.current);
        previousTool.current = null;
      }
    };
    const blur = () => {
      if (previousTool.current) {
        setTool(previousTool.current);
        previousTool.current = null;
      }
    };
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", keyup);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", keyup);
      window.removeEventListener("blur", blur);
    };
  }, [doc, selected, tool, modalOpen]);
  useEffect(() => {
    if (!menu) return;
    const close = (e: PointerEvent) => {
      if (e.target instanceof Element && !e.target.closest(".topbar"))
        setMenu("");
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [menu]);
  const menus: Record<string, Array<[string, () => void]>> = {
    File: [
      ["New document", newFile],
      ["Projects", () => setHub(true)],
      ["Open / import…", () => file.current?.click()],
      ["Save project", save],
      ["Export SVG", svg],
      ["Export PNG", png],
      ["Export Sketch", sketch],
      ["Export all artboards as SVG ZIP", () => void batch("svg")],
      ["Export all artboards as PNG ZIP", () => void batch("png")],
      ["Export all artboards (SVG + PNG ZIP)", () => void batch("both")],
      ["Export animated SVG", () => void exportAnimated()],
      ["Export animated GIF", () => void frames("gif")],
      ["Export WebM video", () => openVideo("webm")],
      ["Export MP4 video", () => openVideo("mp4")],
      ["Export PNG frame sequence", () => void frames()],
      [
        "Open editable example",
        async () => {
          if (
            await studioConfirm(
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
      ["Copy selection", copySelection],
      ["Paste selection", paste],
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
      [
        "Clip to top selected shape",
        () => {
          try {
            const layers = b.objects.filter(
              (s) => selected.includes(s.id) && !s.locked && !s.hidden,
            );
            if (layers.length < 2)
              throw Error(
                "Select a closed front shape and at least one underlying layer",
              );
            const mask = layers.at(-1)!,
              region = maskRegions(mask);
            objects(
              b.objects.map((s) =>
                s.id === mask.id
                  ? { ...s, hidden: true }
                  : layers.includes(s)
                    ? clipToRegion(s, region)
                    : s,
              ),
            );
            select(layers.slice(0, -1).map((s) => s.id));
            flash("Outline clip created; source mask retained as hidden layer");
          } catch (e) {
            flash(String(e));
          }
        },
      ],
      [
        "Release outline clip",
        () =>
          objects(
            b.objects.map((s) =>
              selected.includes(s.id) && !s.locked
                ? { ...s, clipRegions: undefined }
                : s,
            ),
          ),
      ],
      [
        "Alpha mask to top selected layer",
        () => {
          try {
            const layers = b.objects.filter(
              (s) => selected.includes(s.id) && !s.locked && !s.hidden,
            );
            if (layers.length < 2)
              throw Error(
                "Select source artwork and top vector/bitmap alpha mask",
              );
            const mask = layers.at(-1)!;
            objects(
              b.objects.map((s) =>
                s === mask
                  ? { ...s, hidden: true }
                  : layers.includes(s)
                    ? applyAlphaMask(s, mask)
                    : s,
              ),
            );
            select(layers.slice(0, -1).map((s) => s.id));
            flash("Alpha mask created; source retained hidden");
          } catch (e) {
            flash(String(e));
          }
        },
      ],
      [
        "Release alpha masks",
        () =>
          objects(
            b.objects.map((s) =>
              selected.includes(s.id) && !s.locked
                ? { ...s, alphaMasks: undefined }
                : s,
            ),
          ),
      ],
      [
        "Attach text to selected path",
        () => {
          try {
            const layers = b.objects.filter(
              (s) => selected.includes(s.id) && !s.locked && !s.hidden,
            );
            const text = layers.find((s) => s.kind === "text"),
              path = layers.find((s) => s.kind !== "text");
            if (layers.length !== 2 || !text || !path)
              throw Error("Select exactly one text layer and one vector path");
            const next = attachTextPath(text, path);
            objects(
              b.objects.map((s) =>
                s.id === text.id
                  ? next
                  : s.id === path.id
                    ? { ...s, hidden: true }
                    : s,
              ),
            );
            select([text.id]);
            flash("Text follows path; source retained hidden");
          } catch (e) {
            flash(String(e));
          }
        },
      ],
      [
        "Detach text path",
        () =>
          objects(
            b.objects.map((s) =>
              selected.includes(s.id) && !s.locked
                ? { ...s, textPath: undefined }
                : s,
            ),
          ),
      ],
      ["Convert to editable path", () => pathEdit(toEditablePath)],
      ["Reverse path", () => pathEdit(reversePath)],
      ["Smooth path", () => pathEdit((s) => smoothNodes(toEditablePath(s)))],
      [
        "Simplify polyline",
        () => pathEdit((s) => simplifyPath(toEditablePath(s))),
      ],
      ["Join two open paths", joinSelected],
      ["Flatten curves (0.25 px)", () => void flattenSelection()],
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
    Artboard: [
      ["Add artboard", addBoard],
      ["Duplicate artboard", duplicateBoard],
      ["Delete artboard", deleteBoard],
      ["Assign page", changePage],
    ],
    Studio: [
      ["Brush Studio", () => activateTool("brush")],
      ["Live Components", () => setComponentsOpen(true)],
      ["New raster paint layer", () => openRaster()],
      ["Edit selected raster layer", () => openRaster(true)],
      [
        "Color Studio",
        () => {
          setStudio("color");
          setRight(true);
        },
      ],
      ["Object Inspector", () => setStudio("inspector")],
      ["Icon Studio", () => setIconsOpen(true)],
      ["Assets & styles", () => setAssets(true)],
    ],
    View: [
      ["Fit artboard", () => setFitSignal((i) => i + 1)],
      ["Toggle grid", () => setGrid(!grid)],
      ["Toggle snapping", () => setSnap(!snap)],
      ["Toggle theme", () => setLight(!light)],
      ["Hide / show timeline", () => setTimeline(!timeline)],
      [
        "Toggle Canvas2D renderer",
        () =>
          setPrefs((p) => ({
            ...p,
            renderer: p.renderer === "svg" ? "canvas" : "svg",
          })),
      ],
      [
        "GPU WebGL2 renderer",
        () => setPrefs((p) => ({ ...p, renderer: "gpu" })),
      ],
      [
        "GPU WebGPU renderer",
        () => setPrefs((p) => ({ ...p, renderer: "webgpu" })),
      ],
      ["SVG renderer", () => setPrefs((p) => ({ ...p, renderer: "svg" }))],
      ["Workspace settings", () => setSettings(true)],
      ["Command palette", () => setPalette(true)],
    ],
    Animation: [
      ["Preview animation", () => setPreview(!preview)],
      ["Play / pause", () => setPlaying(!playing)],
      ["Go to start", () => setTime(0)],
      ["Video export", () => openVideo()],
      ...(doc.workArea
        ? ([
            ["Export work area as SVG", () => void exportAnimated(true)],
            [
              "Export work area as PNG sequence",
              () => void frames("png", true),
            ],
            ["Export work area as GIF", () => void frames("gif", true)],
          ] as Array<[string, () => void]>)
        : []),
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
      ["About SVG Studio", () => setAbout(true)],
    ],
  };
  return (
    <main
      className="studio"
      style={
        {
          "--layers-width": prefs.leftWidth + "px",
          "--inspector-width": prefs.rightWidth + "px",
        } as React.CSSProperties
      }
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) e.preventDefault();
      }}
      onDrop={(e) => {
        if (e.dataTransfer.files.length) {
          e.preventDefault();
          if (!modalOpen) void importFile(e.dataTransfer.files[0]);
        }
      }}
    >
      <WindowChrome />
      <header className="topbar">
        <button
          className="brand"
          title="Projects"
          aria-label="Projects"
          onClick={() => setHub(true)}
        >
          <img src="./logo.webp" alt="" />
          <strong>SVG Studio</strong>
        </button>
        <nav className="main-menu" aria-label="Application menu">
          {Object.entries(menus).map(([label, entries]) => (
            <div className="menu" key={label}>
              <button
                className={"menu-trigger " + (menu === label ? "active" : "")}
                aria-expanded={menu === label}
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
        <IconButton
          title="Command palette (Ctrl+K)"
          onClick={() => setPalette(true)}
        >
          <Search size={17} />
        </IconButton>
        <IconButton
          title="Workspace settings"
          onClick={() => setSettings(true)}
        >
          <Settings2 size={17} />
        </IconButton>
        <div className="saved-label">
          {saved ? <Check size={13} /> : <span className="saving-dot" />}
          {saved ? "Recovery saved" : "Recovery pending"}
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
              disabled={exporting}
              onClick={() => {
                setMenu("");
                void batch("both");
              }}
            >
              Export all artboards (ZIP)
            </button>
            <button
              onClick={() => {
                setMenu("");
                sketch();
              }}
            >
              Export Sketch
            </button>
            <button
              onClick={() => {
                setMenu("");
                exportAnimated();
              }}
            >
              Export animated SVG
            </button>
            <button
              onClick={() => {
                setMenu("");
                void frames();
              }}
            >
              Export PNG sequence
            </button>
            <button
              disabled={exporting}
              onClick={() => {
                setMenu("");
                void frames("gif");
              }}
            >
              Export animated GIF
            </button>
            <button
              disabled={exporting}
              onClick={() => {
                setMenu("");
                openVideo("webm");
              }}
            >
              Export WebM video
            </button>
            <button
              disabled={exporting}
              onClick={() => {
                setMenu("");
                openVideo("mp4");
              }}
            >
              Export MP4 video
            </button>
            {doc.workArea && (
              <>
                <div className="menu-caption">Saved work area</div>
                <button
                  disabled={exporting}
                  onClick={() => {
                    setMenu("");
                    void exportAnimated(true);
                  }}
                >
                  Export work area as SVG
                </button>
                <button
                  disabled={exporting}
                  onClick={() => {
                    setMenu("");
                    void frames("png", true);
                  }}
                >
                  Export work area as PNG sequence
                </button>
                <button
                  disabled={exporting}
                  onClick={() => {
                    setMenu("");
                    void frames("gif", true);
                  }}
                >
                  Export work area as GIF
                </button>
              </>
            )}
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
        <div className="workspace-switch">
          <button
            title="Design workspace"
            className={studio === "inspector" && !timeline ? "active" : ""}
            onClick={() => {
              setStudio("inspector");
              setRight(true);
              setTimeline(false);
              setTool("select");
            }}
          >
            <PanelsTopLeft size={14} />
            <span>Design</span>
          </button>
          <button
            title="Motion workspace"
            className={studio === "inspector" && timeline ? "active" : ""}
            onClick={() => {
              setStudio("inspector");
              setRight(true);
              setTimeline(true);
              setTool("select");
            }}
          >
            <MonitorPlay size={14} />
            <span>Motion</span>
          </button>
          <button
            title="Paint workspace"
            className={studio === "brush" ? "active" : ""}
            onClick={() => {
              activateTool("brush");
              setTimeline(false);
            }}
          >
            <Paintbrush size={14} />
            <span>Paint</span>
          </button>
          <button
            title="Raster Paint Studio"
            aria-label="Raster Paint Studio"
            onClick={() =>
              openRaster(primary?.kind === "image" && !primary.locked)
            }
          >
            <Image size={14} />
            <span>Raster</span>
          </button>
        </div>
        <span className="active-tool-label">{toolNames[tool]}</span>
        <div className="toolbar-group">
          <IconButton
            title={
              prefs.renderer !== "svg"
                ? "Switch to SVG renderer"
                : "Switch to Canvas2D renderer"
            }
            active={prefs.renderer !== "svg"}
            onClick={() =>
              setPrefs((p) => ({
                ...p,
                renderer: p.renderer !== "svg" ? "svg" : "canvas",
              }))
            }
          >
            <MonitorPlay size={17} />
          </IconButton>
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
          <IconButton title="Icon Studio" onClick={() => setIconsOpen(true)}>
            <LibraryBig size={19} />
          </IconButton>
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
              <StudioSelect
                aria-label="Current artboard"
                value={b.id}
                onChange={(e) => {
                  apply({ ...doc, activeBoard: e.target.value });
                  select([]);
                }}
              >
                {[
                  ...new Set(doc.boards.map((v) => v.pageName ?? "Page 1")),
                ].map((name) => (
                  <optgroup key={name} label={name}>
                    {doc.boards
                      .filter((v) => (v.pageName ?? "Page 1") === name)
                      .map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </StudioSelect>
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
            renderer={prefs.renderer}
            onRendererStatus={setRendererStatus}
          />
          <Timeline
            doc={doc}
            time={time}
            setTime={(v) => {
              setTime(v);
              setPreview(true);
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
            autoKey={autoKey}
            setAutoKey={(v) => {
              setAutoKey(v);
              if (v) {
                setPlaying(false);
                setPreview(true);
              }
            }}
            select={select}
            removeKey={(t, k) =>
              apply({
                ...doc,
                tracks: doc.tracks
                  .map((x) =>
                    x === t
                      ? { ...x, keys: x.keys.filter((v) => v.time !== k) }
                      : x,
                  )
                  .filter((t) => t.keys.length),
              })
            }
            setDuration={changeDuration}
            setFps={(fps) => {
              setPlaying(false);
              apply({ ...doc, fps });
            }}
            editKey={(t, old, key) =>
              apply(updateKey(doc, t.objectId, t.property, old, key))
            }
            setMarkers={(markers) => apply({ ...doc, markers })}
            setWorkArea={(workArea) => apply({ ...doc, workArea })}
            replaceTracks={(old, next) => {
              const replacement = new Map(old.map((t, i) => [t, next[i]]));
              apply({
                ...doc,
                tracks: doc.tracks.map((t) => replacement.get(t) ?? t),
              });
            }}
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
              doc={doc}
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
              s={inspected}
              board={b}
              count={selected.length}
              patch={patch}
              patchBoard={patchBoard}
              keyframe={addKey}
              animationEditing={preview && autoKey}
            />
          ))}
      </div>
      <footer className="statusbar">
        <span>
          <span className="status-dot" />{" "}
          {preview
            ? autoKey
              ? "Auto-key • Inspector records animated values"
              : "Animation preview — toggle eye to edit"
            : "Ready"}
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
        <span>
          {rendererStatus} · {doc.fps} fps
        </span>
        {exporting && exportAbort.current && (
          <button
            className="sub-button"
            onClick={() => exportAbort.current?.abort()}
          >
            Cancel export
          </button>
        )}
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
      {videoDialog && (
        <VideoExportDialog
          doc={doc}
          initialFormat={videoDialog}
          close={() => setVideoDialog(null)}
        />
      )}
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
      {palette && (
        <CommandPalette
          actions={[
            ...Object.entries(menus).flatMap(([category, entries]) =>
              entries.map(([label, action]) => ({ category, label, action })),
            ),
            ...tools.map((t) => ({
              category: "Tool",
              label: toolNames[t.id] + " (" + t.key + ")",
              action: () => activateTool(t.id),
            })),
          ]}
          close={() => setPalette(false)}
        />
      )}
      {hub && (
        <ProjectHub
          close={() => setHub(false)}
          open={openDocument}
          create={openDocument}
          importFile={() => file.current?.click()}
        />
      )}
      {settings && (
        <PreferencesDialog
          prefs={{
            ...prefs,
            theme: light ? "light" : "dark",
            grid,
            snap,
            timeline,
          }}
          change={changePrefs}
          close={() => setSettings(false)}
        />
      )}
      {iconsOpen && (
        <Suspense
          fallback={
            <DialogShell
              title="Icon Studio"
              icon={<LibraryBig size={18} />}
              close={() => setIconsOpen(false)}
            >
              <p role="status" className="icon-loading">
                Loading offline icon catalog…
              </p>
            </DialogShell>
          }
        >
          <IconStudio
            width={b.width}
            height={b.height}
            count={b.objects.length}
            close={() => setIconsOpen(false)}
            insert={(layers) => {
              setPlaying(false);
              setPreview(false);
              setAutoKey(false);
              objects([...b.objects, ...layers]);
              select(layers.map((l) => l.id));
              activateTool("select");
              flash("Editable icon geometry inserted");
            }}
          />
        </Suspense>
      )}
      {assets && (
        <AssetStudio
          doc={doc}
          selected={selected}
          apply={(next, ids) => {
            objects(next);
            if (ids) select(ids);
          }}
          close={() => setAssets(false)}
        />
      )}
      {about && (
        <DialogShell
          title="About SVG Studio"
          icon={<Info size={18} />}
          close={() => setAbout(false)}
        >
          <div className="about-studio">
            <img src="./logo.webp" alt="SVG Studio logo" />
            <h2>SVG Studio</h2>
            <p>Version 0.1.0 · Development</p>
            <p>
              Open-source vector illustration, motion and creative automation.
            </p>
            <p>KBRDevUz and contributors · GPL-3.0-only</p>
            <a
              href="https://github.com/KBRDevUz/svg-studio"
              target="_blank"
              rel="noreferrer"
            >
              GitHub repository
            </a>
          </div>
          <footer>
            <button className="primary-button" onClick={() => setAbout(false)}>
              Close
            </button>
          </footer>
        </DialogShell>
      )}
      {componentsOpen && (
        <ComponentStudio
          doc={doc}
          selected={selected}
          apply={(d, ids) => {
            setHistory((old) => commit(old, d));
            setSaved(false);
            if (ids) select(ids);
          }}
          close={() => setComponentsOpen(false)}
        />
      )}
      {rasterPaint && (
        <RasterPaintStudio
          board={b}
          layer={rasterPaint.layer}
          initialColor={brushColor}
          close={() => setRasterPaint(null)}
          apply={(s) => {
            try {
              const next = rasterPaint.layer
                ? b.objects.map((o) => (o.id === s.id ? s : o))
                : [...b.objects, s];
              const d = replaceObjects(doc, next);
              parseDocument(JSON.stringify(d));
              apply(d);
              select([s.id]);
              setRasterPaint(null);
              setStudio("inspector");
              setTool("select");
              flash("Raster layer saved");
            } catch (e) {
              flash(String(e));
            }
          }}
        />
      )}
      {sketchReport && (
        <SketchReport
          report={sketchReport}
          close={() => {
            setSketchReport(null);
            setSketchBytes(null);
          }}
          onExport={
            sketchBytes
              ? () => {
                  download(
                    sketchBytes.name,
                    new Blob([new Uint8Array(sketchBytes.bytes)], {
                      type: "application/zip",
                    }),
                  );
                  setSketchReport(null);
                  setSketchBytes(null);
                  flash("Sketch archive exported");
                }
              : undefined
          }
        />
      )}
    </main>
  );
}
