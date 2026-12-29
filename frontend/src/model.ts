export type Point = {
  x: number;
  y: number;
  inX?: number;
  inY?: number;
  outX?: number;
  outY?: number;
};
export type Stop = { offset: number; color: string };
export type Paint =
  | { kind: "solid"; color: string }
  | { kind: "linear" | "radial"; stops: Stop[]; angle: number };
export type Kind =
  | "rect"
  | "ellipse"
  | "line"
  | "polygon"
  | "star"
  | "path"
  | "text";
export type Shape = {
  id: string;
  name: string;
  kind: Kind;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  opacity: number;
  fill: Paint;
  stroke: string;
  strokeWidth: number;
  hidden: boolean;
  locked: boolean;
  radius: number;
  points: Point[];
  closed: boolean;
  d: string;
  text: string;
  fontSize: number;
};
export type Keyframe = { time: number; value: number };
export type Track = {
  objectId: string;
  property: "x" | "y" | "rotation" | "opacity";
  keys: Keyframe[];
};
export type Board = {
  id: string;
  name: string;
  width: number;
  height: number;
  objects: Shape[];
};
export type Document = {
  version: 1;
  id: string;
  name: string;
  boards: Board[];
  activeBoard: string;
  duration: number;
  fps: number;
  tracks: Track[];
};
export const uid = () =>
  globalThis.crypto.randomUUID?.() ??
  Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)), (v) =>
    v.toString(16).padStart(2, "0"),
  ).join("");
export const solid = (color = "#8470ef"): Paint => ({ kind: "solid", color });
export function shape(
  kind: Kind,
  x: number,
  y: number,
  w: number,
  h: number,
): Shape {
  return {
    id: uid(),
    name: kind[0].toUpperCase() + kind.slice(1),
    kind,
    x,
    y,
    w,
    h,
    rotation: 0,
    opacity: 1,
    fill: solid(kind === "line" || kind === "path" ? "none" : "#8470ef"),
    stroke: kind === "line" || kind === "path" ? "#39304f" : "none",
    strokeWidth: 2,
    hidden: false,
    locked: false,
    radius: kind === "rect" ? 0 : 0,
    points: [],
    closed: false,
    d: "",
    text: "Type something",
    fontSize: 32,
  };
}
export function newDocument(): Document {
  const id = uid();
  return {
    version: 1,
    id: uid(),
    name: "Untitled design",
    activeBoard: id,
    boards: [{ id, name: "Artboard 1", width: 960, height: 640, objects: [] }],
    duration: 5,
    fps: 30,
    tracks: [],
  };
}
export const activeBoard = (d: Document) =>
  d.boards.find((b) => b.id === d.activeBoard)!;
