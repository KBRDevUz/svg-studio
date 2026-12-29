import { Shape, Point, pathData } from "./model";
import { worldPoint } from "./geometry";
import { toEditablePath, reversePath } from "./pathEditing";
import { parseSvgPath } from "./svgPath";
import { flattenPath } from "./curveMath";
import { styledSpans } from "./richText";
import { textLayout } from "./renderStyle";

function mapPoint(p: Point, fn: (p: Point) => Point): Point {
  const a = fn(p),
    result: Point = { x: a.x, y: a.y };
  for (const k of ["in", "out"] as const) {
    const x = p[k === "in" ? "inX" : "outX"],
      y = p[k === "in" ? "inY" : "outY"];
    if (x !== undefined || y !== undefined) {
      const b = fn({ x: p.x + (x ?? 0), y: p.y + (y ?? 0) });
      if (k === "in") {
        result.inX = b.x - a.x;
        result.inY = b.y - a.y;
      } else {
        result.outX = b.x - a.x;
        result.outY = b.y - a.y;
      }
    }
  }
  return result;
}
function contour(s: Shape) {
  if (s.kind === "image" || s.kind === "text" || s.regions?.length)
    throw Error("Text needs a single vector path");
  if (s.d) {
    const paths = parseSvgPath(s.d);
    if (paths.length !== 1) throw Error("Choose a single contour");
    return paths[0];
  }
  const p = toEditablePath(s);
  if (p.points.length < 2)
    throw Error("Choose a path with at least two points");
  return { points: p.points, closed: p.closed };
}
export function attachTextPath(text: Shape, source: Shape): Shape {
  if (text.kind !== "text" || text.clipRegions || text.alphaMasks?.length)
    throw Error("Choose unclipped text and one vector path");
  const path = contour(source),
    points = path.points.map((p) => mapPoint(p, (v) => worldPoint(source, v)));
  const bounds = points.flatMap((p) => [
    p,
    { x: p.x + (p.inX ?? 0), y: p.y + (p.inY ?? 0) },
    { x: p.x + (p.outX ?? 0), y: p.y + (p.outY ?? 0) },
  ]);
  const pad =
    Math.max(
      10,
      text.fontSize,
      ...(text.textRuns ?? []).map((r) => r.fontSize),
    ) * 1.6;
  const x = Math.min(...bounds.map((p) => p.x)) - pad,
    y = Math.min(...bounds.map((p) => p.y)) - pad,
    w = Math.max(1, Math.max(...bounds.map((p) => p.x)) - x + pad),
    h = Math.max(1, Math.max(...bounds.map((p) => p.y)) - y + pad);
  const d = pathData({
    ...text,
    kind: "path",
    d: "",
    regions: undefined,
    points: points.map((p) =>
      mapPoint(p, (v) => ({ x: (v.x - x) / w, y: (v.y - y) / h })),
    ),
    closed: path.closed,
  });
  return {
    ...text,
    x,
    y,
    w,
    h,
    rotation: 0,
    appearance: { ...text.appearance, flipX: false, flipY: false },
    textPath: { d, offset: 0, reverse: false },
  };
}
export function scaledTextPath(s: Shape) {
  if (!s.textPath) return "";
  const paths = parseSvgPath(s.textPath.d);
  return paths
    .map((p) => {
      let path: Shape = {
        ...s,
        kind: "path",
        d: "",
        regions: undefined,
        points: p.points.map((p) =>
          mapPoint(p, (v) => ({ x: v.x * s.w, y: v.y * s.h })),
        ),
        closed: p.closed,
      };
      if (s.textPath?.reverse) path = reversePath(path);
      return pathData(path);
    })
    .join(" ");
}
export function normalizeTextPath(d: string, w: number, h: number) {
  const paths = parseSvgPath(d);
  if (paths.length !== 1 || paths[0].points.length < 2)
    throw Error("Text path requires one contour");
  const p = paths[0];
  // pathData only uses path-specific fields.
  return pathData({
    kind: "path",
    d: "",
    points: p.points.map((p) =>
      mapPoint(p, (v) => ({ x: v.x / w, y: v.y / h })),
    ),
    closed: p.closed,
  } as Shape);
}
export const textPathId = (id: string) =>
  "text-path-" + id.replace(/[^a-zA-Z0-9_-]/g, "_");
