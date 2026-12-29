import type { Point } from "./model";
const mid = (a: Point, b: Point): Point => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
});
const dist = (p: Point, a: Point, b: Point) => {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    t =
      dx || dy
        ? Math.min(
            1,
            Math.max(
              0,
              ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy),
            ),
          )
        : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
};
export function flattenPath(
  points: Point[],
  closed: boolean,
  tolerance = 0.25,
): Point[] {
  if (!points.length) return [];
  const out: Point[] = [{ x: points[0].x, y: points[0].y }],
    max = 20000;
  function emit(p: Point) {
    if (out.length >= max)
      throw Error("Curve tessellation point budget exceeded");
    out.push({ x: p.x, y: p.y });
  }
  function split(a: Point, b: Point, c: Point, d: Point, level: number) {
    if (
      level >= 20 ||
      (dist(b, a, d) <= tolerance && dist(c, a, d) <= tolerance)
    ) {
      emit(d);
      return;
    }
    const ab = mid(a, b),
      bc = mid(b, c),
      cd = mid(c, d),
      abc = mid(ab, bc),
      bcd = mid(bc, cd),
      p = mid(abc, bcd);
    split(a, ab, abc, p, level + 1);
    split(p, bcd, cd, d, level + 1);
  }
  if (!Number.isFinite(tolerance) || tolerance < 0.001 || tolerance > 100)
    throw Error("Invalid tessellation tolerance");
  for (let i = 0; i < points.length - (closed ? 0 : 1); i++) {
    const a = points[i],
      b = points[(i + 1) % points.length];
    split(
      a,
      { x: a.x + (a.outX ?? 0), y: a.y + (a.outY ?? 0) },
      { x: b.x + (b.inX ?? 0), y: b.y + (b.inY ?? 0) },
      b,
      0,
    );
  }
  if (closed) out.pop();
  return out;
}
export function localPoint(
  s: {
    x: number;
    y: number;
    w: number;
    h: number;
    rotation: number;
    appearance?: { flipX?: boolean; flipY?: boolean };
  },
  p: Point,
): Point {
  const a = (-s.rotation * Math.PI) / 180,
    x = p.x - s.x - s.w / 2,
    y = p.y - s.y - s.h / 2;
  return {
    x:
      (x * Math.cos(a) - y * Math.sin(a)) * (s.appearance?.flipX ? -1 : 1) +
      s.w / 2,
    y:
      (x * Math.sin(a) + y * Math.cos(a)) * (s.appearance?.flipY ? -1 : 1) +
      s.h / 2,
  };
}
