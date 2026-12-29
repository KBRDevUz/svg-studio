// Approximate Kubelka-Munk two-flux reflectance inversion per linear-RGB
// channel. This is not a measured spectral pigment database. The stable
// inverse avoids catastrophic cancellation for dense, dark pigment.
export function reflectanceDensity(v: number) {
  const s = Math.max(0, Math.min(1, v / 255)),
    r = Math.max(
      0.0005,
      s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4,
    );
  return ((1 - r) * (1 - r)) / (2 * r);
}
export const pigmentDensities = Float64Array.from({ length: 256 }, (_, i) =>
  reflectanceDensity(i),
);
export function densityReflectance(k: number) {
  k = Math.max(0, k);
  const r = 1 / (1 + k + Math.sqrt(k * (k + 2)));
  const s = r <= 0.0031308 ? 12.92 * r : 1.055 * r ** (1 / 2.4) - 0.055;
  return 255 * Math.max(0, Math.min(1, s));
}
export function mixPigment(a: number, b: number, t: number) {
  if (t <= 0 || a === b) return a;
  if (t >= 1) return b;
  return densityReflectance(
    reflectanceDensity(a) * (1 - t) + reflectanceDensity(b) * t,
  );
}
export type WetPhysics = {
  paperAbsorption?: number;
  granulation?: number;
  tiltX?: number;
  tiltY?: number;
};
export function paperPore(x: number, y: number) {
  // deterministic integer noise: reproducible undo/redo and no RNG drift.
  let n = Math.imul(x + 1327, 374761393) ^ Math.imul(y + 9929, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
