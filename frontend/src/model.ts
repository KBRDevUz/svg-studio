import {
  animationIndex,
  sampleKeys,
  normalizeKeys,
  snapTime,
  clampAnimatedValue,
} from "./timelineMath";
import { parseSvgPath, type Subpath } from "./svgPath";
import { validateRasterStack, type RasterStackData } from "./rasterStack";
import { easings, type Easing, type Bezier } from "./easing";
import { isBrushStroke, type BrushStroke } from "./brushTypes";
export type Point = {
  x: number;
  y: number;
  inX?: number;
  inY?: number;
  outX?: number;
  outY?: number;
};
export type Stop = { offset: number; color: string; opacity?: number };
export type GradientGeometry = { from: [number, number]; to: [number, number] };
export const blendModes = [
  "normal",
  "multiply",
  "screen",
  "overlay",
  "darken",
  "lighten",
  "color-dodge",
  "color-burn",
  "hard-light",
  "soft-light",
  "difference",
  "exclusion",
  "hue",
  "saturation",
  "color",
  "luminosity",
] as const;
export type Appearance = {
  fillOpacity?: number;
  strokeOpacity?: number;
  blend?: (typeof blendModes)[number];
  cap?: "butt" | "round" | "square";
  join?: "miter" | "round" | "bevel";
  dash?: number[];
  shadow?: {
    x: number;
    y: number;
    blur: number;
    color: string;
    opacity: number;
  };
  blur?: number;
  colorEffect?: "grayscale" | "sepia" | "invert";
  flipX?: boolean;
  flipY?: boolean;
};
export type Typography = {
  family: string;
  weight: number;
  italic: boolean;
  align: "left" | "center" | "right";
  lineHeight: number;
  letterSpacing: number;
  underline: boolean;
  strike: boolean;
};
export const defaultTypography: Typography = {
  family: "sans-serif",
  weight: 400,
  italic: false,
  align: "left",
  lineHeight: 1.2,
  letterSpacing: 0,
  underline: false,
  strike: false,
};
export type TextRun = {
  start: number;
  end: number;
  family: string;
  fontSize: number;
  weight: number;
  italic: boolean;
  color: string;
  opacity: number;
  letterSpacing: number;
  underline: boolean;
  strike: boolean;
};
export type Paint =
  | { kind: "solid"; color: string }
  | {
      kind: "linear" | "radial";
      stops: Stop[];
      angle: number;
      geometry?: GradientGeometry;
    };
export type AlphaMask = {
  matrix: [number, number, number, number, number, number];
  width: number;
  height: number;
  opacity: number;
} & (
  | { kind: "path"; path: string; fill: Paint; evenOdd: boolean }
  | { kind: "image"; imageData: string }
);
export type Kind =
  | "rect"
  | "ellipse"
  | "line"
  | "polygon"
  | "star"
  | "path"
  | "text"
  | "image";
