const clamp = (v: number, min: number, max: number) =>
  Math.max(min, Math.min(max, v));
export const easings = [
  "linear",
  "ease-in",
  "ease-out",
  "ease-in-out",
  "hold",
  "smooth",
  "custom",
] as const;
export type Easing = (typeof easings)[number];
export type Bezier = [number, number, number, number];
export const presets: Record<
  Exclude<Easing, "linear" | "hold" | "custom">,
  Bezier
> = {
  "ease-in": [0.42, 0, 1, 1],
  "ease-out": [0, 0, 0.58, 1],
  "ease-in-out": [0.42, 0, 0.58, 1],
  smooth: [0.25, 0.1, 0.25, 1],
};
const cubic = (t: number, a: number, b: number) =>
  3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t * t * b + t * t * t;
export function ease(
  t: number,
  easing: Easing = "linear",
  custom?: Bezier,
): number {
  t = clamp(t, 0, 1);
  if (t === 0 || t === 1 || easing === "linear") return t;
  if (easing === "hold") return 0;
  const [x1, y1, x2, y2] =
    easing === "custom" ? (custom ?? presets.smooth) : presets[easing];
  let lo = 0,
    hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (cubic(mid, x1, x2) < t) lo = mid;
    else hi = mid;
  }
  return cubic((lo + hi) / 2, y1, y2);
}
