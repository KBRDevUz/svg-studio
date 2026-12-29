import {
  pigmentDensities,
  densityReflectance,
  mixPigment,
  paperPore,
  type WetPhysics,
} from "./pigment";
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
  | "gradient"
  | "airbrush"
  | "marker"
  | "chalk"
  | "spray"
  | "sponge"
  | "desaturate"
  | "saturate"
  | "healing"
  | "pixelate"
  | "replace"
  | "line"
  | "rectangle"
  | "ellipse"
  | "rect-fill"
  | "ellipse-fill"
  | "radial-gradient"
  | "angle-gradient"
  | "lasso"
  | "ellipse-select"
  | "wand"
  | "move-selection"
  | "pattern"
  | "noise"
  | "contrast"
  | "threshold"
  | "watercolor"
  | "oil"
  | "gouache"
  | "wet-blend"
  | "dry-brush"
  | "water-wash"
  | "pigment-lift";
export type RasterBrush = {
  tool: RasterTool;
  color: Pixel;
  size: number;
  opacity: number;
  hardness: number;
  flow: number;
  spacing: number;
  pressure: boolean;
  secondary?: Pixel;
  targetColor?: Pixel;
  tolerance?: number;
  water?: number;
  viscosity?: number;
  pigmentLoad?: number;
  grain?: number;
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
  materialBefore?: Uint8Array;
  materialAfter?: Uint8Array;
};
type SelectionState = { rect: PixelRect | null; mask: Uint8Array | null };
export type RasterEdit = {
  tiles: Tile[];
  bytes: number;
  selectionBefore?: SelectionState;
  selectionAfter?: SelectionState;
};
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
  private mask: Uint8Array | null = null;
  private outlineCache: string | null = null;
  private pendingSelection: SelectionState | undefined;
  private selectionState(): SelectionState {
    return {
      rect: this.selection ? { ...this.selection } : null,
      mask: this.mask,
    };
  }
  private restoreSelection(state: SelectionState) {
    this.selection = state.rect;
    this.mask = state.mask;
    this.outlineCache = null;
  }
  selectionOutline(): string | null {
    if (!this.selection || !this.mask) return null;
    if (this.outlineCache !== null) return this.outlineCache;
    const r = this.selection,
      segments: string[] = [];
    // Horizontal and vertical runs keep the overlay compact for regular masks.
    const on = (x: number, y: number) =>
      x >= 0 &&
      y >= 0 &&
      x < this.width &&
      y < this.height &&
      this.mask![y * this.width + x] !== 0;
    for (let y = r.y; y <= r.y + r.h; y++) {
      let start = -1;
      for (let x = r.x; x <= r.x + r.w; x++) {
        const edge = x < r.x + r.w && on(x, y) !== on(x, y - 1);
        if (edge && start < 0) start = x;
        if (!edge && start >= 0) {
          segments.push("M" + start + " " + y + "H" + x);
          start = -1;
        }
      }
      if (segments.length > 12000) return (this.outlineCache = "");
    }
    for (let x = r.x; x <= r.x + r.w; x++) {
      let start = -1;
      for (let y = r.y; y <= r.y + r.h; y++) {
        const edge = y < r.y + r.h && on(x, y) !== on(x - 1, y);
        if (edge && start < 0) start = y;
        if (!edge && start >= 0) {
          segments.push("M" + x + " " + start + "V" + y);
          start = -1;
        }
      }
      if (segments.length > 12000) return (this.outlineCache = "");
    }
    return (this.outlineCache = segments.join(""));
  }
  deselect() {
    this.selection = null;
    this.mask = null;
    this.outlineCache = null;
  }
  private installMask(mask: Uint8Array) {
    let l = this.width,
      t = this.height,
      r = -1,
      b = -1;
    for (let i = 0; i < mask.length; i++)
      if (mask[i]) {
        const x = i % this.width,
          y = Math.floor(i / this.width);
        l = Math.min(l, x);
        t = Math.min(t, y);
        r = Math.max(r, x);
        b = Math.max(b, y);
      }
    this.mask = mask;
    this.outlineCache = null;
    this.selection =
      r >= l
        ? { x: l, y: t, w: r - l + 1, h: b - t + 1 }
        : { x: 0, y: 0, w: 0, h: 0 };
  }
  setEllipseSelection(a: PixelPoint, b: PixelPoint) {
    this.setSelection(a, b);
    const r = this.selection,
      mask = new Uint8Array(this.width * this.height);
    if (r)
      for (let y = r.y; y < r.y + r.h; y++)
        for (let x = r.x; x < r.x + r.w; x++)
          if (
            (((x + 0.5 - r.x) / r.w) * 2 - 1) ** 2 +
              (((y + 0.5 - r.y) / r.h) * 2 - 1) ** 2 <=
            1
          )
            mask[y * this.width + x] = 1;
    this.installMask(mask);
  }
  setLasso(points: PixelPoint[]) {
    if (points.length < 3) {
      this.deselect();
      return;
    }
    const mask = new Uint8Array(this.width * this.height);
    // Scanline polygon fill, even-odd rule; bounded pointer samples.
    const p = points.slice(0, 2048);
    const t = Math.max(0, Math.floor(Math.min(...p.map((v) => v.y)))),
      b = Math.min(this.height, Math.ceil(Math.max(...p.map((v) => v.y))));
    for (let y = t; y < b; y++) {
      const intersections: number[] = [];
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
        const a = p[i],
          c = p[j];
        if (a.y > y + 0.5 !== c.y > y + 0.5)
          intersections.push(
            a.x + ((y + 0.5 - a.y) * (c.x - a.x)) / (c.y - a.y),
          );
      }
      intersections.sort((a, b) => a - b);
      for (let i = 0; i + 1 < intersections.length; i += 2)
        mask.fill(
          1,
          y * this.width +
            clamp(Math.ceil(intersections[i] - 0.5), 0, this.width),
          y * this.width +
            clamp(Math.ceil(intersections[i + 1] - 0.5), 0, this.width),
        );
    }
    this.installMask(mask);
  }
  selectColor(p: PixelPoint, tolerance: number) {
    this.deselect();
    const mask = new Uint8Array(this.width * this.height),
      seen = mask.slice(),
      queue = new Int32Array(mask.length);
    const target = this.sample(p.x, p.y);
    let head = 0,
      tail = 0;
    const add = (x: number, y: number) => {
      if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
      const i = y * this.width + x;
      if (seen[i]) return;
      seen[i] = 1;
      if (
        this.sample(x, y).every((v, j) => Math.abs(v - target[j]) <= tolerance)
      ) {
        mask[i] = 1;
        queue[tail++] = i;
      }
    };
    add(Math.floor(p.x), Math.floor(p.y));
    while (head < tail) {
      const i = queue[head++],
        x = i % this.width,
        y = Math.floor(i / this.width);
      add(x - 1, y);
      add(x + 1, y);
      add(x, y - 1);
      add(x, y + 1);
    }
    this.installMask(mask);
  }
  moveSelection(dx: number, dy: number) {
    if (!this.selection) return;
    dx = Math.round(dx);
    dy = Math.round(dy);
    if (!dx && !dy) return;
    this.pendingSelection = this.selectionState();
    const r = this.selection,
      saved = this.pixels.slice(),
      savedMaterial = this.material?.slice(),
      mask = new Uint8Array(this.width * this.height);
    for (let y = r.y; y < r.y + r.h; y++)
      for (let x = r.x; x < r.x + r.w; x++)
        if (this.inside(x, y)) {
          mask[y * this.width + x] = 1;
          this.write(x, y, [0, 0, 0, 0]);
          if (savedMaterial) this.setMaterial(x, y, 0, 0);
        }
    this.deselect();
    const moved = new Uint8Array(mask.length);
    for (let y = r.y; y < r.y + r.h; y++)
      for (let x = r.x; x < r.x + r.w; x++)
        if (mask[y * this.width + x]) {
          const xx = x + dx,
            yy = y + dy;
          if (!this.inside(xx, yy)) continue;
          this.blend(xx, yy, this.sample(x, y, saved), 1);
          if (savedMaterial) {
            const i = (y * this.width + x) * 2;
            this.setMaterial(xx, yy, savedMaterial[i], savedMaterial[i + 1]);
          }
          moved[yy * this.width + xx] = 1;
        }
    this.installMask(moved);
    this.mark(0, 0, this.width, this.height);
  }
  private pending: Map<number, Tile> | null = null;
  private past: RasterEdit[] = [];
  private future: RasterEdit[] = [];
  private source: Uint8ClampedArray | null = null;
  private dirty: PixelRect | null = null;
  private smudge: Pixel | null = null;
  // Interleaved 8-bit water and pigment thickness; allocated only for physical tools.
  private material: Uint8Array | null = null;
  get materialBytes() {
    return this.material?.byteLength ?? 0;
  }
  get hasMaterial() {
    return !!this.material;
  }
  materialData() {
    return this.material?.slice();
  }
  restoreMaterial(data: Uint8Array) {
    if (data.length !== this.width * this.height * 2)
      throw Error("Invalid paint material buffer");
    this.material = new Uint8Array(data);
  }
  sampleMaterial(x: number, y: number): [number, number] {
    x = clamp(Math.floor(x), 0, this.width - 1);
    y = clamp(Math.floor(y), 0, this.height - 1);
    const i = (y * this.width + x) * 2;
    return [this.material?.[i] ?? 0, this.material?.[i + 1] ?? 0];
  }
  private ensureMaterial() {
    return (
      this.material ??
      (this.material = new Uint8Array(this.width * this.height * 2))
    );
  }
  private copyMaterial(t: PixelRect) {
    if (!this.material) return undefined;
    const out = new Uint8Array(t.w * t.h * 2);
    for (let y = 0; y < t.h; y++)
      out.set(
        this.material.subarray(
          ((y + t.y) * this.width + t.x) * 2,
          ((y + t.y) * this.width + t.x + t.w) * 2,
        ),
        y * t.w * 2,
      );
    return out;
  }
  private restoreMaterialTile(t: Tile, data?: Uint8Array) {
    if (!data && !this.material) return;
    const m = this.ensureMaterial();
    for (let y = 0; y < t.h; y++) {
      const offset = ((y + t.y) * this.width + t.x) * 2;
      if (data) m.set(data.subarray(y * t.w * 2, (y + 1) * t.w * 2), offset);
      else m.fill(0, offset, offset + t.w * 2);
    }
  }
  private setMaterial(x: number, y: number, water: number, thickness: number) {
    if (!this.inside(x, y)) return;
    const m = this.ensureMaterial(),
      i = (y * this.width + x) * 2,
      w = Math.round(clamp(water, 0, 255)),
      h = Math.round(clamp(thickness, 0, 255));
    if (m[i] === w && m[i + 1] === h) return;
    this.touch(x, y);
    m[i] = w;
    m[i + 1] = h;
    this.mark(x, y, 1, 1);
  }
  private materialChanged(a?: Uint8Array, b?: Uint8Array) {
    return a && b
      ? !a.every((v, i) => v === b[i])
      : !!(a?.some((v) => v) || b?.some((v) => v));
  }
  // A bounded two-flux reflectance approximation in linear RGB.
  private pigmentMix(a: Pixel, b: Pixel, t: number): Pixel {
    return [
      mixPigment(a[0], b[0], t),
      mixPigment(a[1], b[1], t),
      mixPigment(a[2], b[2], t),
      a[3],
    ];
  }
  private physicalDab(
    x: number,
    y: number,
    p: PixelPoint,
    brush: RasterBrush,
    k: number,
    hash: number,
    distance: number,
  ) {
    const [water, thick] = this.sampleMaterial(x, y),
      a = this.sample(x, y);
    const wet = clamp(brush.water ?? 0.65, 0, 1),
      viscosity = clamp(brush.viscosity ?? 0.55, 0, 1),
      load = clamp(brush.pigmentLoad ?? 0.8, 0, 1),
      grain = clamp(brush.grain ?? 0.35, 0, 1);
    const paper = 1 - grain * hash * 0.8;
    if (brush.tool === "water-wash") {
      this.setMaterial(x, y, water + k * wet * 180, thick);
      return;
    }
    if (brush.tool === "pigment-lift") {
      const lift = k * (0.25 + (0.75 * water) / 255);
      this.blend(x, y, [0, 0, 0, 255], lift, true);
      this.setMaterial(x, y, water * (1 - lift * 0.7), thick * (1 - lift));
      return;
    }
    if (brush.tool === "wet-blend") {
      if (!this.smudge) this.smudge = this.sample(p.x, p.y);
      const mobility =
          (1 - viscosity * 0.75) * (0.16 + 0.84 * Math.max(water / 255, wet)),
        b = this.smudge;
      if (b[3] > 0) {
        const t = k * mobility * 0.65,
          mixed = a[3] ? this.pigmentMix(a, b, t) : b;
        this.blend(x, y, [mixed[0], mixed[1], mixed[2], b[3]], t);
      }
      this.setMaterial(x, y, water + k * wet * 65, thick);
      return;
    }
    const watercolor = brush.tool === "watercolor",
      oil = brush.tool === "oil",
      gouache = brush.tool === "gouache";
    if (brush.tool === "dry-brush")
      k *= hash > 0.33 + grain * 0.25 ? paper * 0.9 : 0;
    else if (watercolor) k *= paper * (0.25 + 0.55 * load) * (1 - 0.48 * wet);
    else if (oil) k *= paper * (0.66 + 0.34 * load);
    else if (gouache) k *= paper * (0.7 + 0.3 * load);
    if (k <= 0) return;
    const deposition = k * load;
    const blendAmount =
      a[3] > 0
        ? clamp(
            (water / 255 + wet * 0.5) * (1 - viscosity * 0.72) * deposition,
            0,
            0.86,
          )
        : 0;
    const color = blendAmount
      ? this.pigmentMix(brush.color, a, blendAmount)
      : brush.color;
    // Oil thickness modulates bristle relief; watercolor deposits transparent pigment.
    const relief = oil
      ? 1 - 0.16 * Math.sin((x + y * 0.62) * 1.7) * (thick / 255)
      : 1;
    this.blend(x, y, color, k * relief);
    const addedWater = watercolor
      ? wet * 160
      : oil
        ? wet * 60
        : gouache
          ? wet * 100
          : wet * 20;
    const addedThickness = oil ? 150 : gouache ? 95 : watercolor ? 28 : 38;
    this.setMaterial(
      x,
      y,
      water + k * addedWater,
      thick + deposition * addedThickness,
    );
  }
  // One explicit bounded simulation step: diffusion of water and pigment across
  // four neighbours, evaporation, paper absorption and thickness-dependent flow.
  // All writes share the same tile transaction, including wetness-only edits.
  advanceWet(
    steps = 1,
    dryRate = 0.12,
    diffusion = 0.65,
    physics: WetPhysics = {},
  ) {
    if (!this.material) return;
    steps = Math.max(1, Math.min(8, Math.floor(steps)));
    const absorption = clamp(physics.paperAbsorption ?? 0.35, 0, 1),
      granulation = clamp(physics.granulation ?? 0.4, 0, 1),
      tiltX = clamp(physics.tiltX ?? 0, -1, 1),
      tiltY = clamp(physics.tiltY ?? 0, -1, 1);
    for (let step = 0; step < steps; step++) {
      const material = this.material.slice(),
        pixels = this.pixels.slice();
      const selection = this.selection ?? {
        x: 0,
        y: 0,
        w: this.width,
        h: this.height,
      };
      let left = selection.x + selection.w,
        right = selection.x - 1,
        top = selection.y + selection.h,
        bottom = selection.y - 1;
      for (let y = selection.y; y < selection.y + selection.h; y++)
        for (let x = selection.x; x < selection.x + selection.w; x++)
          if (material[(y * this.width + x) * 2]) {
            left = Math.min(left, x);
            right = Math.max(right, x);
            top = Math.min(top, y);
            bottom = Math.max(bottom, y);
          }
      if (right < left || bottom < top) break;
      const x0 = Math.max(selection.x, left - 1),
        y0 = Math.max(selection.y, top - 1);
      const r = {
        x: x0,
        y: y0,
        w: Math.min(selection.x + selection.w, right + 2) - x0,
        h: Math.min(selection.y + selection.h, bottom + 2) - y0,
      };
      const flow = clamp(diffusion, 0, 1) * 0.15;
      for (let y = r.y; y < r.y + r.h; y++)
        for (let x = r.x; x < r.x + r.w; x++) {
          if (!this.inside(x, y)) continue;
          const i = (y * this.width + x) * 2,
            water = material[i],
            thick = material[i + 1];
          const alpha = pixels[i * 2 + 3] / 255,
            pore = paperPore(x, y),
            p0 = pigmentDensities[pixels[i * 2]],
            p1 = pigmentDensities[pixels[i * 2 + 1]],
            p2 = pigmentDensities[pixels[i * 2 + 2]];
          let mixWater = water,
            mass = alpha,
            c0 = p0 * alpha,
            c1 = p1 * alpha,
            c2 = p2 * alpha;
          let height = thick;
          for (let dir = 0; dir < 4; dir++) {
            const nx = x + (dir === 0 ? -1 : dir === 1 ? 1 : 0),
              ny = y + (dir === 2 ? -1 : dir === 3 ? 1 : 0);
            if (!this.inside(nx, ny)) continue;
            const j = (ny * this.width + nx) * 2,
              nw = material[j],
              nh = material[j + 1];
            if (water === 0 && nw === 0) continue;
            // Pair-symmetric porous-paper conductance is conservative before
            // byte quantization. Gravity/bias uses a bounded upwind flux.
            const conductivity =
              1 - (granulation * 0.6 * (pore + paperPore(nx, ny))) / 2;
            const diffWater = (nw - water) * flow * conductivity;
            const tilt = (nx - x) * tiltX + (ny - y) * tiltY;
            const advWater =
              tilt >= 0 ? -water * tilt * 0.042 : nw * -tilt * 0.042;
            mixWater += diffWater + advWater;
            const wetness = Math.min(1, Math.max(water, nw) / 150);
            const mobility =
              wetness * (1 - Math.max(thick, nh) / 360) * flow * conductivity;
            const adv =
              tilt >= 0
                ? -Math.max(0, water / 255) * tilt * 0.035
                : Math.max(0, nw / 255) * -tilt * 0.035;
            const nalpha = pixels[j * 2 + 3] / 255,
              advMass = adv >= 0 ? nalpha * adv : alpha * adv;
            mass += (nalpha - alpha) * mobility + advMass;
            c0 +=
              (pigmentDensities[pixels[j * 2]] * nalpha - p0 * alpha) *
                mobility +
              (adv >= 0 ? pigmentDensities[pixels[j * 2]] : p0) * advMass;
            c1 +=
              (pigmentDensities[pixels[j * 2 + 1]] * nalpha - p1 * alpha) *
                mobility +
              (adv >= 0 ? pigmentDensities[pixels[j * 2 + 1]] : p1) * advMass;
            c2 +=
              (pigmentDensities[pixels[j * 2 + 2]] * nalpha - p2 * alpha) *
                mobility +
              (adv >= 0 ? pigmentDensities[pixels[j * 2 + 2]] : p2) * advMass;
            height +=
              (nh - thick) * mobility * 0.38 +
              (adv >= 0 ? nh : thick) * adv * 0.38;
          }
          const absorbed =
            clamp(dryRate, 0, 1) *
            (1.5 + mixWater * (0.12 + absorption * (0.1 + pore * 0.3)));
          const nextWater = Math.max(0, mixWater - absorbed);
          if (water || nextWater || thick !== Math.round(height)) {
            if (
              Math.abs(mass - alpha) < 1e-8 &&
              Math.abs(c0 - p0 * alpha) < 1e-8 &&
              Math.abs(c1 - p1 * alpha) < 1e-8 &&
              Math.abs(c2 - p2 * alpha) < 1e-8
            ) {
            } else if (mass > 0.0005)
              this.write(x, y, [
                densityReflectance(c0 / mass),
                densityReflectance(c1 / mass),
                densityReflectance(c2 / mass),
                mass * 255,
              ]);
            else this.write(x, y, [0, 0, 0, 0]);
            this.setMaterial(x, y, nextWater, height);
          }
        }
    }
  }
  dryPaint() {
    if (!this.material) return;
    const r = this.selection ?? { x: 0, y: 0, w: this.width, h: this.height };
    for (let y = r.y; y < r.y + r.h; y++)
      for (let x = r.x; x < r.x + r.w; x++) {
        const [water, thick] = this.sampleMaterial(x, y);
        if (water) this.setMaterial(x, y, 0, thick);
      }
  }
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
    this.pendingSelection = undefined;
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
      this.pending.set(key, {
        ...r,
        before: this.copy(r),
        materialBefore: this.copyMaterial(r),
      });
    }
  }
  finishEdit(): RasterEdit | null {
    if (!this.pending) return null;
    const tiles: Tile[] = [];
    let bytes = 0;
    for (const t of this.pending.values()) {
      const after = this.copy(t),
        materialAfter = this.copyMaterial(t);
      if (
        after.every((v, i) => v === t.before[i]) &&
        !this.materialChanged(t.materialBefore, materialAfter)
      )
        continue;
      tiles.push({ ...t, after, materialAfter });
      bytes +=
        after.byteLength * 2 +
        (t.materialBefore?.byteLength ?? 0) +
        (materialAfter?.byteLength ?? 0);
    }
    this.pending = null;
    this.source = null;
    this.smudge = null;
    const selectionBefore = this.pendingSelection,
      selectionAfter = selectionBefore ? this.selectionState() : undefined;
    this.pendingSelection = undefined;
    if (!tiles.length && !selectionBefore) return null;
    bytes +=
      (selectionBefore?.mask?.byteLength ?? 0) +
      (selectionAfter?.mask?.byteLength ?? 0);
    return { tiles, bytes, selectionBefore, selectionAfter };
  }
  commit() {
    const edit = this.finishEdit();
    if (!edit) return false;
    this.future = [];
    this.past.push(edit);
    let total = this.past.reduce((n, v) => n + v.bytes, 0);
    while (
      this.past.length > HISTORY_LIMIT ||
      (total > HISTORY_BYTES && this.past.length > 1)
    )
      total -= this.past.shift()!.bytes;
    return true;
  }
  applyEdit(edit: RasterEdit, direction: "undo" | "redo") {
    if (this.pending) this.cancel();
    const undo = direction === "undo";
    for (const t of edit.tiles) {
      this.restore(t, undo ? t.before : t.after!);
      this.restoreMaterialTile(t, undo ? t.materialBefore : t.materialAfter);
    }
    const selection = undo ? edit.selectionBefore : edit.selectionAfter;
    if (selection) this.restoreSelection(selection);
  }
  cancel() {
    if (this.pending)
      for (const t of this.pending.values()) {
        this.restore(t, t.before);
        this.restoreMaterialTile(t, t.materialBefore);
      }
    this.pending = null;
    if (this.pendingSelection) this.restoreSelection(this.pendingSelection);
    this.pendingSelection = undefined;
    this.source = null;
    this.smudge = null;
  }
  undo() {
    if (this.pending) this.cancel();
    const edit = this.past.pop();
    if (!edit) return;
    this.applyEdit(edit, "undo");
    this.future.push(edit);
  }
  redo() {
    if (this.pending) this.cancel();
    const edit = this.future.pop();
    if (!edit) return;
    this.applyEdit(edit, "redo");
    this.past.push(edit);
  }
  setSelection(a: PixelPoint, b: PixelPoint) {
    this.mask = null;
    this.outlineCache = null;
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
      (!r ||
        (x >= r.x &&
          y >= r.y &&
          x < r.x + r.w &&
          y < r.y + r.h &&
          (!this.mask || this.mask[y * this.width + x] !== 0)))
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
    const clearMaterial = v[3] === 0 && !!this.material?.[i / 2 + 1];
    if (v.every((v, j) => v === this.pixels[i + j]) && !clearMaterial) return;
    this.touch(x, y);
    this.pixels.set(v, i);
    if (clearMaterial) this.material![i / 2 + 1] = 0;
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
        const rx = x + 0.5 - p.x,
          ry = y + 0.5 - p.y;
        const d =
          (brush.tool === "marker"
            ? Math.max(Math.abs(rx), Math.abs(ry))
            : Math.hypot(rx, ry)) / radius;
        const hash =
          (((Math.imul(x + 1, 374761393) ^
            Math.imul(y + 1, 668265263) ^
            Math.imul(Math.round(p.x * 53 + p.y * 79), 1274126177)) >>>
            0) %
            1009) /
          1009;
        if (d > 1) continue;
        const h = clamp(brush.hardness, 0, 1),
          coverage =
            brush.tool === "pencil"
              ? 1
              : h >= 0.999
                ? 1
                : clamp((1 - d) / (1 - h), 0, 1);
        let k = clamp(
          coverage *
            brush.opacity *
            brush.flow *
            (brush.pressure ? pressure : 1),
          0,
          1,
        );
        if (brush.tool === "airbrush") k *= Math.exp(-4 * d * d) * 0.3;
        if (brush.tool === "marker") k *= 0.65;
        if (brush.tool === "chalk") k *= hash > 0.28 ? hash : 0;
        if (brush.tool === "spray") k *= hash < 0.13 * (1 - d) + 0.02 ? 1 : 0;
        if (!k) continue;
        switch (brush.tool) {
          case "watercolor":
          case "oil":
          case "gouache":
          case "wet-blend":
          case "dry-brush":
          case "water-wash":
          case "pigment-lift":
            this.physicalDab(x, y, p, brush, k, hash, d);
            break;
          case "eraser":
            this.blend(x, y, [0, 0, 0, 255], k, true);
            if (this.material) {
              const [w, h] = this.sampleMaterial(x, y);
              this.setMaterial(x, y, w * (1 - k), h * (1 - k));
            }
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
          case "desaturate":
          case "saturate":
          case "sponge": {
            const a = this.sample(x, y),
              l = a[0] * 0.2126 + a[1] * 0.7152 + a[2] * 0.0722;
            const strength =
              brush.tool === "saturate"
                ? 1.55
                : brush.tool === "sponge"
                  ? 0.3
                  : 0.15;
            this.mix(
              x,
              y,
              [
                ...a.slice(0, 3).map((v) => l + (v - l) * strength),
                a[3],
              ] as Pixel,
              k * (brush.tool === "sponge" ? hash : 1),
            );
            break;
          }
          case "contrast":
          case "threshold": {
            const a = this.sample(x, y),
              l = a[0] * 0.2126 + a[1] * 0.7152 + a[2] * 0.0722;
            this.mix(
              x,
              y,
              [
                ...a
                  .slice(0, 3)
                  .map((v) =>
                    brush.tool === "contrast"
                      ? (v - 128) * 1.45 + 128
                      : l > 128
                        ? 255
                        : 0,
                  ),
                a[3],
              ] as Pixel,
              k,
            );
            break;
          }
          case "pattern": {
            const q = Math.max(2, Math.round(brush.size / 5));
            this.blend(
              x,
              y,
              (Math.floor(x / q) + Math.floor(y / q)) % 2 === 0
                ? brush.color
                : (brush.secondary ?? [255, 255, 255, 255]),
              k,
            );
            break;
          }
          case "noise": {
            const a = this.sample(x, y),
              delta = (hash - 0.5) * 120;
            this.mix(x, y, [a[0] + delta, a[1] + delta, a[2] + delta, a[3]], k);
            break;
          }
          case "replace": {
            const a = this.sample(x, y, src),
              target = brush.targetColor ?? this.sample(p.x, p.y, src);
            if (
              a[3] &&
              a
                .slice(0, 3)
                .every(
                  (v, i) => Math.abs(v - target[i]) <= (brush.tolerance ?? 28),
                )
            )
              this.mix(
                x,
                y,
                [brush.color[0], brush.color[1], brush.color[2], a[3]],
                k,
              );
            break;
          }
          case "pixelate": {
            const block = Math.max(2, Math.round(brush.size / 5));
            this.mix(
              x,
              y,
              this.sample(
                Math.floor(x / block) * block + block / 2,
                Math.floor(y / block) * block + block / 2,
                src,
              ),
              k,
            );
            break;
          }
          case "healing":
          case "clone":
            if (brush.cloneSource && brush.cloneStart) {
              const dx = x + brush.cloneSource.x - brush.cloneStart.x,
                dy = y + brush.cloneSource.y - brush.cloneStart.y;
              if (dx >= 0 && dy >= 0 && dx < this.width && dy < this.height)
                if (brush.tool === "clone")
                  this.blend(x, y, this.sample(dx, dy, src), k);
                else {
                  const a = this.sample(dx, dy, src),
                    s = this.sample(
                      brush.cloneSource.x,
                      brush.cloneSource.y,
                      src,
                    ),
                    d = this.sample(
                      brush.cloneStart.x,
                      brush.cloneStart.y,
                      src,
                    );
                  this.blend(
                    x,
                    y,
                    [
                      a[0] + d[0] - s[0],
                      a[1] + d[1] - s[1],
                      a[2] + d[2] - s[2],
                      a[3],
                    ],
                    k,
                  );
                }
            }
            break;
          default:
            this.blend(x, y, brush.color, k);
        }
      }
    if (brush.tool === "wet-blend") {
      const c = this.sample(p.x, p.y);
      if (c[3] && this.smudge)
        this.smudge = this.pigmentMix(this.smudge, c, 0.22);
      else if (c[3]) this.smudge = c;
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
    mode: "gradient" | "radial-gradient" | "angle-gradient" = "gradient",
  ) {
    const dx = b.x - a.x,
      dy = b.y - a.y,
      den = Math.max(1, dx * dx + dy * dy),
      r = this.selection ?? { x: 0, y: 0, w: this.width, h: this.height };
    for (let y = r.y; y < r.y + r.h; y++)
      for (let x = r.x; x < r.x + r.w; x++) {
        const t =
          mode === "radial-gradient"
            ? clamp(Math.hypot(x - a.x, y - a.y) / Math.sqrt(den), 0, 1)
            : mode === "angle-gradient"
              ? ((Math.atan2(y - a.y, x - a.x) - Math.atan2(dy, dx)) /
                  (2 * Math.PI) +
                  2) %
                1
              : clamp(((x - a.x) * dx + (y - a.y) * dy) / den, 0, 1);
        this.blend(
          x,
          y,
          color.map((v, i) => v + (end[i] - v) * t) as Pixel,
          opacity,
        );
      }
    this.mark(r.x, r.y, r.w, r.h);
  }
  drawShape(a: PixelPoint, b: PixelPoint, brush: RasterBrush) {
    if (brush.tool === "line") {
      const p = { ...brush, tool: "brush" as const };
      this.dab(a, p);
      this.stroke(a, b, p);
      return;
    }
    const l = Math.min(a.x, b.x),
      t = Math.min(a.y, b.y),
      r = Math.max(a.x, b.x),
      bot = Math.max(a.y, b.y);
    const cx = (l + r) / 2,
      cy = (t + bot) / 2,
      rx = Math.max(0.5, (r - l) / 2),
      ry = Math.max(0.5, (bot - t) / 2);
    const ellipse = brush.tool === "ellipse" || brush.tool === "ellipse-fill",
      filled = brush.tool === "ellipse-fill" || brush.tool === "rect-fill",
      half = brush.size / 2;
    for (
      let y = Math.max(0, Math.floor(t - half));
      y < Math.min(this.height, Math.ceil(bot + half));
      y++
    )
      for (
        let x = Math.max(0, Math.floor(l - half));
        x < Math.min(this.width, Math.ceil(r + half));
        x++
      ) {
        const px = Math.abs(x + 0.5 - cx),
          py = Math.abs(y + 0.5 - cy);
        const dist = ellipse
          ? (Math.hypot(px / rx, py / ry) - 1) * Math.min(rx, ry)
          : Math.max(px - rx, py - ry);
        const coverage = clamp(
          0.5 - (filled ? dist : Math.abs(dist) - half),
          0,
          1,
        );
        if (coverage) this.blend(x, y, brush.color, coverage * brush.opacity);
      }
    this.mark(0, 0, this.width, this.height);
  }
  filter(
    mode: "clear" | "grayscale" | "invert" | "flip-x" | "flip-y" | "alpha-lock",
    color: Pixel = [0, 0, 0, 255],
  ) {
    const src = this.pixels.slice(),
      material = this.material?.slice(),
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
        if (
          material &&
          (mode === "clear" || mode === "flip-x" || mode === "flip-y")
        ) {
          let xx = x,
            yy = y;
          if (mode === "flip-x") xx = r.x + r.w - 1 - (x - r.x);
          if (mode === "flip-y") yy = r.y + r.h - 1 - (y - r.y);
          const i = (yy * this.width + xx) * 2;
          this.setMaterial(
            x,
            y,
            mode === "clear" ? 0 : material[i],
            mode === "clear" ? 0 : material[i + 1],
          );
        }
      }
    this.mark(r.x, r.y, r.w, r.h);
  }
}