export const replaceObjects = (d: Document, objects: Shape[]): Document => ({
  ...d,
  boards: d.boards.map((b) => (b.id === d.activeBoard ? { ...b, objects } : b)),
  tracks: d.tracks.filter(
    (t) =>
      d.boards.some(
        (b) =>
          b.id !== d.activeBoard && b.objects.some((s) => s.id === t.objectId),
      ) || objects.some((s) => s.id === t.objectId),
  ),
});
export function polygonPoints(w: number, h: number, count = 6, star = false) {
  const n = star ? count * 2 : count;
  return Array.from({ length: n }, (_, i) => {
    const a = (i * Math.PI * 2) / n - Math.PI / 2,
      r = star && i % 2 ? 0.45 : 1;
    return {
      x: w / 2 + ((Math.cos(a) * w) / 2) * r,
      y: h / 2 + ((Math.sin(a) * h) / 2) * r,
    };
  });
}
export function pathData(s: Shape) {
  if (s.d) return s.d;
  if (!s.points.length) return "";
  const segment = (a: Point, b: Point) =>
    a.outX !== undefined ||
    a.outY !== undefined ||
    b.inX !== undefined ||
    b.inY !== undefined
      ? "C" +
        (a.x + (a.outX ?? 0)) +
        " " +
        (a.y + (a.outY ?? 0)) +
        " " +
        (b.x + (b.inX ?? 0)) +
        " " +
        (b.y + (b.inY ?? 0)) +
        " " +
        b.x +
        " " +
        b.y
      : "L" + b.x + " " + b.y;
  let result = "M" + s.points[0].x + " " + s.points[0].y;
  for (let i = 1; i < s.points.length; i++)
    result += " " + segment(s.points[i - 1], s.points[i]);
  return (
    result +
    (s.closed
      ? " " + segment(s.points[s.points.length - 1], s.points[0]) + " Z"
      : "")
  );
}
export function pathFromPoints(points: Point[], closed = false): Shape {
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.y),
    x = Math.min(...xs),
    y = Math.min(...ys);
  return {
    ...shape(
      "path",
      x,
      y,
      Math.max(1, Math.max(...xs) - x),
      Math.max(1, Math.max(...ys) - y),
    ),
    points: points.map((p) => ({ ...p, x: p.x - x, y: p.y - y })),
    closed,
    fill: solid(closed ? "#8470ef" : "none"),
  };
}
export function resize(s: Shape, w: number, h: number): Shape {
  return {
    ...s,
    w,
    h,
    points: s.points.map((p) => ({
      ...p,
      x: (p.x * w) / Math.max(1, s.w),
      y: (p.y * h) / Math.max(1, s.h),
      ...(p.inX !== undefined
        ? {
            inX: (p.inX * w) / Math.max(1, s.w),
            inY: ((p.inY ?? 0) * h) / Math.max(1, s.h),
          }
        : {}),
      ...(p.outX !== undefined
        ? {
            outX: (p.outX * w) / Math.max(1, s.w),
            outY: ((p.outY ?? 0) * h) / Math.max(1, s.h),
          }
        : {}),
    })),
  };
}
export const clamp = (n: number, min: number, max: number) =>
  Math.max(min, Math.min(max, n));
