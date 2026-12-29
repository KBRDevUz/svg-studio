import {
  RasterSurface,
  RasterEdit,
  PixelRect,
  surfaceSize,
} from "./rasterPaint";
import { uid } from "./model";
import { validateImageData } from "./images";
import { imageDimensions } from "./bitmapCache";
export const rasterBlendModes = [
  "normal",
  "multiply",
  "screen",
  "overlay",
  "darken",
  "lighten",
  "difference",
  "exclusion",
  "hard-light",
  "soft-light",
  "color-dodge",
  "color-burn",
] as const;
export type RasterBlend = (typeof rasterBlendModes)[number];
export type RasterLayerData = {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  opacity: number;
  blend: RasterBlend;
  imageData: string;
  materialData?: string;
};
export type RasterStackData = {
  version: 1;
  width: number;
  height: number;
  activeLayer: string;
  layers: RasterLayerData[];
};
export type RasterLayer = Omit<
  RasterLayerData,
  "imageData" | "materialData"
> & { surface: RasterSurface };
type StackState = { layers: RasterLayer[]; activeLayer: string };
type History = {
  before?: StackState;
  after?: StackState;
  surface?: RasterSurface;
  edit?: RasterEdit;
  activeLayer?: string;
  bytes: number;
};
const MAX_LAYERS = 12,
  MAX_LIVE = 72 * 1024 * 1024,
  MAX_HISTORY = 64 * 1024 * 1024,
  MAX_ENCODED = 12_000_000;