export const componentOverrideKeys = [
  "name",
  "x",
  "y",
  "w",
  "h",
  "rotation",
  "opacity",
  "fill",
  "stroke",
  "strokeWidth",
  "hidden",
  "locked",
  "radius",
  "points",
  "closed",
  "d",
  "text",
  "fontSize",
  "regions",
  "clipRegions",
  "alphaMasks",
  "evenOdd",
  "brush",
  "imageData",
  "rasterStack",
  "appearance",
  "typography",
  "textRuns",
  "textPath",
  "sketchStyle",
] as const;
export type ComponentOverride = (typeof componentOverrideKeys)[number];
export type ComponentLink = {
  componentId: string;
  variantId: string;
  instanceId: string;
  nodeId: string;
  x: number;
  y: number;
  w: number;
  h: number;
  overrides: ComponentOverride[];
};
export const constraintModes = [
  "scale",
  "start",
  "end",
  "center",
  "stretch",
] as const;
export type ConstraintMode = (typeof constraintModes)[number];
export type ComponentConstraint = {
  horizontal: ConstraintMode;
  vertical: ConstraintMode;
};
export type ComponentVariant = {
  id: string;
  name: string;
  width: number;
  height: number;
  objects: Shape[];
  constraints?: Record<string, ComponentConstraint>;
};
export type ComponentDefinition = {
  id: string;
  name: string;
  variants: ComponentVariant[];
};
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
  regions?: [number, number][][][];
  clipRegions?: [number, number][][][];
  alphaMasks?: AlphaMask[];
  groupPath?: { id: string; name: string }[];
  evenOdd?: boolean;
  brush?: BrushStroke;
  imageData?: string;
  rasterStack?: RasterStackData;
  appearance?: Appearance;
  typography?: Typography;
  textRuns?: TextRun[];
  textPath?: { d: string; offset: number; reverse: boolean };
  sketchStyle?: { id: string; name: string };
  component?: ComponentLink;
};
export type Keyframe = {
  time: number;
  value: number;
  easing?: Easing;
  bezier?: Bezier;
};
export const animatedProperties = [
  "x",
  "y",
  "w",
  "h",
  "rotation",
  "opacity",
  "strokeWidth",
  "radius",
  "fontSize",
] as const;
export type AnimatedProperty = (typeof animatedProperties)[number];
export type Track = {
  objectId: string;
  property: AnimatedProperty;
  keys: Keyframe[];
};
export type Board = {
  id: string;
  name: string;
  width: number;
  height: number;
  objects: Shape[];
  background?: string;
  backgroundOpacity?: number;
  pageName?: string;
  pageId?: string;
  pageX?: number;
  pageY?: number;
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
  markers?: { id: string; time: number; label: string }[];
  workArea?: [number, number];
  components?: ComponentDefinition[];
  svgScript?: string; // Inert source; only included by explicit interactive export.
  repeatCount?: number; // Total playback cycles; 0 is infinite, undefined is legacy default.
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
export function replaceObjects(d: Document, objects: Shape[]): Document {
  const ids = new Set(objects.map((s) => s.id));
  for (const board of d.boards)
    if (board.id !== d.activeBoard)
      for (const s of board.objects) ids.add(s.id);
  const tracks = d.tracks.filter((t) => ids.has(t.objectId));
  return {
    ...d,
    boards: d.boards.map((b) =>
      b.id === d.activeBoard ? { ...b, objects } : b,
    ),
    tracks: tracks.length === d.tracks.length ? d.tracks : tracks,
  };
}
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
  if (s.regions?.length)
    return s.regions
      .flatMap((p) =>
        p.map(
          (r) =>
            r.map(([x, y], i) => (i ? "L" : "M") + x + " " + y).join(" ") +
            " Z",
        ),
      )
      .join(" ");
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
  if (s.w === w && s.h === h) return { ...s };
  const sx = w / (s.w || 1),
    sy = h / (s.h || 1);
  const raw = s.d ? scaledMotionPath(s, w, h) : s.d;
  if (s.d && raw === undefined) return { ...s };
  const scalePoint = (p: Point): Point => ({
    ...p,
    x: p.x * sx,
    y: p.y * sy,
    ...(p.inX !== undefined ? { inX: p.inX * sx } : {}),
    ...(p.inY !== undefined ? { inY: p.inY * sy } : {}),
    ...(p.outX !== undefined ? { outX: p.outX * sx } : {}),
    ...(p.outY !== undefined ? { outY: p.outY * sy } : {}),
  });
  return {
    ...s,
    w,
    h,
    ...(raw !== undefined ? { d: raw } : {}),
    ...(s.regions
      ? {
          regions: s.regions.map((p) =>
            p.map((r) =>
              r.map(([x, y]) => [x * sx, y * sy] as [number, number]),
            ),
          ),
        }
      : {}),
    points: s.points.map(scalePoint),
  };
}
export const clamp = (n: number, min: number, max: number) =>
  Math.max(min, Math.min(max, n));
