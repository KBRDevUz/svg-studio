export type BrushTip =
  | "round"
  | "oval"
  | "square"
  | "diamond"
  | "triangle"
  | "star"
  | "bristle";
export type BrushConfig = {
  name: string;
  category: string;
  tip: BrushTip;
  size: number;
  opacity: number;
  spacing: number;
  aspect: number;
  angle: number;
  scatter: number;
  jitter: number;
  density: number;
  taper: number;
  pressure: number;
  smoothing: number;
  grain: number;
};
export type BrushSample = {
  x: number;
  y: number;
  pressure: number;
  tilt: number;
};
export type BrushStroke = {
  config: BrushConfig;
  samples: BrushSample[];
  seed: number;
};
const ranges: Record<string, [number, number]> = {
  size: [1, 240],
  opacity: [0.01, 1],
  spacing: [0.05, 2],
  aspect: [0.05, 1],
  angle: [-360, 360],
  scatter: [0, 3],
  jitter: [0, 180],
  density: [1, 12],
  taper: [0, 1],
  pressure: [0, 1],
  smoothing: [0, 1],
  grain: [0, 1],
};
export function isBrushConfig(v: unknown): v is BrushConfig {
  if (!v || typeof v !== "object") return false;
  const c = v as Record<string, unknown>;
  return (
    typeof c.name === "string" &&
    c.name.length > 0 &&
    c.name.length <= 80 &&
    typeof c.category === "string" &&
    c.category.length <= 80 &&
    [
      "round",
      "oval",
      "square",
      "diamond",
      "triangle",
      "star",
      "bristle",
    ].includes(String(c.tip)) &&
    Object.entries(ranges).every(
      ([k, [a, b]]) =>
        typeof c[k] === "number" &&
        Number.isFinite(c[k]) &&
        Number(c[k]) >= a &&
        Number(c[k]) <= b,
    ) &&
    Number.isInteger(c.density)
  );
}
export function isBrushStroke(v: unknown): v is BrushStroke {
  if (!v || typeof v !== "object") return false;
  const b = v as BrushStroke;
  return (
    isBrushConfig(b.config) &&
    Number.isInteger(b.seed) &&
    b.seed >= 0 &&
    b.seed <= 0xffffffff &&
    Array.isArray(b.samples) &&
    b.samples.length > 0 &&
    b.samples.length <= 5000 &&
    b.samples.every(
      (p) =>
        p &&
        [p.x, p.y, p.pressure, p.tilt].every(Number.isFinite) &&
        Math.abs(p.x) <= 1e7 &&
        Math.abs(p.y) <= 1e7 &&
        p.pressure >= 0 &&
        p.pressure <= 1 &&
        Math.abs(p.tilt) <= 360,
    )
  );
}
