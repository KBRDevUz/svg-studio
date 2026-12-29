import { shape, solid, pathData, type Shape, type Point } from "./model";
import { vectorShapes, type Pixels } from "./rasterImport";
export type TraceOptions = {
  mode: "pixel" | "contour" | "smooth";
  resolution: number;
  colors: number;
  alpha: number;
  detail: number;
  smoothness: number;
  speckle: number;
  levels: number;
};
export const defaultTrace: TraceOptions = {
  mode: "smooth",
  resolution: 192,
  colors: 16,
  alpha: 128,
  detail: 0.35,
  smoothness: 0.55,
  speckle: 1,
  levels: 4,
};
type XY = { x: number; y: number };
type Bin = { r: number; g: number; b: number; count: number };
type PaletteGrid = {
  width: number;
  height: number;
  labels: Int16Array;
  palette: string[];
};
const limit = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));
const quant = (v: number) => Math.round(v * 1000) / 1000;
const hex = (v: number) => Math.round(v).toString(16).padStart(2, "0");
/** Area-sampled, alpha-weighted RGB and weighted median-cut palette. */
export function adaptiveGrid(p: Pixels, opts: TraceOptions): PaletteGrid {
  const scale = Math.min(
    1,
    Math.round(limit(opts.resolution, 16, 512)) / Math.max(p.width, p.height),
  );
  const width = Math.max(1, Math.round(p.width * scale)),
    height = Math.max(1, Math.round(p.height * scale));
  const sampled = new Uint8ClampedArray(width * height * 4),
    hist = new Map<number, Bin>();
  const alpha = limit(opts.alpha, 1, 255);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const x0 = Math.floor((x * p.width) / width),
        x1 = Math.max(x0 + 1, Math.floor(((x + 1) * p.width) / width));
      const y0 = Math.floor((y * p.height) / height),
        y1 = Math.max(y0 + 1, Math.floor(((y + 1) * p.height) / height));
      let r = 0,
        g = 0,
        b = 0,
        a = 0,
        n = 0;
      for (let yy = y0; yy < y1; yy++)
        for (let xx = x0; xx < x1; xx++) {
          const i = (yy * p.width + xx) * 4,
            k = p.data[i + 3];
          r += p.data[i] * k;
          g += p.data[i + 1] * k;
          b += p.data[i + 2] * k;
          a += k;
          n++;
        }
      if (!a || a / n < alpha) continue;
      const i = (y * width + x) * 4;
      sampled[i] = r / a;
      sampled[i + 1] = g / a;
      sampled[i + 2] = b / a;
      sampled[i + 3] = 255;
      const id =
        (sampled[i] >> 3) * 1024 +
        (sampled[i + 1] >> 3) * 32 +
        (sampled[i + 2] >> 3);
      const bin = hist.get(id) ?? { r: 0, g: 0, b: 0, count: 0 };
      bin.r += sampled[i];
      bin.g += sampled[i + 1];
      bin.b += sampled[i + 2];
      bin.count++;
      hist.set(id, bin);
    }
  const bins = [...hist.values()],
    labels = new Int16Array(width * height).fill(-1);
  if (!bins.length) return { width, height, labels, palette: [] };
  const boxes: Bin[][] = [bins];
  const channels = ["r", "g", "b"] as const;
  while (boxes.length < Math.round(limit(opts.colors, 2, 64))) {
    let choice = -1,
      best = 0,
      axis: (typeof channels)[number] = "r";
    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i];
      if (box.length < 2) continue;
      const min = [255, 255, 255],
        max = [0, 0, 0];
      let count = 0;
      for (const b of box) {
        count += b.count;
        for (let c = 0; c < 3; c++) {
          const v = b[channels[c]] / b.count;
          min[c] = Math.min(min[c], v);
          max[c] = Math.max(max[c], v);
        }
      }
      for (let c = 0; c < 3; c++) {
        const score = (max[c] - min[c]) * Math.sqrt(count);
        if (score > best) {
          choice = i;
          best = score;
          axis = channels[c];
        }
      }
    }
    if (choice < 0) break;
    const box = boxes[choice].sort(
      (a, b) => a[axis] / a.count - b[axis] / b.count,
    );
    const total = box.reduce((s, b) => s + b.count, 0);
    let split = 1,
      weight = box[0].count;
    while (split < box.length - 1 && weight < total / 2)
      weight += box[split++].count;
    boxes.splice(choice, 1, box.slice(0, split), box.slice(split));
  }
  const rgb = boxes.map((box) => {
    let r = 0,
      g = 0,
      b = 0,
      count = 0;
    for (const v of box) {
      r += v.r;
      g += v.g;
      b += v.b;
      count += v.count;
    }
    return [r / count, g / count, b / count];
  });
  const palette = rgb.map((c) => "#" + c.map(hex).join(""));
  for (let i = 0; i < labels.length; i++) {
    const at = i * 4;
    if (!sampled[at + 3]) continue;
    let best = Infinity,
      id = 0;
    for (let j = 0; j < rgb.length; j++) {
      const c = rgb[j],
        dist =
          (sampled[at] - c[0]) ** 2 +
          (sampled[at + 1] - c[1]) ** 2 +
          (sampled[at + 2] - c[2]) ** 2;
      if (dist < best) {
        id = j;
        best = dist;
      }
    }
    labels[i] = id;
  }
  return { width, height, labels, palette };
}
type Edge = { a: number; b: number; dir: number; used: boolean };
type Component = { color: number; rings: XY[][]; pixels: number };
export function ringArea(r: readonly XY[]) {
  let sum = 0;
  for (let i = 0; i < r.length; i++) {
    const a = r[i],
      b = r[(i + 1) % r.length];
    sum += a.x * b.y - a.y * b.x;
  }
  return sum / 2;
}
/** 4-connected components; directed cell boundaries have filled pixels on the right.
 * Right-turn preference separates diagonal contacts; inner boundaries are reversed.
 */
