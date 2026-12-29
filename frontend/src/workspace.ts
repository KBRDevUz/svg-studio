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
export type Preferences = {
  theme: "dark" | "light";
  renderer: "svg" | "canvas" | "gpu" | "webgpu";
  grid: boolean;
  snap: boolean;
  leftWidth: number;
  rightWidth: number;
  timeline: boolean;
};
export const defaultPreferences: Preferences = {
  theme: "dark",
  renderer: "svg",
  grid: false,
  snap: false,
  leftWidth: 224,
  rightWidth: 286,
  timeline: true,
};
const preferencesKey = "svg-studio.preferences.v1";
export function preferences(): Preferences {
  try {
    const p = JSON.parse(localStorage.getItem(preferencesKey) ?? "{}");
    return {
      theme: p.theme === "light" ? "light" : "dark",
      renderer:
        p.renderer === "webgpu"
          ? "webgpu"
          : p.renderer === "gpu"
            ? "gpu"
            : p.renderer === "canvas"
              ? "canvas"
              : "svg",
      grid: p.grid === true,
      snap: p.snap === true,
      leftWidth: Number.isFinite(p.leftWidth)
        ? Math.max(160, Math.min(380, p.leftWidth))
        : 224,
      rightWidth: Number.isFinite(p.rightWidth)
        ? Math.max(220, Math.min(430, p.rightWidth))
        : 286,
      timeline: p.timeline !== false,
    };
  } catch {
    return defaultPreferences;
  }
}
export function savePreferences(p: Preferences) {
  try {
    localStorage.setItem(preferencesKey, JSON.stringify(p));
  } catch {}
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
