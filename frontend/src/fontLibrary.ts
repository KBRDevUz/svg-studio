/** Local, offline font library. Fonts are never uploaded. A unique safe family alias
 * makes document references deterministic and prevents CSS injection. */
export type StudioFont = {
  id: string;
  family: string;
  filename: string;
  bytes: ArrayBuffer;
  mime: string;
  embed: boolean;
};
const DB = "svg-studio-fonts-v1";
const MAX_BYTES = 20 * 1024 * 1024;
const MAX_FONTS = 50;
const formats: Record<string, string> = {
  ttf: "font/ttf",
  otf: "font/otf",
  woff: "font/woff",
  woff2: "font/woff2",
};
const installed = new Map<
  string,
  { record: StudioFont; face: FontFace; uri: string }
>();
// New consent is not effective until storage confirms the write. Revocation
// blocks new SVG embedding immediately, including while the write is pending.
const pendingRevocations = new Set<string>();
let opening: Promise<IDBDatabase> | undefined;
let ready: Promise<void> | undefined;
const listeners = new Set<() => void>();
let snapshot: StudioFont[] = [];
function publish() {
  snapshot = [...installed.values()]
    .map((v) => v.record)
    .sort((a, b) => a.family.localeCompare(b.family));
  listeners.forEach((fn) => fn());
}
export const subscribeFonts = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
export const fontSnapshot = () => snapshot;
function db(): Promise<IDBDatabase> {
  return (opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore("fonts", { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch((e) => {
    opening = undefined;
    throw e;
  }) as Promise<IDBDatabase>);
}
async function transact<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const database = await db();
  return new Promise((resolve, reject) => {
    const tx = database.transaction("fonts", mode);
    const request = action(tx.objectStore("fonts"));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = tx.onerror = () =>
      reject(tx.error ?? new Error("Font storage failed"));
  });
}
function dataUri(record: StudioFont): string {
  const data = new Uint8Array(record.bytes);
  let binary = "";
  for (let i = 0; i < data.length; i += 8192)
    binary += String.fromCharCode(...data.subarray(i, i + 8192));
  return "data:" + record.mime + ";base64," + btoa(binary);
}
function valid(record: StudioFont) {
  return (
    record &&
    /^StudioFont_[a-f0-9]{12}$/u.test(record.family) &&
    /^[a-f0-9]{64}$/.test(record.id) &&
    Object.values(formats).includes(record.mime) &&
    record.bytes instanceof ArrayBuffer &&
    record.bytes.byteLength > 0 &&
    record.bytes.byteLength <= MAX_BYTES
  );
}
async function register(record: StudioFont) {
  if (!valid(record)) throw Error("Invalid font record");
  const face = new FontFace(record.family, record.bytes);
  await face.load();
  return { record, face, uri: dataUri(record) };
}
export function loadFonts() {
  if (typeof indexedDB === "undefined" || typeof FontFace === "undefined")
    return Promise.resolve();
  return (ready ??= (async () => {
    const records = (await transact("readonly", (s) =>
      s.getAll(),
    )) as StudioFont[];
    for (const record of records.slice(0, MAX_FONTS)) {
      try {
        const item = await register(record);
        document.fonts.add(item.face);
        installed.set(record.id, item);
      } catch {
        /* Ignore corrupt font files. */
      }
    }
    publish();
  })().catch((e) => {
    ready = undefined;
    throw e;
  }));
}
export async function importFont(file: File) {
  await loadFonts();
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!formats[ext] || file.size <= 0 || file.size > MAX_BYTES)
    throw Error("Choose a TTF, OTF, WOFF or WOFF2 font (max 20 MB).");
  const bytes = await file.arrayBuffer();
  const sig = [...new Uint8Array(bytes.slice(0, 4))]
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("");
  if (
    !["00010000", "4f54544f", "74727565", "774f4646", "774f4632"].includes(sig)
  )
    throw Error("The file does not contain a supported font.");
  const id = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("");
  if (installed.has(id)) return installed.get(id)!.record;
  if (installed.size >= MAX_FONTS)
    throw Error("Font library limit reached (50 fonts).");
  const record: StudioFont = {
    id,
    family: "StudioFont_" + id.slice(0, 12),
    filename: file.name,
    bytes,
    mime: formats[ext],
    embed: false,
  };
  const item = await register(record); // Validate before persisting.
  await transact("readwrite", (s) => s.put(record));
  document.fonts.add(item.face);
  installed.set(id, item);
  publish();
  return record;
}
export async function setFontEmbedding(id: string, embed: boolean) {
  const item = installed.get(id);
  if (!item) return;
  const record = { ...item.record, embed };
  if (!embed) pendingRevocations.add(id);
  try {
    await transact("readwrite", (s) => s.put(record));
    installed.set(id, { ...item, record });
    publish();
  } finally {
    pendingRevocations.delete(id);
  }
}
export async function removeFont(id: string) {
  const item = installed.get(id);
  if (!item) return;
  await transact("readwrite", (s) => s.delete(id));
  document.fonts.delete(item.face);
  installed.delete(id);
  publish();
}
/** Only used fonts are embedded; SVG redistribution requires explicit opt-in.
 * PNG rasterization can use local fonts without publishing the font file. */
export function fontCss(families: Set<string>, localRaster = false) {
  return [...installed.values()]
    .filter(
      (v) =>
        families.has(v.record.family) &&
        (localRaster ||
          (v.record.embed && !pendingRevocations.has(v.record.id))),
    )
    .map(
      (v) =>
        `@font-face{font-family:"${v.record.family}";src:url("${v.uri}");}`,
    )
    .join("");
}

/** Accept the narrow syntax generated above on SVG re-import, but never activate
 * or install fonts from untrusted SVG markup. All other style elements are rejected. */
export function isStudioFontCss(css: string) {
  if (!css || css.length > 5_000_000) return false;
  const rule =
    /@font-face\{font-family:"StudioFont_[a-f0-9]{12}";src:url\("data:font\/(?:ttf|otf|woff|woff2);base64,[A-Za-z0-9+/]+={0,2}"\);\}/gy;
  let end = 0;
  for (let m = rule.exec(css); m; m = rule.exec(css)) end = rule.lastIndex;
  return end === css.length;
}
