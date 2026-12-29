import type {
  BrushConfig,
  BrushSample,
  BrushStroke,
  BrushTip,
} from "./brushTypes";
import { shape, solid, Shape, clamp } from "./model";
type PresetRow = [
  name: string,
  category: string,
  tip: BrushTip,
  size: number,
  spacing: number,
  aspect: number,
  scatter: number,
  density: number,
  opacity: number,
  taper: number,
  grain: number,
];
const rows: PresetRow[] = [
  ["Basic Round", "Basic", "round", 18, 0.16, 1, 0, 1, 1, 0, 0],
  ["Hard Round", "Basic", "round", 24, 0.08, 1, 0, 1, 1, 0.1, 0],
  ["Soft Round", "Basic", "round", 42, 0.2, 1, 0.15, 2, 0.28, 0.35, 0.1],
  ["Fine Pencil", "Basic", "round", 3, 0.14, 0.9, 0.1, 1, 0.92, 0.5, 0.15],
  ["Mechanical Pencil", "Basic", "round", 2, 0.1, 1, 0, 1, 1, 0, 0],
  ["Ink Pen", "Basic", "round", 9, 0.1, 0.85, 0, 1, 1, 0.8, 0],
  ["Monoline", "Basic", "round", 12, 0.07, 1, 0, 1, 1, 0, 0],
  ["Technical Pen", "Basic", "square", 5, 0.13, 0.8, 0, 1, 0.94, 0, 0],
  ["Calligraphy Pen", "Basic", "oval", 24, 0.12, 0.18, 0, 1, 1, 0.55, 0],
  ["Chisel Marker", "Basic", "square", 29, 0.12, 0.32, 0, 1, 0.9, 0.08, 0],
  ["Watercolor", "Painting", "oval", 58, 0.24, 0.65, 0.4, 4, 0.17, 0.5, 0.28],
  [
    "Oil Paint",
    "Painting",
    "bristle",
    42,
    0.14,
    0.72,
    0.12,
    4,
    0.94,
    0.16,
    0.12,
  ],
  ["Acrylic", "Painting", "square", 31, 0.1, 0.75, 0.08, 2, 0.92, 0.25, 0.06],
  [
    "Dry Brush",
    "Painting",
    "bristle",
    36,
    0.25,
    0.22,
    0.5,
    6,
    0.72,
    0.45,
    0.65,
  ],
  ["Wet Brush", "Painting", "oval", 48, 0.14, 0.72, 0.1, 3, 0.55, 0.74, 0.12],
  [
    "Bristle Brush",
    "Painting",
    "bristle",
    25,
    0.18,
    0.32,
    0.3,
    5,
    0.85,
    0.24,
    0.25,
  ],
  ["Fan Brush", "Painting", "bristle", 50, 0.25, 0.12, 0.6, 8, 0.68, 0.4, 0.3],
  ["Flat Brush", "Painting", "square", 48, 0.13, 0.18, 0, 1, 0.95, 0.15, 0.03],
  [
    "Texture Brush",
    "Painting",
    "diamond",
    28,
    0.42,
    0.7,
    0.65,
    5,
    0.76,
    0.3,
    0.48,
  ],
  [
    "Blending Brush",
    "Painting",
    "round",
    60,
    0.13,
    1,
    0.16,
    4,
    0.12,
    0.8,
    0.06,
  ],
  [
    "Charcoal",
    "Traditional",
    "bristle",
    24,
    0.28,
    0.5,
    0.5,
    5,
    0.77,
    0.38,
    0.55,
  ],
  ["Graphite", "Traditional", "oval", 14, 0.2, 0.28, 0.25, 3, 0.66, 0.32, 0.32],
  ["Chalk", "Traditional", "square", 25, 0.29, 0.8, 0.32, 4, 0.7, 0.15, 0.45],
  ["Pastel", "Traditional", "oval", 32, 0.16, 0.72, 0.18, 3, 0.81, 0.33, 0.25],
  ["Crayon", "Traditional", "round", 18, 0.22, 0.7, 0.25, 3, 0.8, 0.4, 0.42],
  ["Sponge", "Traditional", "round", 50, 0.6, 1, 1.1, 9, 0.52, 0.1, 0.63],
  [
    "Grain Brush",
    "Traditional",
    "square",
    18,
    0.48,
    0.6,
    1,
    8,
    0.66,
    0.2,
    0.77,
  ],
  [
    "Paper Texture Brush",
    "Traditional",
    "diamond",
    39,
    0.67,
    0.44,
    1.2,
    7,
    0.33,
    0.2,
    0.75,
  ],
  ["Spray Brush", "Creative", "round", 24, 0.5, 1, 2, 12, 0.66, 0.3, 0.75],
  [
    "Splatter Brush",
    "Creative",
    "round",
    55,
    0.95,
    1,
    2.8,
    10,
    0.85,
    0.15,
    0.68,
  ],
  [
    "Scatter Brush",
    "Creative",
    "triangle",
    22,
    0.68,
    1,
    1.7,
    8,
    0.9,
    0.15,
    0.3,
  ],
  ["Pattern Brush", "Creative", "diamond", 28, 0.95, 0.78, 0.05, 1, 0.9, 0, 0],
  ["Stamp Brush", "Creative", "star", 40, 1.3, 1, 0, 1, 1, 0, 0],
  ["Ribbon Brush", "Creative", "oval", 40, 0.09, 0.1, 0, 1, 0.95, 0.65, 0],
  ["Rope Brush", "Creative", "diamond", 15, 0.5, 0.75, 0, 2, 0.9, 0.1, 0.1],
  [
    "Hair Brush",
    "Creative",
    "bristle",
    16,
    0.08,
    0.07,
    0.05,
    6,
    0.83,
    0.8,
    0.2,
  ],
  [
    "Fur Brush",
    "Creative",
    "bristle",
    24,
    0.36,
    0.08,
    0.85,
    8,
    0.79,
    0.72,
    0.32,
  ],
  ["Smoke Brush", "Creative", "oval", 80, 0.45, 0.5, 1.1, 4, 0.14, 0.85, 0.17],
  ["Cloud Brush", "Creative", "round", 92, 0.62, 1, 0.62, 5, 0.22, 0.65, 0.14],
  ["Star Brush", "Creative", "star", 23, 0.75, 1, 1.3, 3, 1, 0.35, 0.35],
  ["Sparkle Brush", "Creative", "star", 12, 1.1, 0.65, 2, 6, 0.85, 0.45, 0.48],
  ["Glow Brush", "Creative", "round", 48, 0.12, 1, 0.16, 2, 0.16, 0.42, 0.05],
  ["Neon Brush", "Creative", "oval", 13, 0.1, 0.7, 0, 1, 0.95, 0.1, 0],
  [
    "Particle Brush",
    "Creative",
    "triangle",
    14,
    0.6,
    0.8,
    2.5,
    10,
    0.77,
    0.8,
    0.72,
  ],
  [
    "Custom Image Brush",
    "Creative",
    "square",
    44,
    0.8,
    0.8,
    0.2,
    1,
    0.85,
    0.2,
    0.05,
  ],
  [
    "Custom Vector Brush",
    "Creative",
    "diamond",
    36,
    0.73,
    0.54,
    0.15,
    1,
    1,
    0.22,
    0,
  ],
  [
    "Noise Brush",
    "Creative",
    "square",
    12,
    0.35,
    0.55,
    2.2,
    12,
    0.5,
    0.3,
    0.88,
  ],
  ["Pixel Brush", "Creative", "square", 8, 1, 1, 0, 1, 1, 0, 0],
];
// Vector approximations: each preset drives the same deterministic geometric engine.
export const brushPresets: BrushConfig[] = rows.map(
  (
    [
      name,
      category,
      tip,
      size,
      spacing,
      aspect,
      scatter,
      density,
      opacity,
      taper,
      grain,
    ],
    i,
  ) => ({
    name,
    category,
    tip,
    size,
    spacing,
    aspect,
    scatter,
    density,
    opacity,
    taper,
    grain,
    angle: tip === "oval" || tip === "bristle" ? (i % 2 ? 35 : 65) : 0,
    jitter: scatter * 30,
    pressure: name === "Monoline" || name === "Pixel Brush" ? 0 : 0.75,
    smoothing: category === "Basic" ? 0.5 : 0.25,
  }),
);
const randomGenerator = (seed: number) => {
  let x = seed || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
};
function smooth(samples: BrushSample[], amount: number) {
  return samples.map((p, i) => {
    if (!i || i === samples.length - 1) return p;
    const a = samples[i - 1],
      b = samples[i + 1];
    return {
      ...p,
      x: p.x * (1 - amount) + ((a.x + b.x) * amount) / 2,
      y: p.y * (1 - amount) + ((a.y + b.y) * amount) / 2,
    };
  });
}
function resample(points: BrushSample[], step: number): BrushSample[] {
  const result = [points[0]];
  let left = step;
  for (let i = 1; i < points.length; i++) {
    let a = points[i - 1],
      b = points[i],
      dx = b.x - a.x,
      dy = b.y - a.y,
      dist = Math.hypot(dx, dy);
    while (dist >= left && result.length < 1500) {
      const t = left / dist;
      a = {
        x: a.x + dx * t,
        y: a.y + dy * t,
        pressure: a.pressure + (b.pressure - a.pressure) * t,
        tilt: a.tilt + (b.tilt - a.tilt) * t,
      };
      result.push(a);
      dx = b.x - a.x;
      dy = b.y - a.y;
      dist = Math.hypot(dx, dy);
      left = step;
    }
    left -= dist;
    if (result.length >= 1500) break;
  }
  if (points.length > 1 && result.length < 1500)
    result.push(points[points.length - 1]);
  return result;
}
type Dab = {
  x: number;
  y: number;
  rx: number;
  ry: number;
  angle: number;
  tip: BrushTip;
};
function vertices(d: Dab): [number, number][] {
  const sides =
    d.tip === "triangle"
      ? 3
      : d.tip === "square" || d.tip === "diamond"
        ? 4
        : d.tip === "star"
          ? 10
          : 12;
  const a = (d.angle * Math.PI) / 180,
    cos = Math.cos(a),
    sin = Math.sin(a);
  return Array.from({ length: sides }, (_, i) => {
    const theta =
        (i * Math.PI * 2) / sides + (d.tip === "square" ? Math.PI / 4 : 0),
      r = d.tip === "star" && i % 2 ? 0.42 : 1;
    const x = Math.cos(theta) * d.rx * r,
      y = Math.sin(theta) * d.ry * r;
    return [d.x + x * cos - y * sin, d.y + x * sin + y * cos];
  });
}
export function makeBrushStroke(
  samples: BrushSample[],
  config: BrushConfig,
  color: string,
  seed = 0,
): Shape {
  if (!samples.length) throw Error("Brush needs at least one sample");
  const rand = randomGenerator(seed),
    pts = resample(
      smooth(samples, config.smoothing),
      Math.max(0.4, config.size * config.spacing),
    ),
    polys: [number, number][][] = [];
  for (let i = 0; i < pts.length && polys.length < 750; i++) {
    const p = pts[i],
      t = i / Math.max(1, pts.length - 1),
      taper = 1 - config.taper * (1 - Math.min(1, Math.min(t, 1 - t) * 5));
    const pressure =
        1 - config.pressure + config.pressure * Math.max(0.15, p.pressure),
      radius = Math.max(0.25, config.size * 0.5 * taper * pressure);
    for (let j = 0; j < config.density && polys.length < 750; j++) {
      const offset = (j === 0 ? 0 : rand()) * config.scatter * radius,
        phi = rand() * Math.PI * 2,
        grain = 1 - config.grain * rand(),
        r = Math.max(
          0.2,
          (radius * grain) /
            (config.density > 3 ? Math.sqrt(config.density) * 0.7 : 1),
        );
      const angle =
        config.angle + (rand() - 0.5) * config.jitter + p.tilt * 0.15;
      polys.push(
        vertices({
          x: p.x + Math.cos(phi) * offset,
          y: p.y + Math.sin(phi) * offset,
          rx: r,
          ry:
            r *
            (config.tip === "bristle"
              ? Math.min(0.14, config.aspect)
              : config.aspect),
          angle,
          tip: config.tip,
        }),
      );
    }
  }
  let x = Infinity,
    y = Infinity,
    r = -Infinity,
    b = -Infinity;
  for (const polygon of polys)
    for (const p of polygon) {
      x = Math.min(x, p[0]);
      y = Math.min(y, p[1]);
      r = Math.max(r, p[0]);
      b = Math.max(b, p[1]);
    }
  // Integer hundredths keep documents compact; overlapping dabs use nonzero winding.
  const fmt = (v: number) => Math.round(v * 100) / 100;
  const data = polys
    .map(
      (p) =>
        p
          .map(([a, c], i) => (i ? "L" : "M") + fmt(a - x) + " " + fmt(c - y))
          .join(" ") + " Z",
    )
    .join(" ");
  const base = shape("path", x, y, Math.max(1, r - x), Math.max(1, b - y));
  const brush: BrushStroke = {
    config: { ...config },
    samples: samples.map((p) => ({ ...p, x: p.x - x, y: p.y - y })),
    seed,
  };
  return {
    ...base,
    name: config.name,
    fill: solid(color),
    stroke: "none",
    strokeWidth: 0,
    opacity: config.opacity,
    closed: true,
    d: data,
    brush,
  };
}
export function regenerateBrush(s: Shape, config: BrushConfig): Shape {
  if (!s.brush) throw Error("Not an editable brush stroke");
  const next = makeBrushStroke(
    s.brush.samples.map((p) => ({ ...p, x: p.x + s.x, y: p.y + s.y })),
    config,
    s.fill.kind === "solid" ? s.fill.color : "#8470ef",
    s.brush.seed,
  );
  return {
    ...next,
    id: s.id,
    name: s.name,
    rotation: s.rotation,
    hidden: s.hidden,
    locked: s.locked,
    groupPath: s.groupPath,
    fill: s.fill,
    stroke: s.stroke,
    strokeWidth: s.strokeWidth,
  };
}