export const validColor = (v: unknown): v is string =>
  typeof v === "string" && /^(?:none|#[0-9a-f]{6}|#[0-9a-f]{3})$/i.test(v);
const num = (n: unknown): n is number =>
  typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= 1e7;
const str = (x: unknown, n = 10000): x is string =>
  typeof x === "string" && x.length <= n;
const record = (x: unknown): x is Record<string, unknown> =>
  !!x && typeof x === "object" && !Array.isArray(x);
const kinds = ["rect", "ellipse", "line", "polygon", "star", "path", "text"];
export function parseDocument(raw: string): Document {
  if (raw.length > 20_000_000) throw Error("Project size exceeds limit");
  const d: unknown = JSON.parse(raw);
  if (
    !record(d) ||
    d.version !== 1 ||
    !str(d.id) ||
    !str(d.name) ||
    !str(d.activeBoard) ||
    !Array.isArray(d.boards) ||
    !d.boards.length ||
    d.boards.length > 100 ||
    !num(d.duration) ||
    d.duration <= 0 ||
    d.duration > 3600 ||
    !num(d.fps) ||
    d.fps < 1 ||
    d.fps > 120 ||
    !Array.isArray(d.tracks)
  )
    throw Error("Unsupported or invalid project schema");
  const ids = new Set<string>();
  const objects = new Set<string>();
  for (const b of d.boards) {
    if (
      !record(b) ||
      !str(b.id) ||
      ids.has(b.id) ||
      !str(b.name) ||
      !num(b.width) ||
      !num(b.height) ||
      b.width < 1 ||
      b.height < 1 ||
      b.width > 16384 ||
      b.height > 16384 ||
      !Array.isArray(b.objects) ||
      b.objects.length > 10000
    )
      throw Error("Invalid artboard");
    ids.add(b.id);
    for (const s of b.objects) {
      if (
        !record(s) ||
        !str(s.id) ||
        ids.has(s.id) ||
        !str(s.name) ||
        !kinds.includes(String(s.kind)) ||
        ![
          "x",
          "y",
          "w",
          "h",
          "rotation",
          "opacity",
          "radius",
          "strokeWidth",
          "fontSize",
        ].every((k) => num(s[k])) ||
        Number(s.w) < 1 ||
        Number(s.h) < 1 ||
        Number(s.opacity) < 0 ||
        Number(s.opacity) > 1 ||
        Number(s.strokeWidth) < 0 ||
        Number(s.fontSize) < 1 ||
        Number(s.radius) < 0 ||
        !validColor(s.stroke) ||
        !str(s.d, 200000) ||
        !/^[-+\d.eE,\sMmLlHhVvCcSsQqTtAaZz]*$/.test(s.d) ||
        !str(s.text) ||
        !["hidden", "locked", "closed"].every(
          (k) => typeof s[k] === "boolean",
        ) ||
        !Array.isArray(s.points) ||
        s.points.length > 20000 ||
        s.points.some(
          (p) =>
            !record(p) ||
            !num(p.x) ||
            !num(p.y) ||
            ["inX", "inY", "outX", "outY"].some(
              (k) => p[k] !== undefined && !num(p[k]),
            ),
        )
      )
        throw Error("Invalid object");
      const f = s.fill;
      if (
        !record(f) ||
        !(
          (f.kind === "solid" && validColor(f.color)) ||
          (["linear", "radial"].includes(String(f.kind)) &&
            num(f.angle) &&
            Array.isArray(f.stops) &&
            f.stops.length >= 2 &&
            f.stops.length <= 32 &&
            f.stops.every(
              (t) =>
                record(t) &&
                num(t.offset) &&
                t.offset >= 0 &&
                t.offset <= 1 &&
                validColor(t.color) &&
                t.color !== "none",
            ))
        )
      )
        throw Error("Invalid fill");
      ids.add(s.id);
      objects.add(s.id);
    }
  }
  if (!d.boards.some((b) => b.id === d.activeBoard))
    throw Error("Missing active artboard");
  for (const t of d.tracks) {
    if (
      !record(t) ||
      !str(t.objectId) ||
      !objects.has(t.objectId) ||
      !["x", "y", "rotation", "opacity"].includes(String(t.property)) ||
      !Array.isArray(t.keys) ||
      t.keys.length > 10000 ||
      t.keys.some(
        (k) =>
          !record(k) ||
          !num(k.time) ||
          k.time < 0 ||
          k.time > Number(d.duration) ||
          !num(k.value) ||
          (t.property === "opacity" && (k.value < 0 || k.value > 1)),
      )
    )
      throw Error("Invalid animation track");
  }
  return d as unknown as Document;
}
export function interpolated(s: Shape, tracks: Track[], time: number): Shape {
  let out = { ...s };
  for (const t of tracks.filter((t) => t.objectId === s.id)) {
    const keys = [...t.keys].sort((a, b) => a.time - b.time);
    if (!keys.length) continue;
    const a = keys.findLast((k) => k.time <= time) ?? keys[0];
    const b = keys.find((k) => k.time >= time) ?? keys[keys.length - 1];
    out[t.property] =
      a.time === b.time
        ? a.value
        : a.value +
          (b.value - a.value) *
            clamp((time - a.time) / (b.time - a.time), 0, 1);
  }
  return out;
}
export function setKey(
  d: Document,
  s: Shape,
  property: Track["property"],
  time: number,
): Document {
  const old = d.tracks.find(
    (t) => t.objectId === s.id && t.property === property,
  );
  const keys = [
    ...(old?.keys ?? []).filter((k) => k.time !== time),
    { time, value: s[property] },
  ].sort((a, b) => a.time - b.time);
  return {
    ...d,
    tracks: [
      ...d.tracks.filter((t) => t !== old),
      { objectId: s.id, property, keys },
    ],
  };
}