export type PathSample = { x: number; y: number; angle: number };
const layouts = new WeakMap<
  Shape,
  { points: Point[]; lengths: number[]; total: number }
>();
export function pathLayout(s: Shape) {
  let cached = layouts.get(s);
  if (cached) return cached;
  const p = parseSvgPath(scaledTextPath(s))[0];
  if (!p) return { points: [], lengths: [], total: 0 };
  const points = flattenPath(p.points, p.closed, 0.2),
    lengths = [0];
  for (let i = 1; i < points.length; i++)
    lengths.push(
      lengths[i - 1] +
        Math.hypot(
          points[i].x - points[i - 1].x,
          points[i].y - points[i - 1].y,
        ),
    );
  cached = { points, lengths, total: lengths.at(-1) ?? 0 };
  layouts.set(s, cached);
  return cached;
}
export function sampleTextPath(
  layout: ReturnType<typeof pathLayout>,
  distance: number,
): PathSample | null {
  const { points, lengths, total } = layout;
  if (distance < 0 || distance > total || points.length < 2 || !total)
    return null;
  let lo = 1,
    hi = lengths.length - 1;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (lengths[m] < distance) lo = m + 1;
    else hi = m;
  }
  let i = lo;
  while (i < lengths.length - 1 && lengths[i] === lengths[i - 1]) i++;
  const a = points[i - 1],
    b = points[i],
    len = lengths[i] - lengths[i - 1];
  if (!len) return null;
  const t = (distance - lengths[i - 1]) / len;
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    angle: Math.atan2(b.y - a.y, b.x - a.x),
  };
}
// Canvas uses grapheme placement on an adaptively flattened path. SVG uses
// native textPath shaping; complex script/kerning parity is not guaranteed.
export function drawCanvasTextPath(c: CanvasRenderingContext2D, s: Shape) {
  const layout = pathLayout(s);
  if (!layout.total || !s.textPath) return;
  const spans = styledSpans(s),
    t = textLayout(s),
    seg = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  const font = (r: (typeof spans)[number]) => {
    c.font =
      (r.italic ? "italic " : "") +
      r.weight +
      " " +
      r.fontSize +
      "px " +
      r.family;
    if ("letterSpacing" in c) c.letterSpacing = "0px";
  };
  const glyphs = spans.flatMap((r) => {
    font(r);
    return Array.from(
      seg.segment(r.text.replace(/\r?\n/g, " ")),
      ({ segment }) => ({
        text: segment,
        r,
        width: Math.max(0, c.measureText(segment).width + r.letterSpacing),
      }),
    );
  });
  const total = glyphs.reduce((sum, g) => sum + g.width, 0);
  let distance =
    s.textPath.offset * layout.total -
    (t.align === "center" ? total / 2 : t.align === "right" ? total : 0);
  c.textAlign = "center";
  c.textBaseline = "alphabetic";
  for (const g of glyphs) {
    const p = sampleTextPath(layout, distance + g.width / 2);
    distance += g.width;
    if (!p) continue;
    const r = g.r;
    c.save();
    c.translate(p.x, p.y);
    c.rotate(p.angle);
    font(r);
    if (r.color !== "none") {
      c.fillStyle = r.color;
      c.globalAlpha = s.opacity * r.opacity;
      c.fillText(g.text, 0, 0);
      if (r.underline)
        c.fillRect(
          -g.width / 2,
          r.fontSize * 0.1,
          g.width,
          Math.max(1, r.fontSize * 0.06),
        );
      if (r.strike)
        c.fillRect(
          -g.width / 2,
          -r.fontSize * 0.3,
          g.width,
          Math.max(1, r.fontSize * 0.06),
        );
    }
    if (s.stroke !== "none" && s.strokeWidth) {
      c.strokeStyle = s.stroke;
      c.globalAlpha = s.opacity * (s.appearance?.strokeOpacity ?? 1);
      c.strokeText(g.text, 0, 0);
    }
    c.restore();
  }
}