export function contourComponents(
  grid: PaletteGrid,
  minPixels = 1,
): Component[] {
  const { width: w, height: h, labels } = grid,
    visited = new Uint8Array(labels.length),
    queue = new Int32Array(labels.length),
    stride = w + 1;
  const result: Component[] = [];
  const labelAt = (x: number, y: number) =>
    x < 0 || y < 0 || x >= w || y >= h ? -1 : labels[y * w + x];
  for (let seed = 0; seed < labels.length; seed++) {
    const color = labels[seed];
    if (visited[seed] || color < 0) continue;
    let head = 0,
      tail = 1;
    queue[0] = seed;
    visited[seed] = 1;
    while (head < tail) {
      const i = queue[head++],
        x = i % w,
        y = Math.floor(i / w);
      for (const j of [
        x > 0 ? i - 1 : -1,
        x < w - 1 ? i + 1 : -1,
        y > 0 ? i - w : -1,
        y < h - 1 ? i + w : -1,
      ]) {
        if (j >= 0 && !visited[j] && labels[j] === color) {
          visited[j] = 1;
          queue[tail++] = j;
        }
      }
    }
    if (tail < minPixels) continue;
    const edges: Edge[] = [],
      out = new Map<number, Edge[]>();
    function add(a: number, b: number, dir: number) {
      const edge = { a, b, dir, used: false };
      edges.push(edge);
      const list = out.get(a);
      if (list) list.push(edge);
      else out.set(a, [edge]);
    }
    for (let j = 0; j < tail; j++) {
      const i = queue[j],
        x = i % w,
        y = Math.floor(i / w),
        a = y * stride + x;
      if (labelAt(x, y - 1) !== color) add(a, a + 1, 0);
      if (labelAt(x + 1, y) !== color) add(a + 1, a + 1 + stride, 1);
      if (labelAt(x, y + 1) !== color) add(a + 1 + stride, a + stride, 2);
      if (labelAt(x - 1, y) !== color) add(a + stride, a, 3);
    }
    const rings: XY[][] = [];
    for (const start of edges) {
      if (start.used) continue;
      let e: Edge = start;
      const ring: XY[] = [];
      let closed = false;
      for (let count = 0; count <= edges.length; count++) {
        e.used = true;
        ring.push({ x: e.a % stride, y: Math.floor(e.a / stride) });
        if (e.b === start.a) {
          closed = true;
          break;
        }
        const candidates = (out.get(e.b) ?? []).filter((v) => !v.used);
        const next = [1, 0, 3, 2]
          .map((turn) => candidates.find((v) => v.dir === (e.dir + turn) % 4))
          .find(Boolean);
        if (!next) break;
        e = next;
      }
      if (!closed) throw Error("Could not close color contour");
      // Remove collinear consecutive vertices while retaining exact corners.
      const reduced = ring.filter((p, i) => {
        const a = ring[(i + ring.length - 1) % ring.length],
          b = ring[(i + 1) % ring.length];
        return (p.x - a.x) * (b.y - p.y) !== (p.y - a.y) * (b.x - p.x);
      });
      if (reduced.length >= 3) rings.push(reduced);
    }
    if (rings.length) {
      result.push({ color, rings, pixels: tail });
      if (result.length > 4000)
        throw Error(
          "Trace exceeds 4,000 connected shapes; increase speckle removal or reduce detail",
        );
    }
  }
  return result;
}
function distance2(p: XY, a: XY, b: XY) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    t = limit(
      ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1),
      0,
      1,
    );
  return (p.x - a.x - t * dx) ** 2 + (p.y - a.y - t * dy) ** 2;
}
function simplifyOpen(points: XY[], epsilon: number): XY[] {
  if (points.length <= 2 || epsilon <= 0) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    let max = epsilon * epsilon,
      index = -1;
    for (let i = a + 1; i < b; i++) {
      const d = distance2(points[i], points[a], points[b]);
      if (d > max) {
        index = i;
        max = d;
      }
    }
    if (index >= 0) {
      keep[index] = 1;
      stack.push([a, index], [index, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}
export function simplifyRing(r: XY[], epsilon: number): XY[] {
  if (r.length <= 4 || epsilon <= 0) return r;
  let far = 1,
    max = 0;
  for (let i = 1; i < r.length; i++) {
    const d = (r[i].x - r[0].x) ** 2 + (r[i].y - r[0].y) ** 2;
    if (d > max) {
      far = i;
      max = d;
    }
  }
  const out = [
    ...simplifyOpen(r.slice(0, far + 1), epsilon).slice(0, -1),
    ...simplifyOpen([...r.slice(far), r[0]], epsilon).slice(0, -1),
  ];
  // Never erase a small ring, flip winding or grossly alter enclosed area.
  const a = ringArea(r),
    b = ringArea(out);
  return out.length >= 3 &&
    a * b > 0 &&
    Math.abs(b - a) <= Math.max(1, Math.abs(a) * 0.12)
    ? out
    : r;
}
/** Rounded tangent segments use cubic handles, bounded within each corner's adjacent edges. */
export function roundedRing(r: XY[], smooth: number): Point[] {
  const amount = limit(smooth, 0, 1);
  if (!amount || Math.abs(ringArea(r)) < 4) return r;
  const points: Point[] = [];
  for (let i = 0; i < r.length; i++) {
    const a = r[(i + r.length - 1) % r.length],
      p = r[i],
      b = r[(i + 1) % r.length];
    const l = Math.hypot(a.x - p.x, a.y - p.y),
      m = Math.hypot(b.x - p.x, b.y - p.y);
    if (!l || !m) {
      points.push(p);
      continue;
    }
    const radius = Math.min(l * 0.28, m * 0.28, amount * 1.25);
    const before = {
      x: p.x + ((a.x - p.x) * radius) / l,
      y: p.y + ((a.y - p.y) * radius) / l,
    };
    const after = {
      x: p.x + ((b.x - p.x) * radius) / m,
      y: p.y + ((b.y - p.y) * radius) / m,
    };
    points.push(
      {
        ...before,
        outX: ((p.x - before.x) * 2) / 3,
        outY: ((p.y - before.y) * 2) / 3,
      },
      {
        ...after,
        inX: ((p.x - after.x) * 2) / 3,
        inY: ((p.y - after.y) * 2) / 3,
      },
    );
  }
  return points;
}
export function traceArtwork(
  p: Pixels,
  name: string,
  maxW: number,
  maxH: number,
  opts: TraceOptions,
): Shape[] {
  if (opts.mode === "pixel")
    return vectorShapes(p, name, maxW, maxH, opts.resolution, opts.levels);
  const grid = adaptiveGrid(p, opts),
    components = contourComponents(
      grid,
      Math.round(limit(opts.speckle, 1, 100)),
    );
  const scale = Math.min(1, maxW / p.width, maxH / p.height),
    w = Math.max(1, p.width * scale),
    h = Math.max(1, p.height * scale),
    sx = w / grid.width,
    sy = h / grid.height;
  const results: Shape[] = [];
  let estimate = 0;
  for (const c of components) {
    const rings = c.rings.map((r) =>
      simplifyRing(r, limit(opts.detail, 0, 1.25)),
    );
    let left = Infinity,
      top = Infinity,
      right = -Infinity,
      bottom = -Infinity;
    for (const r of rings)
      for (const p of r) {
        left = Math.min(left, p.x);
        top = Math.min(top, p.y);
        right = Math.max(right, p.x);
        bottom = Math.max(bottom, p.y);
      }
    const contours = rings.map((r) =>
      (opts.mode === "smooth"
        ? roundedRing(r, opts.smoothness)
        : (r as Point[])
      ).map((p) => ({
        x: quant((p.x - left) * sx),
        y: quant((p.y - top) * sy),
        ...(p.inX !== undefined
          ? { inX: quant(p.inX * sx), inY: quant((p.inY ?? 0) * sy) }
          : {}),
        ...(p.outX !== undefined
          ? { outX: quant(p.outX * sx), outY: quant((p.outY ?? 0) * sy) }
          : {}),
      })),
    );
    const s = {
      ...shape(
        "path",
        (maxW - w) / 2 + left * sx,
        (maxH - h) / 2 + top * sy,
        Math.max(1, (right - left) * sx),
        Math.max(1, (bottom - top) * sy),
      ),
      name: name + " · " + grid.palette[c.color],
      fill: solid(grid.palette[c.color]),
      stroke: "none",
      closed: true,
      evenOdd: true,
    };
    if (
      contours.some((r) => r.length > 19000) ||
      contours.reduce((n, r) => n + r.length, 0) > 19000
    )
      throw Error(
        "Contour is too complex; lower trace resolution or increase detail tolerance",
      );
    if (contours.length === 1) results.push({ ...s, points: contours[0] });
    else {
      const d = contours.map((points) => pathData({ ...s, points })).join(" ");
      if (d.length > 195000)
        throw Error(
          "Compound contour exceeds path size; lower trace resolution",
        );
      results.push({ ...s, d });
    }
    estimate += JSON.stringify(results[results.length - 1]).length;
    if (estimate > 16_000_000)
      throw Error(
        "Trace exceeds editable project size budget; lower detail or resolution",
      );
    if (results.length > 4000)
      throw Error(
        "Trace exceeds 4,000 connected shapes; increase speckle removal or reduce palette/resolution",
      );
  }
  return results;
}
