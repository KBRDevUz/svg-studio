import { shape, solid, type Shape } from "./model";
import { imageMime } from "./images";
import { imageDimensions } from "./bitmapCache";

export type Pixels = { width: number; height: number; data: Uint8ClampedArray };
export type Crop = { x: number; y: number; w: number; h: number };
export type RasterAdjust = {
  crop: Crop;
  removeColor: string | null;
  tolerance: number;
  brightness: number;
  contrast: number;
  saturation: number;
  effect: "none" | "grayscale" | "sepia" | "invert";
};
export function defaults(p: Pixels): RasterAdjust {
  return {
    crop: { x: 0, y: 0, w: p.width, h: p.height },
    removeColor: null,
    tolerance: 35,
    brightness: 0,
    contrast: 0,
    saturation: 100,
    effect: "none",
  };
}
const limit = (n: number, a: number, b: number) =>
  Math.max(a, Math.min(b, Number.isFinite(n) ? n : a));
export function adjustPixels(p: Pixels, a: RasterAdjust): Pixels {
  const x = Math.round(limit(a.crop.x, 0, p.width - 1)),
    y = Math.round(limit(a.crop.y, 0, p.height - 1));
  const width = Math.round(limit(a.crop.w, 1, p.width - x)),
    height = Math.round(limit(a.crop.h, 1, p.height - y));
  const data = new Uint8ClampedArray(width * height * 4);
  const key =
    a.removeColor && /^#[0-9a-f]{6}$/i.test(a.removeColor)
      ? [1, 3, 5].map((i) => parseInt(a.removeColor!.slice(i, i + 2), 16))
      : null;
  const contrast = (100 + limit(a.contrast, -100, 100)) / 100,
    sat = limit(a.saturation, 0, 200) / 100,
    brightness = 128 + limit(a.brightness, -100, 100) * 2.55,
    tolerance2 = 3 * limit(a.tolerance, 0, 255) ** 2;
  for (let row = 0; row < height; row++) {
    let src = ((y + row) * p.width + x) * 4,
      dst = row * width * 4;
    for (let col = 0; col < width; col++, src += 4, dst += 4) {
      let r = p.data[src],
        g = p.data[src + 1],
        b = p.data[src + 2],
        alpha = p.data[src + 3];
      if (
        key &&
        (r - key[0]) ** 2 + (g - key[1]) ** 2 + (b - key[2]) ** 2 <= tolerance2
      )
        alpha = 0;
      const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      r = (l + (r - l) * sat - 128) * contrast + brightness;
      g = (l + (g - l) * sat - 128) * contrast + brightness;
      b = (l + (b - l) * sat - 128) * contrast + brightness;
      if (a.effect === "grayscale")
        r = g = b = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      else if (a.effect === "sepia") {
        const oldR = r,
          oldG = g,
          oldB = b;
        r = 0.393 * oldR + 0.769 * oldG + 0.189 * oldB;
        g = 0.349 * oldR + 0.686 * oldG + 0.168 * oldB;
        b = 0.272 * oldR + 0.534 * oldG + 0.131 * oldB;
      } else if (a.effect === "invert") {
        r = 255 - r;
        g = 255 - g;
        b = 255 - b;
      }
      data[dst] = r;
      data[dst + 1] = g;
      data[dst + 2] = b;
      data[dst + 3] = alpha;
    }
  }
  return { width, height, data };
}
export async function decodeRaster(file: File): Promise<Pixels> {
  if (file.size > 20_000_000)
    throw Error("Image exceeds the 20 MB source limit");
  const bytes = new Uint8Array(await file.arrayBuffer()),
    mime = imageMime(bytes);
  if (!mime) throw Error("Unsupported image signature");
  const header = bytes.subarray(0, 260000);
  let binary = "";
  for (let i = 0; i < header.length; i += 16384)
    binary += String.fromCharCode(...header.subarray(i, i + 16384));
  const dim = imageDimensions("data:" + mime + ";base64," + btoa(binary));
  if (!dim || !dim.w || !dim.h || dim.w * dim.h > 32_000_000)
    throw Error("Invalid image or exceeds 32 megapixel source budget");
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale)),
      height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(bitmap, 0, 0, width, height);
    return { width, height, data: ctx.getImageData(0, 0, width, height).data };
  } finally {
    bitmap.close();
  }
}
export function pixelCanvas(p: Pixels) {
  const c = document.createElement("canvas");
  c.width = p.width;
  c.height = p.height;
  c.getContext("2d")!.putImageData(
    new ImageData(new Uint8ClampedArray(p.data), p.width, p.height),
    0,
    0,
  );
  return c;
}
export function imageShape(
  p: Pixels,
  name: string,
  maxW: number,
  maxH: number,
): Shape {
  const scale = Math.min(1, maxW / p.width, maxH / p.height),
    w = Math.max(1, p.width * scale),
    h = Math.max(1, p.height * scale);
  const data = pixelCanvas(p).toDataURL("image/png");
  if (data.length > 5_400_000)
    throw Error(
      "Edited image exceeds project image size limit; crop or reduce resolution.",
    );
  return {
    ...shape("image", (maxW - w) / 2, (maxH - h) / 2, w, h),
    name,
    imageData: data,
    fill: solid("none"),
    stroke: "none",
  };
}
/** Quantized, merged rectangular runs; deterministic editable filled paths, not an embedded bitmap. */
export function tracePixels(
  p: Pixels,
  maxSize = 128,
  levels = 4,
): { width: number; height: number; colors: Map<string, string[]> } {
  maxSize = Math.round(limit(maxSize, 16, 256));
  levels = Math.round(limit(levels, 2, 8));
  const scale = Math.min(1, maxSize / Math.max(p.width, p.height));
  const width = Math.max(1, Math.round(p.width * scale)),
    height = Math.max(1, Math.round(p.height * scale));
  const palette = new Map<string, string[]>();
  type Run = { x: number; y: number; w: number; h: number; color: string };
  let previous = new Map<string, Run>();
  function finish(run: Run) {
    const { x, y, w, h, color } = run,
      paths = palette.get(color) ?? [];
    paths.push(`M${x} ${y}h${w}v${h}h-${w}Z`);
    palette.set(color, paths);
  }
  const keyAt = (x: number, y: number) => {
    const index =
      (Math.min(p.height - 1, Math.floor(((y + 0.5) * p.height) / height)) *
        p.width +
        Math.min(p.width - 1, Math.floor(((x + 0.5) * p.width) / width))) *
      4;
    if (p.data[index + 3] < 128) return "";
    return (
      "#" +
      [0, 1, 2]
        .map((i) =>
          Math.round(
            (Math.round((p.data[index + i] * (levels - 1)) / 255) * 255) /
              (levels - 1),
          )
            .toString(16)
            .padStart(2, "0"),
        )
        .join("")
    );
  };
  for (let y = 0; y < height; y++) {
    const next = new Map<string, Run>();
    for (let x = 0; x < width; ) {
      const color = keyAt(x, y);
      let end = x + 1;
      while (end < width && keyAt(end, y) === color) end++;
      if (color) {
        const key = `${x}:${end - x}:${color}`,
          run = previous.get(key);
        next.set(
          key,
          run ? { ...run, h: run.h + 1 } : { x, y, w: end - x, h: 1, color },
        );
        previous.delete(key);
      }
      x = end;
    }
    previous.forEach(finish);
    previous = next;
  }
  previous.forEach(finish);
  return { width, height, colors: palette };
}
export function vectorShapes(
  p: Pixels,
  name: string,
  maxW: number,
  maxH: number,
  resolution: number,
  levels: number,
): Shape[] {
  const t = tracePixels(p, resolution, levels);
  const w = Math.max(1, Math.min(p.width, maxW, (p.width * maxH) / p.height)),
    h = Math.max(1, (w * p.height) / p.width);
  const sx = w / t.width,
    sy = h / t.height;
  // True compound regions keep geometry editable across resize, boolean and GPU paths.
  const result: Shape[] = [];
  const quant = (n: number) => Math.round(n * 1000) / 1000;
  for (const [color, runs] of t.colors) {
    for (let start = 0; start < runs.length; start += 1000) {
      const rects = runs.slice(start, start + 1000).map((run) => {
        const m = /^M(\d+) (\d+)h(\d+)v(\d+)h-\d+Z$/.exec(run)!;
        const [x, y, rw, rh] = m.slice(1).map(Number);
        return { x: x * sx, y: y * sy, rw: rw * sx, rh: rh * sy };
      });
      const left = Math.min(...rects.map((r) => r.x)),
        top = Math.min(...rects.map((r) => r.y));
      const right = Math.max(...rects.map((r) => r.x + r.rw)),
        bottom = Math.max(...rects.map((r) => r.y + r.rh));
      const regions: NonNullable<Shape["regions"]> = rects.map((r) => {
        const x = quant(r.x - left),
          y = quant(r.y - top),
          x2 = quant(r.x + r.rw - left),
          y2 = quant(r.y + r.rh - top);
        return [
          [
            [x, y],
            [x2, y],
            [x2, y2],
            [x, y2],
            [x, y],
          ],
        ];
      });
      result.push({
        ...shape(
          "path",
          (maxW - w) / 2 + left,
          (maxH - h) / 2 + top,
          Math.max(1, right - left),
          Math.max(1, bottom - top),
        ),
        name: `${name} · ${color}${start ? " / " + (start / 1000 + 1) : ""}`,
        regions,
        evenOdd: true,
        fill: solid(color),
        stroke: "none",
        closed: true,
      });
    }
  }
  return result;
}
