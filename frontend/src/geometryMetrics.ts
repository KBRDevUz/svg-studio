import type { Shape, Point } from "./model";
import { polygonPoints, resize } from "./model";
import { bounds, worldPoint, type Bounds } from "./geometry";
import { flattenPath } from "./curveMath";
import { parseSvgPath } from "./svgPath";

export function resizeAnchored(s: Shape, width: number, height: number): Shape {
  const anchor = worldPoint(s, { x: 0, y: 0 }),
    next = resize(s, width, height),
    moved = worldPoint(next, { x: 0, y: 0 });
  return {
    ...next,
    x: next.x + anchor.x - moved.x,
    y: next.y + anchor.y - moved.y,
  };
}
const evaluate = (a: number, b: number, c: number, d: number, t: number) => {
  const u = 1 - t;
  return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
};
function extrema(a: number, b: number, c: number, d: number): number[] {
  // Translation-independent derivative coefficients of the cubic.
  const A = -a + 3 * b - 3 * c + d,
    B = 2 * (a - 2 * b + c),
    C = b - a;
  const epsilon = 1e-12 * Math.max(1, Math.abs(A), Math.abs(B), Math.abs(C));
  if (Math.abs(A) < epsilon)
    return Math.abs(B) < epsilon ? [] : [-C / B].filter((t) => t > 0 && t < 1);
  const delta = B * B - 4 * A * C;
  if (delta < 0) return [];
  const root = Math.sqrt(delta),
    q = -0.5 * (B + (B < 0 ? -root : root));
  return (q === 0 ? [-B / (2 * A)] : [q / A, C / q]).filter(
    (t) => t > 0 && t < 1,
  );
}
function pathBounds(
  s: Shape,
  points: Point[],
  closed: boolean,
  include: (p: Point) => void,
) {
  if (!points.length) return;
  include(worldPoint(s, points[0]));
  for (let i = 0; i < points.length - (closed ? 0 : 1); i++) {
    const a = points[i],
      d = points[(i + 1) % points.length],
      p = worldPoint(s, a),
      q = worldPoint(s, { x: a.x + (a.outX ?? 0), y: a.y + (a.outY ?? 0) }),
      r = worldPoint(s, { x: d.x + (d.inX ?? 0), y: d.y + (d.inY ?? 0) }),
      v = worldPoint(s, d);
    include(v);
    for (const t of [
      ...extrema(p.x, q.x, r.x, v.x),
      ...extrema(p.y, q.y, r.y, v.y),
    ])
      include({
        x: evaluate(p.x, q.x, r.x, v.x, t),
        y: evaluate(p.y, q.y, r.y, v.y, t),
      });
  }
}
/** Geometric outline only: no stroke, masks, shadow, text glyph effects. */
export function outlineBounds(s: Shape): Bounds {
  if (s.kind === "ellipse" || s.kind === "rect") {
    const a = (s.rotation * Math.PI) / 180,
      c = Math.cos(a),
      sn = Math.sin(a),
      w = s.w / 2,
      h = s.h / 2;
    const radius =
      s.kind === "rect" ? Math.max(0, Math.min(s.radius, w, h)) : 0;
    const x =
      s.kind === "ellipse"
        ? Math.hypot(w * c, h * sn)
        : Math.abs(c) * (w - radius) + Math.abs(sn) * (h - radius) + radius;
    const y =
      s.kind === "ellipse"
        ? Math.hypot(w * sn, h * c)
        : Math.abs(sn) * (w - radius) + Math.abs(c) * (h - radius) + radius;
    return {
      left: s.x + w - x,
      right: s.x + w + x,
      top: s.y + h - y,
      bottom: s.y + h + y,
    };
  }
  let l = Infinity,
    t = Infinity,
    r = -Infinity,
    b = -Infinity;
  const include = (p: Point) => {
    l = Math.min(l, p.x);
    t = Math.min(t, p.y);
    r = Math.max(r, p.x);
    b = Math.max(b, p.y);
  };
  const local = (p: Point) => include(worldPoint(s, p));
  try {
    if (s.kind === "line") {
      local({ x: 0, y: 0 });
      local({ x: s.w, y: s.h });
    } else if (s.kind === "polygon" || s.kind === "star")
      polygonPoints(
        s.w,
        s.h,
        s.kind === "star" ? 5 : 6,
        s.kind === "star",
      ).forEach(local);
    else if (s.kind === "path") {
      if (s.regions?.length)
        for (const polygon of s.regions)
          for (const ring of polygon)
            for (const [x, y] of ring) local({ x, y });
      else if (s.d)
        for (const path of parseSvgPath(s.d))
          pathBounds(s, path.points, path.closed, include);
      else pathBounds(s, s.points, s.closed, include);
    }
  } catch {
    return bounds(s);
  }
  return Number.isFinite(l)
    ? { left: l, top: t, right: r, bottom: b }
    : bounds(s);
}
function lineMetrics(points: Point[], closed: boolean) {
  let area = 0,
    length = 0;
  for (let i = 0; i < points.length - (closed ? 0 : 1); i++) {
    const a = points[i],
      b = points[(i + 1) % points.length];
    length += Math.hypot(b.x - a.x, b.y - a.y);
    if (closed) area += a.x * b.y - b.x * a.y;
  }
  return { area: area / 2, length };
}
export function outlineMetrics(s: Shape): {
  bounds: Bounds;
  length?: number;
  area?: number;
  approximate: boolean;
} {
  const box = outlineBounds(s);
  if (s.kind === "rect") {
    const r = Math.max(0, Math.min(s.radius, s.w / 2, s.h / 2));
    return {
      bounds: box,
      length: 2 * (s.w + s.h - 4 * r) + 2 * Math.PI * r,
      area: s.w * s.h - (4 - Math.PI) * r * r,
      approximate: false,
    };
  }
  if (s.kind === "ellipse") {
    const a = s.w / 2,
      b = s.h / 2,
      h = ((a - b) / (a + b)) ** 2;
    return {
      bounds: box,
      length: Math.PI * (a + b) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h))),
      area: Math.PI * a * b,
      approximate: true,
    };
  }
  if (s.kind === "line")
    return { bounds: box, length: Math.hypot(s.w, s.h), approximate: false };
  if (s.kind === "polygon" || s.kind === "star") {
    const m = lineMetrics(
      polygonPoints(s.w, s.h, s.kind === "star" ? 5 : 6, s.kind === "star"),
      true,
    );
    return {
      bounds: box,
      length: m.length,
      area: Math.abs(m.area),
      approximate: false,
    };
  }
  if (s.kind === "path")
    try {
      let length = 0,
        area = 0,
        closed = true;
      if (s.regions?.length) {
        for (const poly of s.regions)
          poly.forEach((ring, i) => {
            const m = lineMetrics(
              ring.map(([x, y]) => ({ x, y })),
              true,
            );
            length += m.length;
            area += (i === 0 ? 1 : -1) * Math.abs(m.area);
          });
        return {
          bounds: box,
          length,
          area: Math.max(0, area),
          approximate: false,
        };
      }
      const paths = s.d
        ? parseSvgPath(s.d)
        : [{ points: s.points, closed: s.closed }];
      for (const path of paths) {
        const m = lineMetrics(
          flattenPath(path.points, path.closed, 0.05),
          path.closed,
        );
        length += m.length;
        area += m.area;
        closed = closed && path.closed;
      }
      return {
        bounds: box,
        length,
        ...(closed ? { area: Math.abs(area) } : {}),
        approximate: true,
      };
    } catch {
      /* Oversized or invalid outline: bounds remain available. */
    }
  return { bounds: box, approximate: false };
}