export const validColor = (v: unknown): v is string =>
  typeof v === "string" && /^(?:none|#[0-9a-f]{6}|#[0-9a-f]{3})$/i.test(v);
const unit = (n: unknown): n is number =>
  typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1;
const num = (n: unknown): n is number =>
  typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= 1e7;
const str = (x: unknown, n = 10000): x is string =>
  typeof x === "string" && x.length <= n;
const record = (x: unknown): x is Record<string, unknown> =>
  !!x && typeof x === "object" && !Array.isArray(x);
const kinds = [
  "rect",
  "ellipse",
  "line",
  "polygon",
  "star",
  "path",
  "text",
  "image",
];
export function validPaint(f: unknown): f is Paint {
  return !(
    !record(f) ||
    !(
      (f.kind === "solid" && validColor(f.color)) ||
      (["linear", "radial"].includes(String(f.kind)) &&
        num(f.angle) &&
        (f.geometry === undefined ||
          (record(f.geometry) &&
            [f.geometry.from, f.geometry.to].every(
              (p) =>
                Array.isArray(p) &&
                p.length === 2 &&
                p.every((v) => num(v) && Math.abs(v) <= 100),
            ))) &&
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
            t.color !== "none" &&
            (t.opacity === undefined || unit(t.opacity)),
        ))
    )
  );
}
function validLocalPath(d: string, single = false) {
  try {
    const p = parseSvgPath(d);
    return (
      p.length > 0 &&
      (!single || p.length === 1) &&
      p.every((v) => v.points.length >= (single ? 2 : 1))
    );
  } catch {
    return false;
  }
}
function validMask(m: unknown): m is AlphaMask {
  return (
    record(m) &&
    num(m.width) &&
    m.width >= 1 &&
    num(m.height) &&
    m.height >= 1 &&
    unit(m.opacity) &&
    Array.isArray(m.matrix) &&
    m.matrix.length === 6 &&
    m.matrix.every(num) &&
    Math.abs(m.matrix[0] * m.matrix[3] - m.matrix[1] * m.matrix[2]) > 1e-14 &&
    ((m.kind === "path" &&
      typeof m.evenOdd === "boolean" &&
      str(m.path, 200000) &&
      m.path.length > 0 &&
      /^[-+\d.eE,\sMmLlHhVvCcSsQqTtAaZz]*$/.test(m.path) &&
      validPaint(m.fill) &&
      validLocalPath(m.path)) ||
      (m.kind === "image" &&
        typeof m.imageData === "string" &&
        m.imageData.length <= 5400000 &&
        /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/.test(
          m.imageData,
        )))
  );
}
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
  if (
    d.repeatCount !== undefined &&
    (!num(d.repeatCount) ||
      !Number.isInteger(d.repeatCount) ||
      Number(d.repeatCount) < 0 ||
      Number(d.repeatCount) > 65536)
  )
    throw Error("Invalid animation repeat count");
  if (
    d.svgScript !== undefined &&
    (typeof d.svgScript !== "string" ||
      d.svgScript.length > 64000 ||
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(d.svgScript))
  )
    throw Error("Invalid SVG JavaScript");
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
    if (
      (b.background !== undefined &&
        (!validColor(b.background) || b.background === "none")) ||
      (b.backgroundOpacity !== undefined && !unit(b.backgroundOpacity)) ||
      (b.pageName !== undefined && !str(b.pageName, 200)) ||
      (b.pageId !== undefined && !str(b.pageId, 200)) ||
      (b.pageX !== undefined && !num(b.pageX)) ||
      (b.pageY !== undefined && !num(b.pageY))
    )
      throw Error("Invalid board metadata");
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
      if (
        s.kind === "image" &&
        (typeof s.imageData !== "string" ||
          s.imageData.length > 5400000 ||
          !/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/.test(
            s.imageData,
          ))
      )
        throw Error("Invalid embedded image");
      if (
        s.rasterStack !== undefined &&
        (s.kind !== "image" || !validateRasterStack(s.rasterStack))
      )
        throw Error("Invalid raster layer stack");
      if (
        s.alphaMasks !== undefined &&
        (!Array.isArray(s.alphaMasks) ||
          s.alphaMasks.length > 4 ||
          !s.alphaMasks.every(validMask))
      )
        throw Error("Invalid alpha mask");
      if (s.textPath !== undefined) {
        const p = s.textPath;
        if (
          s.kind !== "text" ||
          !record(p) ||
          !str(p.d, 200000) ||
          !p.d.length ||
          !/^[-+\d.eE,\sMmLlHhVvCcSsQqTtAaZz]*$/.test(p.d) ||
          !unit(p.offset) ||
          typeof p.reverse !== "boolean" ||
          !validLocalPath(p.d, true)
        )
          throw Error("Invalid text path");
      }
      if (s.brush !== undefined && !isBrushStroke(s.brush))
        throw Error("Invalid brush stroke");
      if (s.evenOdd !== undefined && typeof s.evenOdd !== "boolean")
        throw Error("Invalid fill rule");
      if (
        s.groupPath !== undefined &&
        (!Array.isArray(s.groupPath) ||
          s.groupPath.length > 16 ||
          s.groupPath.some(
            (g) => !record(g) || !str(g.id, 200) || !str(g.name, 200),
          ) ||
          new Set(s.groupPath.map((g) => g.id)).size !== s.groupPath.length)
      )
        throw Error("Invalid group path");
      for (const region of [s.regions, s.clipRegions])
        if (region !== undefined) {
          if (!Array.isArray(region) || region.length > 1000)
            throw Error("Invalid compound region");
          let points = 0;
          for (const poly of region) {
            if (!Array.isArray(poly) || !poly.length || poly.length > 1000)
              throw Error("Invalid compound polygon");
            for (const ring of poly) {
              if (
                !Array.isArray(ring) ||
                ring.length < 4 ||
                ring.some(
                  (p) => !Array.isArray(p) || p.length !== 2 || !p.every(num),
                )
              )
                throw Error("Invalid compound ring");
              points += ring.length;
              if (points > 20000) throw Error("Compound path limit exceeded");
            }
          }
        }
      if (s.appearance !== undefined) {
        const a = s.appearance;
        if (
          !record(a) ||
          (["fillOpacity", "strokeOpacity"] as const).some(
            (k) => a[k] !== undefined && !unit(a[k]),
          ) ||
          (a.blend !== undefined &&
            !blendModes.includes(a.blend as (typeof blendModes)[number])) ||
          (a.cap !== undefined &&
            !["butt", "round", "square"].includes(String(a.cap))) ||
          (a.join !== undefined &&
            !["miter", "round", "bevel"].includes(String(a.join))) ||
          (a.dash !== undefined &&
            (!Array.isArray(a.dash) ||
              a.dash.length > 16 ||
              a.dash.some((n) => !num(n) || n < 0 || n > 10000))) ||
          (a.colorEffect !== undefined &&
            !["grayscale", "sepia", "invert"].includes(
              String(a.colorEffect),
            )) ||
          (a.blur !== undefined &&
            (!num(a.blur) || a.blur < 0 || a.blur > 500)) ||
          ["flipX", "flipY"].some(
            (k) => a[k] !== undefined && typeof a[k] !== "boolean",
          )
        )
          throw Error("Invalid appearance");
        if (a.shadow !== undefined) {
          const v = a.shadow;
          if (
            !record(v) ||
            !num(v.x) ||
            !num(v.y) ||
            Math.abs(v.x) > 10000 ||
            Math.abs(v.y) > 10000 ||
            !num(v.blur) ||
            v.blur < 0 ||
            v.blur > 500 ||
            !validColor(v.color) ||
            v.color === "none" ||
            !unit(v.opacity)
          )
            throw Error("Invalid shadow");
        }
      }
      if (s.typography !== undefined) {
        const t = s.typography;
        if (
          !record(t) ||
          !str(t.family, 200) ||
          !t.family.trim() ||
          !/^[-\p{L}\p{N} ., _]+$/u.test(t.family) ||
          !num(t.weight) ||
          t.weight < 100 ||
          t.weight > 900 ||
          !["left", "center", "right"].includes(String(t.align)) ||
          !num(t.lineHeight) ||
          t.lineHeight < 0.5 ||
          t.lineHeight > 5 ||
          !num(t.letterSpacing) ||
          Math.abs(t.letterSpacing) > 100 ||
          ["italic", "underline", "strike"].some(
            (k) => typeof t[k] !== "boolean",
          )
        )
          throw Error("Invalid typography");
      }
      if (
        s.sketchStyle !== undefined &&
        (!record(s.sketchStyle) ||
          !str(s.sketchStyle.id, 200) ||
          !str(s.sketchStyle.name, 200))
      )
        throw Error("Invalid Sketch style reference");
      if (s.textRuns !== undefined) {
        if (
          s.kind !== "text" ||
          !Array.isArray(s.textRuns) ||
          s.textRuns.length > 256
        )
          throw Error("Invalid text runs");
        let end = 0;
        for (const r of s.textRuns) {
          if (
            !record(r) ||
            !num(r.start) ||
            !num(r.end) ||
            !Number.isInteger(r.start) ||
            !Number.isInteger(r.end) ||
            r.start < end ||
            r.end <= r.start ||
            r.end > s.text.length ||
            !str(r.family, 200) ||
            !r.family.trim() ||
            !/^[-\p{L}\p{N} ., _]+$/u.test(r.family) ||
            !num(r.fontSize) ||
            r.fontSize < 1 ||
            r.fontSize > 1000 ||
            !num(r.weight) ||
            r.weight < 100 ||
            r.weight > 900 ||
            !validColor(r.color) ||
            !unit(r.opacity) ||
            !num(r.letterSpacing) ||
            Math.abs(r.letterSpacing) > 100 ||
            ["italic", "underline", "strike"].some(
              (k) => typeof r[k] !== "boolean",
            )
          )
            throw Error("Invalid text run");
          end = r.end;
        }
      }
      if (!validPaint(s.fill)) throw Error("Invalid fill");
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
      !animatedProperties.includes(t.property as AnimatedProperty) ||
      !Array.isArray(t.keys) ||
      t.keys.length > 10000 ||
      t.keys.some(
        (k) =>
          !record(k) ||
          !num(k.time) ||
          k.time < 0 ||
          k.time > Number(d.duration) ||
          !num(k.value) ||
          (t.property === "opacity" && (k.value < 0 || k.value > 1)) ||
          (["w", "h", "fontSize"].includes(String(t.property)) &&
            k.value < 1) ||
          (["radius", "strokeWidth"].includes(String(t.property)) &&
            k.value < 0) ||
          (k.easing !== undefined && !easings.includes(k.easing as Easing)) ||
          (k.bezier !== undefined &&
            (!Array.isArray(k.bezier) ||
              k.bezier.length !== 4 ||
              !k.bezier.every(num) ||
              k.bezier.some((v, i) =>
                i % 2 ? v < -1 || v > 2 : v < 0 || v > 1,
              ))),
      )
    )
      throw Error("Invalid animation track");
  }
  if (
    d.markers !== undefined &&
    (!Array.isArray(d.markers) ||
      d.markers.length > 1000 ||
      d.markers.some(
        (m) =>
          !record(m) ||
          !str(m.id, 200) ||
          !str(m.label, 200) ||
          !num(m.time) ||
          m.time < 0 ||
          m.time > Number(d.duration),
      ))
  )
    throw Error("Invalid timeline markers");
  if (
    d.workArea !== undefined &&
    (!Array.isArray(d.workArea) ||
      d.workArea.length !== 2 ||
      !d.workArea.every(num) ||
      d.workArea[0] < 0 ||
      d.workArea[1] <= d.workArea[0] ||
      d.workArea[1] > Number(d.duration))
  )
    throw Error("Invalid timeline work area");
  const definitions = new Map<string, Map<string, Set<string>>>();
  if (d.components !== undefined) {
    if (!Array.isArray(d.components) || d.components.length > 128)
      throw Error("Invalid component library");
    let count = 0;
    for (const c of d.components) {
      if (
        !record(c) ||
        !str(c.id, 200) ||
        definitions.has(c.id) ||
        !str(c.name, 200) ||
        !Array.isArray(c.variants) ||
        !c.variants.length ||
        c.variants.length > 32
      )
        throw Error("Invalid component");
      const variants = new Map<string, Set<string>>();
      definitions.set(c.id, variants);
      for (const v of c.variants) {
        if (
          !record(v) ||
          !str(v.id, 200) ||
          variants.has(v.id) ||
          !str(v.name, 200) ||
          !num(v.width) ||
          !num(v.height) ||
          v.width < 1 ||
          v.height < 1 ||
          v.width > 16384 ||
          v.height > 16384 ||
          !Array.isArray(v.objects) ||
          !v.objects.length ||
          v.objects.length > 512 ||
          v.objects.some((o) => !record(o) || o.component !== undefined)
        )
          throw Error("Invalid component variant");
        count += v.objects.length;
        if (count > 10000) throw Error("Component node budget exceeded");
        parseDocument(
          JSON.stringify({
            version: 1,
            id: "master",
            name: "Component",
            boards: [
              {
                id: "component-validation-board",
                name: "Master",
                width: v.width,
                height: v.height,
                objects: v.objects,
              },
            ],
            activeBoard: "component-validation-board",
            duration: 1,
            fps: 30,
            tracks: [],
          }),
        );
        if (
          v.constraints !== undefined &&
          (!record(v.constraints) ||
            Object.entries(v.constraints).some(
              ([id, c]) =>
                !(v.objects as Record<string, unknown>[]).some(
                  (o) => o.id === id,
                ) ||
                !record(c) ||
                !constraintModes.includes(c.horizontal as ConstraintMode) ||
                !constraintModes.includes(c.vertical as ConstraintMode),
            ))
        )
          throw Error("Invalid component constraints");
        variants.set(v.id, new Set(v.objects.map((o) => o.id)));
      }
    }
  }
  const instances = new Map<
    string,
    { signature: string; nodes: Set<string> }
  >();
  for (const b of d.boards)
    for (const s of b.objects) {
      const c = s.component;
      if (c === undefined) continue;
      if (
        !record(c) ||
        !["componentId", "variantId", "instanceId", "nodeId"].every((k) =>
          str(c[k], 200),
        ) ||
        ![c.x, c.y, c.w, c.h].every(num) ||
        Number(c.w) < 1 ||
        Number(c.h) < 1 ||
        Number(c.w) > 16384 ||
        Number(c.h) > 16384 ||
        !Array.isArray(c.overrides) ||
        c.overrides.some((k) => !componentOverrideKeys.includes(k)) ||
        new Set(c.overrides).size !== c.overrides.length ||
        !definitions
          .get(c.componentId as string)
          ?.get(c.variantId as string)
          ?.has(c.nodeId as string)
      )
        throw Error("Invalid component instance");
      const key = c.instanceId as string,
        signature = JSON.stringify([
          b.id,
          c.componentId,
          c.variantId,
          c.x,
          c.y,
          c.w,
          c.h,
        ]);
      const entry = instances.get(key) ?? {
        signature,
        nodes: new Set<string>(),
      };
      if (entry.signature !== signature || entry.nodes.has(c.nodeId as string))
        throw Error("Inconsistent component instance");
      entry.nodes.add(c.nodeId as string);
      instances.set(key, entry);
    }
  return d as unknown as Document;
}
const rawMotionPaths = new WeakMap<Shape, Subpath[] | null>();
function scaledMotionPath(s: Shape, w: number, h: number): string | undefined {
  if (!s.d || (w === s.w && h === s.h)) return s.d;
  let paths = rawMotionPaths.get(s);
  if (paths === undefined) {
    try {
      paths = parseSvgPath(s.d);
    } catch {
      paths = null;
    }
    rawMotionPaths.set(s, paths);
  }
  if (!paths?.length) return undefined;
  // Cache the parsed source, then scale each independent subpath once.
  const sx = w / (s.w || 1),
    sy = h / (s.h || 1),
    q = (n: number) => Math.round(n * 1e6) / 1e6;
  const d = paths
    .map((p) =>
      pathData({
        ...s,
        d: "",
        regions: undefined,
        closed: p.closed,
        points: p.points.map((v) => ({
          x: q(v.x * sx),
          y: q(v.y * sy),
          ...(v.inX !== undefined ? { inX: q(v.inX * sx) } : {}),
          ...(v.inY !== undefined ? { inY: q(v.inY * sy) } : {}),
          ...(v.outX !== undefined ? { outX: q(v.outX * sx) } : {}),
          ...(v.outY !== undefined ? { outY: q(v.outY * sy) } : {}),
        })),
      }),
    )
    .join(" ");
  return d.length <= 200000 && !/NaN|Infinity/.test(d) ? d : undefined;
}
export function interpolated(s: Shape, tracks: Track[], time: number): Shape {
  const properties = animationIndex(tracks).get(s.id);
  if (!properties) return s;
  const values: Partial<Shape> = {};
  let changed = false;
  for (const [property, keys] of properties) {
    const sampled = sampleKeys(keys, time);
    const value =
      sampled === undefined ? undefined : clampAnimatedValue(property, sampled);
    if (value === undefined || value === s[property]) continue;
    values[property] = value;
    changed = true;
  }
  if (!changed) return s;
  const w = values.w ?? s.w,
    h = values.h ?? s.h;
  const scaled = resize(s, w, h);
  if (s.d && (scaled.w !== w || scaled.h !== h)) {
    // Legacy/oversized raw path should not crash playback or change its center.
    delete values.w;
    delete values.h;
  }
  return {
    ...scaled,
    ...values,
    ...(values.fontSize !== undefined && s.textRuns?.length
      ? {
          textRuns: s.textRuns.map((run) => ({
            ...run,
            fontSize: clamp(
              (run.fontSize * values.fontSize!) / Math.max(1, s.fontSize),
              1,
              1e7,
            ),
          })),
        }
      : {}),
  };
}
export function setKey(
  d: Document,
  s: Shape,
  property: AnimatedProperty,
  time: number,
): Document {
  const at = snapTime(time, d.fps, d.duration);
  const value = clampAnimatedValue(property, s[property]);
  if (value === undefined) return d;
  const old = d.tracks.find(
    (t) => t.objectId === s.id && t.property === property,
  );
  if (old) {
    const previous = old.keys.find((k) => Math.abs(k.time - at) < 1e-8);
    return updateKey(d, s.id, property, previous?.time ?? -1, {
      ...previous,
      time: at,
      value,
      easing: previous?.easing ?? "linear",
    });
  }
  return {
    ...d,
    tracks: [
      ...d.tracks,
      {
        objectId: s.id,
        property,
        keys: [{ time: at, value, easing: "linear" }],
      },
    ],
  };
}
export function updateKey(
  d: Document,
  objectId: string,
  property: AnimatedProperty,
  originalTime: number,
  key: Keyframe,
): Document {
  const time =
    key.time === originalTime && key.time >= 0 && key.time <= d.duration
      ? key.time
      : snapTime(key.time, d.fps, d.duration);
  const value = clampAnimatedValue(property, key.value);
  if (value === undefined || !Number.isFinite(key.time)) return d;
  return {
    ...d,
    tracks: d.tracks.map((t) => {
      if (t.objectId !== objectId || t.property !== property) return t;
      // A move/duplicate must not silently erase another key. setKey still edits
      // an existing key explicitly by supplying its original time.
      if (
        t.keys.some(
          (k) => k.time !== originalTime && Math.abs(k.time - time) < 1e-8,
        )
      )
        return t;
      const keys = normalizeKeys([
        ...t.keys.filter(
          (k) => k.time !== originalTime && Math.abs(k.time - time) > 1e-8,
        ),
        { ...key, time, value },
      ]);
      return keys.length > 10000 ? t : { ...t, keys };
    }),
  };
}
