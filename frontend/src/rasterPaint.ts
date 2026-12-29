// Bounded RGBA8 paint surface with tile-based reversible pixel edits.
// All operations act on pixels; PNG is only the portable save representation.
export type Pixel = [number, number, number, number];
export type PixelPoint = { x: number; y: number; pressure?: number };
export type PixelRect = { x: number; y: number; w: number; h: number };
export type RasterTool =
  | "brush"
  | "pencil"
  | "eraser"
  | "smudge"
  | "blur"
  | "sharpen"
  | "dodge"
  | "burn"
  | "clone"
  | "fill"
  | "sample"
  | "select"
  | "gradient";
export type RasterBrush = {
  tool: RasterTool;
  color: Pixel;
  size: number;
  opacity: number;
  hardness: number;
  flow: number;
  spacing: number;
  pressure: boolean;
  cloneSource?: PixelPoint;
  cloneStart?: PixelPoint;
};
type Tile = {
  x: number;
  y: number;
  w: number;
  h: number;
  before: Uint8ClampedArray;
  after?: Uint8ClampedArray;
};
type Edit = { tiles: Tile[]; bytes: number };
const TILE = 64,
  HISTORY_LIMIT = 40,
  HISTORY_BYTES = 32 * 1024 * 1024;
const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v));
export const pixelColor = (hex: string): Pixel => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
  255,
];
export const colorHex = (p: Pixel) =>
  "#" +
  p
    .slice(0, 3)
    .map((v) => Math.round(v).toString(16).padStart(2, "0"))
    .join("");