const clamp = (v: number) => Math.min(1, Math.max(0, v));
function isRecord(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}
export function validateRasterStack(v: unknown): v is RasterStackData {
  if (
    !isRecord(v) ||
    v.version !== 1 ||
    typeof v.width !== "number" ||
    typeof v.height !== "number" ||
    !Number.isInteger(v.width) ||
    !Number.isInteger(v.height) ||
    v.width < 1 ||
    v.height < 1 ||
    v.width > 1536 ||
    v.height > 1536 ||
    typeof v.activeLayer !== "string" ||
    !Array.isArray(v.layers) ||
    !v.layers.length ||
    v.layers.length > MAX_LAYERS
  )
    return false;
  if (v.width * v.height * 6 * v.layers.length > MAX_LIVE) return false;
  const ids = new Set<string>();
  let bytes = 0;
  for (const x of v.layers) {
    if (
      !isRecord(x) ||
      typeof x.id !== "string" ||
      !x.id ||
      x.id.length > 200 ||
      ids.has(x.id) ||
      typeof x.name !== "string" ||
      x.name.length > 200 ||
      typeof x.visible !== "boolean" ||
      typeof x.locked !== "boolean" ||
      typeof x.opacity !== "number" ||
      !Number.isFinite(x.opacity) ||
      x.opacity < 0 ||
      x.opacity > 1 ||
      !rasterBlendModes.includes(x.blend as RasterBlend) ||
      !validateImageData(x.imageData) ||
      !x.imageData.startsWith("data:image/png;base64,") ||
      (x.materialData !== undefined &&
        (!validateImageData(x.materialData) ||
          !x.materialData.startsWith("data:image/png;base64,")))
    )
      return false;
    try {
      for (const data of [x.imageData, x.materialData])
        if (data) {
          const dim = imageDimensions(data as string);
          if (!dim || dim.w !== v.width || dim.h !== v.height) return false;
        }
    } catch {
      return false;
    }
    ids.add(x.id);
    bytes +=
      (x.imageData as string).length +
      ((x.materialData as string | undefined)?.length ?? 0);
    if (bytes > MAX_ENCODED) return false;
  }
  return ids.has(v.activeLayer);
}
export function rasterBlendChannel(
  back: number,
  source: number,
  mode: RasterBlend,
) {
  switch (mode) {
    case "multiply":
      return back * source;
    case "screen":
      return back + source - back * source;
    case "overlay":
      return back < 0.5 ? 2 * back * source : 1 - 2 * (1 - back) * (1 - source);
    case "darken":
      return Math.min(back, source);
    case "lighten":
      return Math.max(back, source);
    case "difference":
      return Math.abs(back - source);
    case "exclusion":
      return back + source - 2 * back * source;
    case "hard-light":
      return source < 0.5
        ? 2 * back * source
        : 1 - 2 * (1 - back) * (1 - source);
    case "soft-light": {
      const d =
        back <= 0.25 ? ((16 * back - 12) * back + 4) * back : Math.sqrt(back);
      return source <= 0.5
        ? back - (1 - 2 * source) * back * (1 - back)
        : back + (2 * source - 1) * (d - back);
    }
    case "color-dodge":
      return source >= 1 ? 1 : Math.min(1, back / (1 - source));
    case "color-burn":
      return source <= 0 ? 0 : 1 - Math.min(1, (1 - back) / source);
    default:
      return source;
  }
}
export function compositeRaster(
  layers: RasterLayer[],
  out: Uint8ClampedArray,
  width: number,
  height: number,
  region: PixelRect = { x: 0, y: 0, w: width, h: height },
) {
  const visible = layers.filter((l) => l.visible && l.opacity > 0);
  for (let y = region.y; y < region.y + region.h; y++)
    for (let x = region.x; x < region.x + region.w; x++) {
      const i = (y * width + x) * 4;
      let alpha = 0,
        r = 0,
        g = 0,
        b = 0;
      for (const layer of visible) {
        const p = layer.surface.pixels,
          sa = (p[i + 3] / 255) * layer.opacity;
        if (sa === 0) continue;
        const sr = p[i] / 255,
          sg = p[i + 1] / 255,
          sb = p[i + 2] / 255,
          na = sa + alpha * (1 - sa);
        if (alpha === 0) {
          r = sr;
          g = sg;
          b = sb;
          alpha = sa;
          continue;
        }
        const blend = layer.blend;
        const blendAlpha = sa * alpha,
          normalAlpha = sa * (1 - alpha),
          backAlpha = alpha * (1 - sa);
        r =
          (normalAlpha * sr +
            blendAlpha * rasterBlendChannel(r, sr, blend) +
            backAlpha * r) /
          na;
        g =
          (normalAlpha * sg +
            blendAlpha * rasterBlendChannel(g, sg, blend) +
            backAlpha * g) /
          na;
        b =
          (normalAlpha * sb +
            blendAlpha * rasterBlendChannel(b, sb, blend) +
            backAlpha * b) /
          na;
        alpha = na;
      }
      out[i] = r * 255;
      out[i + 1] = g * 255;
      out[i + 2] = b * 255;
      out[i + 3] = alpha * 255;
    }
}
export class RasterLayerStack {
  layers: RasterLayer[];
  activeLayer: string;
  readonly pixels: Uint8ClampedArray<ArrayBuffer>;
  private dirtyAll = true;
  private past: History[] = [];
  private future: History[] = [];
  constructor(
    readonly width: number,
    readonly height: number,
    layers?: RasterLayer[],
    activeLayer?: string,
  ) {
    const dim = surfaceSize(width, height);
    if (dim.w !== width || dim.h !== height)
      throw Error("Invalid raster stack dimensions");
    this.layers = layers ?? [this.make("Paint 1")];
    if (
      !this.layers.length ||
      this.layers.length > MAX_LAYERS ||
      this.layers.some(
        (l) => l.surface.width !== width || l.surface.height !== height,
      ) ||
      this.layers.length * width * height * 6 > MAX_LIVE
    )
      throw Error("Raster stack memory budget exceeded");
    this.activeLayer = this.layers.some((l) => l.id === activeLayer)
      ? activeLayer!
      : this.layers.at(-1)!.id;
    this.pixels = new Uint8ClampedArray(width * height * 4);
  }
  private make(name: string, source?: RasterSurface): RasterLayer {
    const surface = new RasterSurface(this.width, this.height, source?.pixels);
    const material = source?.materialData();
    if (material) surface.restoreMaterial(material);
    return {
      id: uid(),
      name,
      visible: true,
      locked: false,
      opacity: 1,
      blend: "normal",
      surface,
    };
  }
  get active() {
    return this.layers.find((l) => l.id === this.activeLayer)!;
  }
  get canUndo() {
    return this.past.length > 0;
  }
  get canRedo() {
    return this.future.length > 0;
  }
  get canAdd() {
    return (
      this.layers.length < MAX_LAYERS &&
      (this.layers.length + 1) * this.width * this.height * 6 <= MAX_LIVE
    );
  }
  get memoryBytes() {
    return this.layers.reduce(
      (n, l) => n + l.surface.pixels.byteLength + l.surface.materialBytes,
      0,
    );
  }
  private state(): StackState {
    return { layers: this.layers.slice(), activeLayer: this.activeLayer };
  }
  private restore(s: StackState) {
    this.layers = s.layers.slice();
    this.activeLayer = s.activeLayer;
    this.dirtyAll = true;
  }
  private record(h: History) {
    this.future = [];
    this.past.push(h);
    let total = this.past.reduce((n, e) => n + e.bytes, 0);
    while (
      this.past.length > 80 ||
      (total > MAX_HISTORY && this.past.length > 1)
    )
      total -= this.past.shift()!.bytes;
  }
  private mutate(fn: () => void, bytes = 128) {
    const before = this.state();
    fn();
    this.record({ before, after: this.state(), bytes });
    this.dirtyAll = true;
  }
  commitStroke() {
    const l = this.active,
      edit = l.surface.finishEdit();
    if (!edit) return false;
    this.record({
      surface: l.surface,
      edit,
      activeLayer: l.id,
      bytes: edit.bytes,
    });
    return true;
  }
  undo() {
    const h = this.past.pop();
    if (!h) return;
    if (h.before) this.restore(h.before);
    if (h.edit && h.surface) {
      h.surface.applyEdit(h.edit, "undo");
      if (this.layers.some((l) => l.id === h.activeLayer))
        this.activeLayer = h.activeLayer!;
    }
    this.future.push(h);
  }
  redo() {
    const h = this.future.pop();
    if (!h) return;
    if (h.after) this.restore(h.after);
    if (h.edit && h.surface) {
      h.surface.applyEdit(h.edit, "redo");
      if (this.layers.some((l) => l.id === h.activeLayer))
        this.activeLayer = h.activeLayer!;
    }
    this.past.push(h);
  }
  select(id: string) {
    if (this.layers.some((l) => l.id === id)) this.activeLayer = id;
  }
  add(name = "Paint " + (this.layers.length + 1), surface?: RasterSurface) {
    if (!this.canAdd) throw Error("Raster layer or memory budget reached");
    if (
      surface &&
      (surface.width !== this.width || surface.height !== this.height)
    )
      throw Error("Layer dimensions mismatch");
    const l = this.make(name.slice(0, 200), surface);
    this.mutate(
      () => {
        const at = this.layers.findIndex((l) => l.id === this.activeLayer) + 1;
        this.layers.splice(at, 0, l);
        this.activeLayer = l.id;
      },
      this.width * this.height * 6,
    );
  }
  duplicate() {
    if (!this.canAdd) throw Error("Raster layer or memory budget reached");
    const a = this.active,
      l = {
        ...this.make(a.name + " copy", a.surface),
        visible: a.visible,
        opacity: a.opacity,
        blend: a.blend,
      };
    this.mutate(
      () => {
        const at = this.layers.findIndex((x) => x.id === a.id) + 1;
        this.layers.splice(at, 0, l);
        this.activeLayer = l.id;
      },
      this.width * this.height * 6,
    );
  }
  remove() {
    if (this.layers.length <= 1) throw Error("Keep at least one raster layer");
    if (this.active.locked) throw Error("Unlock the layer before deleting");
    this.mutate(
      () => {
        const i = this.layers.findIndex((l) => l.id === this.activeLayer);
        this.layers.splice(i, 1);
        this.activeLayer = this.layers[Math.max(0, i - 1)].id;
      },
      this.width * this.height * 6,
    );
  }
  reorder(delta: number) {
    const i = this.layers.findIndex((l) => l.id === this.activeLayer),
      j = Math.min(this.layers.length - 1, Math.max(0, i + delta));
    if (i === j) return;
    this.mutate(() => {
      const [l] = this.layers.splice(i, 1);
      this.layers.splice(j, 0, l);
    });
  }
  patch(
    id: string,
    p: Partial<
      Pick<RasterLayer, "name" | "visible" | "locked" | "opacity" | "blend">
    >,
  ) {
    const i = this.layers.findIndex((l) => l.id === id);
    if (i < 0) return;
    const l = this.layers[i],
      next = { ...l, ...p };
    next.name = next.name.trim().slice(0, 200) || "Paint";
    if (
      !Number.isFinite(next.opacity) ||
      !rasterBlendModes.includes(next.blend)
    )
      throw Error("Invalid layer settings");
    next.opacity = clamp(next.opacity);
    if (
      JSON.stringify({ ...l, surface: undefined }) ===
      JSON.stringify({ ...next, surface: undefined })
    )
      return;
    this.mutate(() => {
      this.layers[i] = next;
    });
  }
  mergeDown() {
    const i = this.layers.findIndex((l) => l.id === this.activeLayer);
    if (i < 1) throw Error("No layer below");
    const lower = this.layers[i - 1],
      upper = this.layers[i];
    if (
      lower.locked ||
      upper.locked ||
      !lower.visible ||
      !upper.visible ||
      lower.blend !== "normal" ||
      upper.blend !== "normal"
    )
      throw Error("Merge requires two visible, unlocked Normal layers");
    const pixels = new Uint8ClampedArray(this.width * this.height * 4);
    compositeRaster([lower, upper], pixels, this.width, this.height);
    const merged = {
      ...lower,
      opacity: 1,
      surface: new RasterSurface(this.width, this.height, pixels),
    };
    this.mutate(
      () => {
        this.layers.splice(i - 1, 2, merged);
        this.activeLayer = merged.id;
      },
      this.width * this.height * 18,
    );
  }
  refresh(): PixelRect | null {
    let r: PixelRect | null = this.dirtyAll
      ? { x: 0, y: 0, w: this.width, h: this.height }
      : null;
    this.dirtyAll = false;
    for (const layer of this.layers) {
      const d = layer.surface.takeDirty();
      if (!d) continue;
      if (!r) r = d;
      else {
        const x = Math.min(r.x, d.x),
          y = Math.min(r.y, d.y);
        r = {
          x,
          y,
          w: Math.max(r.x + r.w, d.x + d.w) - x,
          h: Math.max(r.y + r.h, d.y + d.h) - y,
        };
      }
    }
    if (r)
      compositeRaster(this.layers, this.pixels, this.width, this.height, r);
    return r;
  }
  encode(): RasterStackData {
    const layers = this.layers.map(({ surface, ...l }) => {
      const imageData = encodePixels(surface.pixels, this.width, this.height);
      const material = surface.materialData();
      let materialData: string | undefined;
      if (material?.some((v) => v !== 0)) {
        const pixels = new Uint8ClampedArray(this.width * this.height * 4);
        for (let i = 0; i < material.length; i += 2) {
          pixels[i * 2] = material[i];
          pixels[i * 2 + 1] = material[i + 1];
          pixels[i * 2 + 3] = 255;
        }
        materialData = encodePixels(pixels, this.width, this.height);
      }
      return { ...l, imageData, ...(materialData ? { materialData } : {}) };
    });
    const out: RasterStackData = {
      version: 1,
      width: this.width,
      height: this.height,
      activeLayer: this.activeLayer,
      layers,
    };
    if (!validateRasterStack(out))
      throw Error("Raster stack exceeds encoded document budget");
    return out;
  }
  static async decode(data: RasterStackData) {
    if (!validateRasterStack(data)) throw Error("Invalid raster stack");
    const layers: RasterLayer[] = [];
    for (const { imageData, materialData, ...l } of data.layers) {
      const surface = new RasterSurface(
        data.width,
        data.height,
        await decodePixels(imageData, data.width, data.height),
      );
      if (materialData) {
        const p = await decodePixels(materialData, data.width, data.height),
          m = new Uint8Array(data.width * data.height * 2);
        for (let i = 0; i < m.length; i += 2) {
          m[i] = p[i * 2];
          m[i + 1] = p[i * 2 + 1];
        }
        surface.restoreMaterial(m);
      }
      layers.push({ ...l, surface });
    }
    return new RasterLayerStack(
      data.width,
      data.height,
      layers,
      data.activeLayer,
    );
  }
}
export function encodePixels(
  pixels: Uint8ClampedArray<ArrayBuffer>,
  w: number,
  h: number,
) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  c.getContext("2d")!.putImageData(new ImageData(pixels, w, h), 0, 0);
  const result = c.toDataURL("image/png");
  if (!validateImageData(result))
    throw Error("Layer PNG exceeds 4 MB embedded image budget");
  return result;
}
export async function decodePixels(
  data: string,
  w: number,
  h: number,
  fit = false,
) {
  if (!validateImageData(data)) throw Error("Invalid raster source");
  const m = /^data:(image\/(?:png|jpeg|webp|gif));base64,(.+)$/.exec(data)!;
  const header = imageDimensions(data);
  if (
    !header ||
    header.w * header.h > 16_777_216 ||
    header.w < 1 ||
    header.h < 1
  )
    throw Error("Raster source exceeds decode budget");
  const bitmap = await createImageBitmap(
    new Blob([Uint8Array.from(atob(m[2]), (v) => v.charCodeAt(0))], {
      type: m[1],
    }),
  );
  try {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    if (fit) {
      const scale = Math.min(w / bitmap.width, h / bitmap.height);
      const ww = bitmap.width * scale,
        hh = bitmap.height * scale;
      ctx.drawImage(bitmap, (w - ww) / 2, (h - hh) / 2, ww, hh);
    } else ctx.drawImage(bitmap, 0, 0, w, h);
    return ctx.getImageData(0, 0, w, h).data;
  } finally {
    bitmap.close();
  }
}
