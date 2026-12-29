import {
  Document,
  Shape,
  Paint,
  Typography,
  parseDocument,
  newDocument,
  uid,
  activeBoard,
} from "./model";
import { isHex, isTheme, type ThemeId } from "./themes";
export type Preferences = {
  theme: ThemeId;
  accent: string;
  density: "compact" | "comfortable";
  fontSize: number;
  reducedMotion: boolean;
  startup: "home" | "studio";
  renderer: "svg" | "canvas" | "gpu" | "webgpu";
  grid: boolean;
  snap: boolean;
  gridSize: number;
  nudge: number;
  largeNudge: number;
  zoomStep: number;
  wheelZoom: boolean;
  autoFitResize: boolean;
  workspaceDots: boolean;
  leftWidth: number;
  rightWidth: number;
  timelineHeight: number;
  leftVisible: boolean;
  rightVisible: boolean;
  leftCollapsed: boolean;
  rightCollapsed: boolean;
  toolsVisible: boolean;
  timelineVisible: boolean;
  timeline: boolean;
  defaultWidth: number;
  defaultHeight: number;
  defaultFps: number;
  defaultDuration: number;
  defaultBackground: string;
  recoveryDelay: number;
};
export const defaultPreferences: Preferences = {
  theme: "dark",
  accent: "",
  density: "comfortable",
  fontSize: 12,
  reducedMotion: false,
  startup: "home",
  renderer: "svg",
  grid: false,
  snap: false,
  gridSize: 10,
  nudge: 1,
  largeNudge: 10,
  zoomStep: 15,
  wheelZoom: false,
  autoFitResize: false,
  workspaceDots: true,
  leftWidth: 224,
  rightWidth: 320,
  timelineHeight: 235,
  leftVisible: true,
  rightVisible: true,
  leftCollapsed: false,
  rightCollapsed: false,
  toolsVisible: true,
  timelineVisible: true,
  timeline: true,
  defaultWidth: 960,
  defaultHeight: 640,
  defaultFps: 30,
  defaultDuration: 5,
  defaultBackground: "",
  recoveryDelay: 500,
};
const preferencesKey = "svg-studio.preferences.v1";
export function normalizePreferences(value: unknown): Preferences {
  const p =
    value && typeof value === "object"
      ? (value as Record<string, unknown>)
      : {};
  const number = (
    k: keyof Preferences,
    min: number,
    max: number,
    integer = true,
  ) => {
    const v = p[k];
    const next =
      typeof v === "number" && Number.isFinite(v)
        ? Math.max(min, Math.min(max, v))
        : Number(defaultPreferences[k]);
    return integer ? Math.round(next) : next;
  };
  const bool = (k: keyof Preferences) =>
    typeof p[k] === "boolean"
      ? (p[k] as boolean)
      : (defaultPreferences[k] as boolean);
  return {
    theme: isTheme(p.theme) ? p.theme : "dark",
    accent: isHex(p.accent) ? p.accent : "",
    density: p.density === "compact" ? "compact" : "comfortable",
    fontSize: number("fontSize", 11, 16),
    reducedMotion: bool("reducedMotion"),
    startup: p.startup === "studio" ? "studio" : "home",
    renderer:
      p.renderer === "webgpu"
        ? "webgpu"
        : p.renderer === "gpu"
          ? "gpu"
          : p.renderer === "canvas"
            ? "canvas"
            : "svg",
    grid: bool("grid"),
    snap: bool("snap"),
    gridSize: number("gridSize", 2, 256),
    nudge: number("nudge", 0.1, 100, false),
    largeNudge: number("largeNudge", 1, 1000, false),
    zoomStep: number("zoomStep", 5, 50),
    wheelZoom: bool("wheelZoom"),
    autoFitResize: bool("autoFitResize"),
    workspaceDots: bool("workspaceDots"),
    leftWidth: number("leftWidth", 160, 520),
    rightWidth: number("rightWidth", 230, 660),
    timelineHeight: number("timelineHeight", 150, 580),
    leftVisible: bool("leftVisible"),
    rightVisible: bool("rightVisible"),
    leftCollapsed: bool("leftCollapsed"),
    rightCollapsed: bool("rightCollapsed"),
    toolsVisible: bool("toolsVisible"),
    timelineVisible: bool("timelineVisible"),
    timeline: bool("timeline"),
    defaultWidth: number("defaultWidth", 1, 16384),
    defaultHeight: number("defaultHeight", 1, 16384),
    defaultFps: number("defaultFps", 1, 120),
    defaultDuration: number("defaultDuration", 0.01, 3600, false),
    defaultBackground: isHex(p.defaultBackground) ? p.defaultBackground : "",
    recoveryDelay: number("recoveryDelay", 250, 5000),
  };
}
export function preferences(): Preferences {
  try {
    return normalizePreferences(
      JSON.parse(localStorage.getItem(preferencesKey) ?? "{}"),
    );
  } catch {
    return { ...defaultPreferences };
  }
}
export function savePreferences(p: Preferences) {
  try {
    localStorage.setItem(
      preferencesKey,
      JSON.stringify(normalizePreferences(p)),
    );
  } catch {}
}
export function documentFromPreferences(
  p: Preferences,
  name = "Untitled design",
  width = p.defaultWidth,
  height = p.defaultHeight,
): Document {
  const validated = normalizePreferences({
    ...p,
    defaultWidth: width,
    defaultHeight: height,
  });
  const d = newDocument();
  d.name = name.trim().slice(0, 200) || "Untitled design";
  d.boards[0].width = validated.defaultWidth;
  d.boards[0].height = validated.defaultHeight;
  if (validated.defaultBackground)
    d.boards[0].background = validated.defaultBackground;
  d.fps = validated.defaultFps;
  d.duration = validated.defaultDuration;
  return d;
}
export function exportPreferences(p: Preferences): string {
  return JSON.stringify(
    { version: 1, preferences: normalizePreferences(p) },
    null,
    2,
  );
}
export function importPreferences(raw: string): Preferences {
  if (raw.length > 30000) throw Error("Settings file exceeds 30 KB");
  const v = JSON.parse(raw);
  if (
    !v ||
    v.version !== 1 ||
    !v.preferences ||
    typeof v.preferences !== "object" ||
    Array.isArray(v.preferences)
  )
    throw Error("Invalid settings file");
  return normalizePreferences(v.preferences);
}
type ProjectRecord = {
  id: string;
  name: string;
  time: number;
  doc: Document;
  bytes: number;
};
const dbName = "svg-studio.workspace.v1";
function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(dbName, 2);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains("projects"))
        req.result.createObjectStore("projects", { keyPath: "id" });
      if (!req.result.objectStoreNames.contains("recovery"))
        req.result.createObjectStore("recovery");
    };
    req.onblocked = () => reject(Error("Workspace database upgrade blocked"));
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });
}
async function transaction<T>(
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>,
  storeName = "projects",
): Promise<T> {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode),
        req = fn(tx.objectStore(storeName));
      let result: T;
      req.onsuccess = () => (result = req.result);
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
export async function saveRecovery(raw: string) {
  parseDocument(raw);
  await transaction("readwrite", (s) => s.put(raw, "current"), "recovery");
}
export async function loadRecovery(): Promise<Document | null> {
  const raw = await transaction(
    "readonly",
    (s) => s.get("current"),
    "recovery",
  );
  return typeof raw === "string" ? parseDocument(raw) : null;
}
// Separate opt-in source checkpoint; project recovery is not overwritten.
export async function writeSourceCheckpoint(value: unknown) {
  await transaction("readwrite", (s) => s.put(value, "svg-paste"), "recovery");
}
export async function readSourceCheckpoint(): Promise<unknown> {
  return transaction("readonly", (s) => s.get("svg-paste"), "recovery");
}
export async function deleteSourceCheckpoint() {
  await transaction("readwrite", (s) => s.delete("svg-paste"), "recovery");
}
export async function recentProjects(): Promise<ProjectRecord[]> {
  const records = await transaction("readonly", (s) => s.getAll());
  return (records as ProjectRecord[])
    .filter(
      (r) =>
        r && typeof r.name === "string" && Number.isFinite(r.time) && r.doc,
    )
    .sort((a, b) => b.time - a.time)
    .slice(0, 12);
}
export async function archiveProject(doc: Document): Promise<void> {
  const raw = JSON.stringify(doc);
  parseDocument(raw);
  await transaction("readwrite", (s) =>
    s.put({
      id: doc.id,
      name: doc.name,
      time: Date.now(),
      doc,
      bytes: raw.length,
    }),
  );
  let size = 0;
  const records = (await transaction("readonly", (s) =>
    s.getAll(),
  )) as ProjectRecord[];
  for (const [i, r] of records.sort((a, b) => b.time - a.time).entries()) {
    size += r.bytes;
    if (i >= 12 || size > 64_000_000)
      await transaction("readwrite", (s) => s.delete(r.id));
  }
}
export async function removeProject(id: string) {
  await transaction("readwrite", (s) => s.delete(id));
}
export type Asset = {
  id: string;
  name: string;
  objects: Shape[];
  created: number;
};
export type Token = {
  id: string;
  name: string;
  fill: Paint;
  stroke: string;
  strokeWidth: number;
  typography?: Typography;
  fontSize: number;
};
const assetKey = "svg-studio.asset-library.v1";
export type Library = { assets: Asset[]; tokens: Token[] };
export function library(): Library {
  try {
    const v = JSON.parse(localStorage.getItem(assetKey) || "{}");
    return {
      assets: Array.isArray(v.assets) ? v.assets.slice(0, 100) : [],
      tokens: Array.isArray(v.tokens) ? v.tokens.slice(0, 300) : [],
    };
  } catch {
    return { assets: [], tokens: [] };
  }
}
export function saveLibrary(value: Library) {
  const raw = JSON.stringify(value);
  if (raw.length > 4_000_000) throw Error("Local asset library exceeds 4 MB");
  localStorage.setItem(assetKey, raw);
}
export function createAsset(name: string, objects: Shape[]): Asset {
  if (!objects.length) throw Error("Select at least one layer");
  if (objects.length > 300) throw Error("Asset layer limit exceeded");
  const x = Math.min(...objects.map((s) => s.x)),
    y = Math.min(...objects.map((s) => s.y));
  return {
    id: uid(),
    name: name.trim().slice(0, 200) || "Untitled asset",
    created: Date.now(),
    objects: objects.map(({ component: _, ...s }) => ({
      ...s,
      x: s.x - x,
      y: s.y - y,
    })),
  };
}
export function instantiateAsset(asset: Asset, x: number, y: number): Shape[] {
  const d = newDocument();
  activeBoard(d).objects = asset.objects;
  const verified = parseDocument(JSON.stringify(d)).boards[0].objects;
  const groups = new Map<string, string>(),
    group = { id: uid(), name: asset.name.slice(0, 200) };
  return verified.map((s) => ({
    ...s,
    id: uid(),
    x: s.x + x,
    y: s.y + y,
    locked: false,
    groupPath: [
      group,
      ...(s.groupPath ?? []).slice(0, 15).map((g) => {
        if (!groups.has(g.id)) groups.set(g.id, uid());
        return { ...g, id: groups.get(g.id)! };
      }),
    ],
  }));
}
export function styleToken(name: string, s: Shape): Token {
  return {
    id: uid(),
    name: name.trim().slice(0, 200) || "Style token",
    fill: s.fill,
    stroke: s.stroke,
    strokeWidth: s.strokeWidth,
    typography: s.typography,
    fontSize: s.fontSize,
  };
}