export function surfaceSize(w: number, h: number, max = 1536) {
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0)
    throw Error("Invalid image dimensions");
  const sc = Math.min(1, max / w, max / h);
  return {
    w: Math.max(1, Math.round(w * sc)),
    h: Math.max(1, Math.round(h * sc)),
  };
}
export class RasterSurface {
  readonly pixels: Uint8ClampedArray<ArrayBuffer>;
  selection: PixelRect | null = null;
  private pending: Map<number, Tile> | null = null;
  private past: Edit[] = [];
  private future: Edit[] = [];
  private source: Uint8ClampedArray | null = null;
  private dirty: PixelRect | null = null;
  private smudge: Pixel | null = null;
  constructor(
    readonly width: number,
    readonly height: number,
    initial?: Uint8ClampedArray,
  ) {
    if (
      !Number.isInteger(width) ||
      !Number.isInteger(height) ||
      width < 1 ||
      height < 1 ||
      width > 1536 ||
      height > 1536 ||
      width * height > 1536 * 1536
    )
      throw Error("Paint surface exceeds 1536 × 1536 pixel budget");
    if (initial && initial.length !== width * height * 4)
      throw Error("Invalid RGBA buffer");
    this.pixels = initial
      ? new Uint8ClampedArray(initial)
      : new Uint8ClampedArray(width * height * 4);
    this.dirty = { x: 0, y: 0, w: width, h: height };
  }
  get canUndo() {
    return this.past.length > 0;
  }
  get canRedo() {
    return this.future.length > 0;
  }
  get changed() {
    return this.canUndo || !!this.pending?.size;
  }
  takeDirty() {
    const d = this.dirty;
    this.dirty = null;
    return d;
  }
  private mark(x: number, y: number, w: number, h: number) {
    if (!this.dirty) {
      this.dirty = { x, y, w, h };
      return;
    }
    const d = this.dirty,
      l = Math.min(d.x, x),
      t = Math.min(d.y, y),
      r = Math.max(d.x + d.w, x + w),
      b = Math.max(d.y + d.h, y + h);
    this.dirty = { x: l, y: t, w: r - l, h: b - t };
  }
  begin(copySource = false) {
    if (this.pending) this.commit();
    this.pending = new Map();
    this.source = copySource ? this.pixels.slice() : null;
    this.smudge = null;
  }
  private copy(t: { x: number; y: number; w: number; h: number }) {
    const out = new Uint8ClampedArray(t.w * t.h * 4);
    for (let y = 0; y < t.h; y++)
      out.set(
        this.pixels.subarray(
          ((t.y + y) * this.width + t.x) * 4,
          ((t.y + y) * this.width + t.x + t.w) * 4,
        ),
        y * t.w * 4,
      );
    return out;
  }
  private restore(t: Tile, data: Uint8ClampedArray) {
    for (let y = 0; y < t.h; y++)
      this.pixels.set(
        data.subarray(y * t.w * 4, (y + 1) * t.w * 4),
        ((t.y + y) * this.width + t.x) * 4,
      );
    this.mark(t.x, t.y, t.w, t.h);
  }
  private touch(x: number, y: number) {
    if (!this.pending) throw Error("Begin a raster edit first");
    const cols = Math.ceil(this.width / TILE),
      tx = Math.floor(x / TILE),
      ty = Math.floor(y / TILE),
      key = ty * cols + tx;
    if (!this.pending.has(key)) {
      const r = {
        x: tx * TILE,
        y: ty * TILE,
        w: Math.min(TILE, this.width - tx * TILE),
        h: Math.min(TILE, this.height - ty * TILE),
      };
      this.pending.set(key, { ...r, before: this.copy(r) });
    }
  }
  commit() {
    if (!this.pending) return false;
    const tiles: Tile[] = [];
    let bytes = 0;
    for (const t of this.pending.values()) {
      const after = this.copy(t);
      if (after.every((v, i) => v === t.before[i])) continue;
      tiles.push({ ...t, after });
      bytes += after.byteLength * 2;
    }
    this.pending = null;
    this.source = null;
    this.smudge = null;
    if (!tiles.length) return false;
    this.future = [];
    this.past.push({ tiles, bytes });
    let total = this.past.reduce((a, v) => a + v.bytes, 0);
    while (
      this.past.length > HISTORY_LIMIT ||
      (total > HISTORY_BYTES && this.past.length > 1)
    )
      total -= this.past.shift()!.bytes;
    return true;
  }
  cancel() {
    if (this.pending)
      for (const t of this.pending.values()) this.restore(t, t.before);
    this.pending = null;
    this.source = null;
    this.smudge = null;
  }
  undo() {
    if (this.pending) this.cancel();
    const edit = this.past.pop();
    if (!edit) return;
    for (const t of edit.tiles) this.restore(t, t.before);
    this.future.push(edit);
  }
  redo() {
    if (this.pending) this.cancel();
    const edit = this.future.pop();
    if (!edit) return;
    for (const t of edit.tiles) this.restore(t, t.after!);
    this.past.push(edit);
  }
  setSelection(a: PixelPoint, b: PixelPoint) {
    const x = clamp(Math.floor(Math.min(a.x, b.x)), 0, this.width),
      y = clamp(Math.floor(Math.min(a.y, b.y)), 0, this.height),
      r = clamp(Math.ceil(Math.max(a.x, b.x)), 0, this.width),
      bot = clamp(Math.ceil(Math.max(a.y, b.y)), 0, this.height);
    this.selection = r > x && bot > y ? { x, y, w: r - x, h: bot - y } : null;
  }
  private inside(x: number, y: number) {
    const r = this.selection;
    return (
      x >= 0 &&
      y >= 0 &&
      x < this.width &&
      y < this.height &&
      (!r || (x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h))
    );
  }
  sample(x: number, y: number, source: Uint8ClampedArray = this.pixels): Pixel {
    x = clamp(Math.floor(x), 0, this.width - 1);
    y = clamp(Math.floor(y), 0, this.height - 1);
    const i = (y * this.width + x) * 4;
    return [source[i], source[i + 1], source[i + 2], source[i + 3]];
  }
  private write(x: number, y: number, p: Pixel) {
    if (!this.inside(x, y)) return;
    const i = (y * this.width + x) * 4;
    const v = p.map((v) => Math.round(clamp(v, 0, 255)));
    if (v.every((v, j) => v === this.pixels[i + j])) return;
    this.touch(x, y);
    this.pixels.set(v, i);
  }
  private blend(x: number, y: number, c: Pixel, k: number, erase = false) {
    const d = this.sample(x, y),
      a = clamp(k, 0, 1) * (c[3] / 255),
      da = d[3] / 255;
    if (erase) {
      const na = da * (1 - a);
      this.write(x, y, na > 0 ? [d[0], d[1], d[2], na * 255] : [0, 0, 0, 0]);
      return;
    }
    const na = a + da * (1 - a);
    if (na <= 0) return;
    this.write(x, y, [
      (c[0] * a + d[0] * da * (1 - a)) / na,
      (c[1] * a + d[1] * da * (1 - a)) / na,
      (c[2] * a + d[2] * da * (1 - a)) / na,
      na * 255,
    ]);
  }
  private mix(x: number, y: number, target: Pixel, k: number) {
    const orig = this.sample(x, y);
    this.write(x, y, orig.map((v, i) => v + (target[i] - v) * k) as Pixel);
  }
  dab(p: PixelPoint, brush: RasterBrush) {
    const pressure = brush.pressure ? clamp(p.pressure ?? 1, 0.05, 1) : 1;
    if (brush.tool === "pencil" && brush.size <= 1) {
      const x = Math.floor(p.x),
        y = Math.floor(p.y);
      if (this.inside(x, y)) {
        this.blend(x, y, brush.color, brush.opacity);
        this.mark(x, y, 1, 1);
      }
      return;
    }
    const radius = clamp((brush.size * pressure) / 2, 0.5, 128);
    const l = Math.max(0, Math.floor(p.x - radius)),
      r = Math.min(this.width - 1, Math.ceil(p.x + radius)),
      t = Math.max(0, Math.floor(p.y - radius)),
      b = Math.min(this.height - 1, Math.ceil(p.y + radius));
    const src = this.source ?? this.pixels;
    const smooth = brush.tool === "smudge",
      sourceColor = smooth ? (this.smudge ?? this.sample(p.x, p.y)) : null;
    for (let y = t; y <= b; y++)
      for (let x = l; x <= r; x++) {
        if (!this.inside(x, y)) continue;
        const d = Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) / radius;
        if (d > 1) continue;
        const h = clamp(brush.hardness, 0, 1),
          coverage =
            brush.tool === "pencil"
              ? 1
              : h >= 0.999
                ? 1
                : clamp((1 - d) / (1 - h), 0, 1);
        const k = clamp(
          coverage *
            brush.opacity *
            brush.flow *
            (brush.pressure ? pressure : 1),
          0,
          1,
        );
        if (!k) continue;
        switch (brush.tool) {
          case "eraser":
            this.blend(x, y, [0, 0, 0, 255], k, true);
            break;
          case "smudge":
            if (sourceColor) this.mix(x, y, sourceColor, k * 0.7);
            break;
          case "blur":
          case "sharpen": {
            const center = this.sample(x, y, src),
              neighbours = [
                this.sample(x - 1, y, src),
                this.sample(x + 1, y, src),
                this.sample(x, y - 1, src),
                this.sample(x, y + 1, src),
              ];
            const avg = center.map(
              (v, i) =>
                (v * 2 + neighbours.reduce((sum, p) => sum + p[i], 0)) / 6,
            ) as Pixel;
            const target =
              brush.tool === "sharpen"
                ? (center.map((v, i) =>
                    i === 3 ? v : clamp(v + (v - avg[i]) * 2, 0, 255),
                  ) as Pixel)
                : avg;
            this.mix(x, y, target, k);
            break;
          }
          case "dodge":
          case "burn": {
            const a = this.sample(x, y);
            this.mix(
              x,
              y,
              [
                ...a
                  .slice(0, 3)
                  .map((v) =>
                    brush.tool === "dodge" ? v + (255 - v) * 0.25 : v * 0.75,
                  ),
                a[3],
              ] as Pixel,
              k,
            );
            break;
          }
          case "clone":
            if (brush.cloneSource && brush.cloneStart) {
              const dx = x + brush.cloneSource.x - brush.cloneStart.x,
                dy = y + brush.cloneSource.y - brush.cloneStart.y;
              if (dx >= 0 && dy >= 0 && dx < this.width && dy < this.height)
                this.blend(x, y, this.sample(dx, dy, src), k);
            }
            break;
          default:
            this.blend(x, y, brush.color, k);
        }
      }
    if (smooth && sourceColor) {
      const c = this.sample(p.x, p.y);
      this.smudge = sourceColor.map((v, i) => v * 0.75 + c[i] * 0.25) as Pixel;
    }
    this.mark(l, t, r - l + 1, b - t + 1);
  }
  stroke(a: PixelPoint, b: PixelPoint, brush: RasterBrush) {
    const distance = Math.hypot(b.x - a.x, b.y - a.y),
      step = Math.max(0.75, brush.size * clamp(brush.spacing, 0.05, 1));
    const n = Math.min(4096, Math.max(1, Math.ceil(distance / step)));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      this.dab(
        {
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t,
          pressure:
            (a.pressure ?? 1) + ((b.pressure ?? 1) - (a.pressure ?? 1)) * t,
        },
        brush,
      );
    }
  }
  fill(p: PixelPoint, color: Pixel, tolerance: number, opacity = 1) {
    const x = Math.floor(p.x),
      y = Math.floor(p.y);
    if (!this.inside(x, y)) return;
    const target = this.sample(x, y),
      max = this.width * this.height,
      visited = new Uint8Array(max),
      queue = new Int32Array(max);
    let head = 0,
      tail = 0;
    const add = (x: number, y: number) => {
      if (!this.inside(x, y)) return;
      const i = y * this.width + x;
      if (visited[i]) return;
      visited[i] = 1;
      const c = this.sample(x, y);
      if (c.every((v, k) => Math.abs(v - target[k]) <= tolerance))
        queue[tail++] = i;
    };
    add(x, y);
    while (head < tail) {
      const i = queue[head++],
        xx = i % this.width,
        yy = Math.floor(i / this.width);
      this.blend(xx, yy, color, opacity);
      add(xx - 1, yy);
      add(xx + 1, yy);
      add(xx, yy - 1);
      add(xx, yy + 1);
    }
    this.mark(0, 0, this.width, this.height);
  }
  gradient(
    a: PixelPoint,
    b: PixelPoint,
    color: Pixel,
    end: Pixel,
    opacity = 1,
  ) {
    const dx = b.x - a.x,
      dy = b.y - a.y,
      den = Math.max(1, dx * dx + dy * dy),
      r = this.selection ?? { x: 0, y: 0, w: this.width, h: this.height };
    for (let y = r.y; y < r.y + r.h; y++)
      for (let x = r.x; x < r.x + r.w; x++) {
        const t = clamp(((x - a.x) * dx + (y - a.y) * dy) / den, 0, 1);
        this.blend(
          x,
          y,
          color.map((v, i) => v + (end[i] - v) * t) as Pixel,
          opacity,
        );
      }
    this.mark(r.x, r.y, r.w, r.h);
  }
  filter(
    mode: "clear" | "grayscale" | "invert" | "flip-x" | "flip-y" | "alpha-lock",
    color: Pixel = [0, 0, 0, 255],
  ) {
    const src = this.pixels.slice(),
      r = this.selection ?? { x: 0, y: 0, w: this.width, h: this.height };
    for (let y = r.y; y < r.y + r.h; y++)
      for (let x = r.x; x < r.x + r.w; x++) {
        const p = this.sample(x, y, src);
        let v: Pixel = p;
        switch (mode) {
          case "clear":
            v = [0, 0, 0, 0];
            break;
          case "grayscale": {
            const l = 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2];
            v = [l, l, l, p[3]];
            break;
          }
          case "invert":
            v = [255 - p[0], 255 - p[1], 255 - p[2], p[3]];
            break;
          case "flip-x":
            v = this.sample(r.x + r.w - 1 - (x - r.x), y, src);
            break;
          case "flip-y":
            v = this.sample(x, r.y + r.h - 1 - (y - r.y), src);
            break;
          case "alpha-lock":
            v = [color[0], color[1], color[2], p[3]];
            break;
        }
        this.write(x, y, v);
      }
    this.mark(r.x, r.y, r.w, r.h);
  }
}
