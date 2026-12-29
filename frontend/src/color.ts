import { clamp, Shape, Paint } from "./model";
export type RGB = [number, number, number];
export type ColorMode =
  | "RGB"
  | "HSL"
  | "HSV"
  | "HWB"
  | "CMYK"
  | "LAB"
  | "LCH"
  | "OKLab"
  | "OKLCH";
export const modes: Record<
  ColorMode,
  { channels: string[]; ranges: [number, number][]; step: number }
> = {
  RGB: {
    channels: ["R", "G", "B"],
    ranges: [
      [0, 255],
      [0, 255],
      [0, 255],
    ],
    step: 1,
  },
  HSL: {
    channels: ["H", "S", "L"],
    ranges: [
      [0, 360],
      [0, 100],
      [0, 100],
    ],
    step: 0.1,
  },
  HSV: {
    channels: ["H", "S", "V"],
    ranges: [
      [0, 360],
      [0, 100],
      [0, 100],
    ],
    step: 0.1,
  },
  HWB: {
    channels: ["H", "W", "B"],
    ranges: [
      [0, 360],
      [0, 100],
      [0, 100],
    ],
    step: 0.1,
  },
  CMYK: {
    channels: ["C", "M", "Y", "K"],
    ranges: [
      [0, 100],
      [0, 100],
      [0, 100],
      [0, 100],
    ],
    step: 0.1,
  },
  LAB: {
    channels: ["L", "a", "b"],
    ranges: [
      [0, 100],
      [-160, 160],
      [-160, 160],
    ],
    step: 0.1,
  },
  LCH: {
    channels: ["L", "C", "H"],
    ranges: [
      [0, 100],
      [0, 200],
      [0, 360],
    ],
    step: 0.1,
  },
  OKLab: {
    channels: ["L", "a", "b"],
    ranges: [
      [0, 100],
      [-0.5, 0.5],
      [-0.5, 0.5],
    ],
    step: 0.001,
  },
  OKLCH: {
    channels: ["L", "C", "H"],
    ranges: [
      [0, 100],
      [0, 0.5],
      [0, 360],
    ],
    step: 0.001,
  },
};
const cyc = (n: number) => ((n % 360) + 360) % 360;
export function rgb(hex: string): RGB {
  const v = hex.replace("#", "");
  const full =
    v.length === 3
      ? v
          .split("")
          .map((c) => c + c)
          .join("")
      : v;
  if (!/^[0-9a-f]{6}$/i.test(full)) throw Error("Invalid HEX color");
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255) as RGB;
}
export const hex = (c: RGB) =>
  "#" +
  c
    .map((n) =>
      Math.round(clamp(n, 0, 1) * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");
const linear = (s: number) =>
  s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
const srgb = (s: number) =>
  s <= 0.0031308 ? s * 12.92 : 1.055 * s ** (1 / 2.4) - 0.055;
function hsv(c: RGB): RGB {
  const [r, g, b] = c,
    max = Math.max(...c),
    min = Math.min(...c),
    d = max - min;
  let h = 0;
  if (d)
    h = max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [cyc(h * 60), max ? d / max : 0, max];
}
function fromHSV(h: number, s: number, v: number): RGB {
  h = cyc(h) / 60;
  const c = v * s,
    x = c * (1 - Math.abs((h % 2) - 1)),
    m = v - c;
  const a: RGB =
    h < 1
      ? [c, x, 0]
      : h < 2
        ? [x, c, 0]
        : h < 3
          ? [0, c, x]
          : h < 4
            ? [0, x, c]
            : h < 5
              ? [x, 0, c]
              : [c, 0, x];
  return a.map((v) => v + m) as RGB;
}
function lab(c: RGB): RGB {
  const [r, g, b] = c.map(linear);
  const q = [
    (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047,
    0.2126729 * r + 0.7151522 * g + 0.072175 * b,
    (0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883,
  ].map((n) =>
    n > 216 / 24389 ? Math.cbrt(n) : ((24389 / 27) * n + 16) / 116,
  );
  return [116 * q[1] - 16, 500 * (q[0] - q[1]), 200 * (q[1] - q[2])];
}
function fromLab([l, a, b]: RGB): RGB {
  const fy = (l + 16) / 116,
    fx = fy + a / 500,
    fz = fy - b / 200;
  const f = (v: number) =>
    v ** 3 > 216 / 24389 ? v ** 3 : ((116 * v - 16) * 27) / 24389;
  const x = 0.95047 * f(fx),
    y = f(fy),
    z = 1.08883 * f(fz);
  return [
    3.2404542 * x - 1.5371385 * y - 0.4985314 * z,
    -0.969266 * x + 1.8760108 * y + 0.041556 * z,
    0.0556434 * x - 0.2040259 * y + 1.0572252 * z,
  ].map(srgb) as RGB;
}
function okLab(c: RGB): RGB {
  const [r, g, b] = c.map(linear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b),
    m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
    s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}
function fromOK([L, A, B]: RGB): RGB {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3,
    m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3,
    s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map(srgb) as RGB;
}
export function channels(color: string, mode: ColorMode): number[] {
  const c = rgb(color),
    [h, s, v] = hsv(c),
    min = Math.min(...c),
    max = Math.max(...c),
    l = (max + min) / 2;
  switch (mode) {
    case "RGB":
      return c.map((n) => n * 255);
    case "HSV":
      return [h, s * 100, v * 100];
    case "HSL":
      return [
        h,
        l === 0 || l === 1
          ? 0
          : ((max - min) / (1 - Math.abs(2 * l - 1))) * 100,
        l * 100,
      ];
    case "HWB":
      return [h, min * 100, (1 - max) * 100];
    case "CMYK": {
      const k = 1 - max;
      return k === 1
        ? [0, 0, 0, 100]
        : [...c.map((n) => ((1 - n - k) / (1 - k)) * 100), k * 100];
    }
    case "LAB":
      return lab(c);
    case "LCH": {
      const [L, a, b] = lab(c);
      return [L, Math.hypot(a, b), cyc((Math.atan2(b, a) * 180) / Math.PI)];
    }
    case "OKLab": {
      const [L, a, b] = okLab(c);
      return [L * 100, a, b];
    }
    case "OKLCH": {
      const [L, a, b] = okLab(c);
      return [
        L * 100,
        Math.hypot(a, b),
        cyc((Math.atan2(b, a) * 180) / Math.PI),
      ];
    }
  }
}
export function fromChannels(mode: ColorMode, c: number[]): string {
  const [a, b, d, k = 0] = c;
  switch (mode) {
    case "RGB":
      return hex([a / 255, b / 255, d / 255]);
    case "HSV":
      return hex(fromHSV(a, b / 100, d / 100));
    case "HSL": {
      const l = d / 100,
        s = b / 100,
        v = l + s * Math.min(l, 1 - l);
      return hex(fromHSV(a, v === 0 ? 0 : 2 * (1 - l / v), v));
    }
    case "HWB": {
      let w = b / 100,
        bl = d / 100;
      if (w + bl > 1) {
        const sum = w + bl;
        w /= sum;
        bl /= sum;
      }
      return hex(fromHSV(a, 1, 1).map((n) => n * (1 - w - bl) + w) as RGB);
    }
    case "CMYK":
      return hex([a, b, d].map((n) => (1 - n / 100) * (1 - k / 100)) as RGB);
    case "LAB":
      return hex(fromLab([a, b, d]));
    case "LCH":
      return hex(
        fromLab([
          a,
          b * Math.cos((d * Math.PI) / 180),
          b * Math.sin((d * Math.PI) / 180),
        ]),
      );
    case "OKLab":
      return hex(fromOK([a / 100, b, d]));
    case "OKLCH":
      return hex(
        fromOK([
          a / 100,
          b * Math.cos((d * Math.PI) / 180),
          b * Math.sin((d * Math.PI) / 180),
        ]),
      );
  }
}
export function contrast(a: string, b: string): number {
  const lum = (c: string) =>
    rgb(c)
      .map(linear)
      .reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
  const [x, y] = [lum(a), lum(b)].sort((a, b) => b - a);
  return (x + 0.05) / (y + 0.05);
}
export type Harmony =
  | "analogous"
  | "complementary"
  | "triadic"
  | "tetradic"
  | "split"
  | "monochrome";
export function harmony(color: string, kind: Harmony): string[] {
  const [h, s, l] = channels(color, "HSL");
  if (kind === "monochrome")
    return [15, 30, 45, 60, 75, 90].map((v) => fromChannels("HSL", [h, s, v]));
  const offsets = {
    analogous: [-45, -22, 0, 22, 45],
    complementary: [0, 180],
    triadic: [0, 120, 240],
    tetradic: [0, 90, 180, 270],
    split: [0, 150, 210],
  }[kind];
  return offsets.map((a) => fromChannels("HSL", [cyc(h + a), s, l]));
}
export const mix = (a: string, b: string, t: number) =>
  hex(rgb(a).map((v, i) => v * (1 - t) + rgb(b)[i] * t) as RGB);
export function documentColors(shapes: Shape[]): string[] {
  const values = new Set<string>();
  for (const s of shapes) {
    if (s.fill.kind === "solid") {
      if (s.fill.color !== "none") values.add(hex(rgb(s.fill.color)));
    } else for (const st of s.fill.stops) values.add(hex(rgb(st.color)));
    if (s.stroke !== "none") values.add(hex(rgb(s.stroke)));
  }
  return [...values];
}
export function replaceColor(
  shapes: Shape[],
  old: string,
  next: string,
): Shape[] {
  const match = (c: string) => c !== "none" && hex(rgb(c)) === hex(rgb(old));
  return shapes.map((s) => {
    if (s.locked) return s;
    const fill: Paint =
      s.fill.kind === "solid"
        ? { ...s.fill, color: match(s.fill.color) ? next : s.fill.color }
        : {
            ...s.fill,
            stops: s.fill.stops.map((t) => ({
              ...t,
              color: match(t.color) ? next : t.color,
            })),
          };
    return { ...s, fill, stroke: match(s.stroke) ? next : s.stroke };
  });
}
export async function extractPalette(file: File, count = 8): Promise<string[]> {
  if (
    file.size > 20_000_000 ||
    ![
      "image/png",
      "image/jpeg",
      "image/webp",
      "image/gif",
      "image/avif",
      "image/bmp",
    ].includes(file.type)
  )
    throw Error(
      "Choose a PNG, JPEG, WebP, GIF, AVIF or BMP image under 20 MB.",
    );
  const bmp = await createImageBitmap(file, {
    resizeWidth: 128,
    resizeHeight: 128,
    resizeQuality: "high",
  });
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(bmp, 0, 0, 128, 128);
    const arr = ctx.getImageData(0, 0, 128, 128).data,
      bins = new Map<string, { n: number; r: number; g: number; b: number }>();
    for (let i = 0; i < arr.length; i += 4) {
      if (arr[i + 3] < 100) continue;
      const [r, g, b] = [arr[i], arr[i + 1], arr[i + 2]],
        k = [r >> 5, g >> 5, b >> 5].join(",");
      const x = bins.get(k) ?? { n: 0, r: 0, g: 0, b: 0 };
      x.n++;
      x.r += r;
      x.g += g;
      x.b += b;
      bins.set(k, x);
    }
    return [...bins.values()]
      .sort((a, b) => b.n - a.n)
      .slice(0, count)
      .map((x) => hex([x.r / x.n / 255, x.g / x.n / 255, x.b / x.n / 255]));
  } finally {
    bmp.close();
  }
}
