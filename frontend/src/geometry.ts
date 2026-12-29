import polygonClipping, { type MultiPolygon, type Pair } from "polygon-clipping";
const { union, difference, intersection, xor } = polygonClipping;
import { Shape, Point, shape, polygonPoints, uid, clamp } from "./model";
export type BooleanMode = "union" | "subtract" | "intersect" | "exclude";
export type Bounds = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};
export type GroupRef = { id: string; name: string };
export function worldPoint(s: Shape, p: Point): Point {
  const a = (s.rotation * Math.PI) / 180,
    cx = s.w / 2,
    cy = s.h / 2,
    x = p.x - cx,
    y = p.y - cy;
  return {
    x: s.x + cx + x * Math.cos(a) - y * Math.sin(a),
    y: s.y + cy + x * Math.sin(a) + y * Math.cos(a),
  };
}
export function bounds(s: Shape): Bounds {
  const p = [
    { x: 0, y: 0 },
    { x: s.w, y: 0 },
    { x: s.w, y: s.h },
    { x: 0, y: s.h },
  ].map((p) => worldPoint(s, p));
  return {
    left: Math.min(...p.map((p) => p.x)),
    right: Math.max(...p.map((p) => p.x)),
    top: Math.min(...p.map((p) => p.y)),
    bottom: Math.max(...p.map((p) => p.y)),
  };
}
function cubic(a: Point, b: Point, t: number): Point {
  const u = 1 - t,
    c1 = { x: a.x + (a.outX ?? 0), y: a.y + (a.outY ?? 0) },
    c2 = { x: b.x + (b.inX ?? 0), y: b.y + (b.inY ?? 0) };
  return {
    x:
      u * u * u * a.x +
      3 * u * u * t * c1.x +
      3 * u * t * t * c2.x +
      t * t * t * b.x,
    y:
      u * u * u * a.y +
      3 * u * u * t * c1.y +
      3 * u * t * t * c2.y +
      t * t * t * b.y,
  };
}
function flattenBezier(points: Point[]): Point[] {
  const result: Point[] = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[(i + 1) % points.length];
    result.push(a);
    if (
      a.outX !== undefined ||
      a.outY !== undefined ||
      b.inX !== undefined ||
      b.inY !== undefined
    ) {
      const distance =
        Math.hypot(b.x - a.x, b.y - a.y) +
        Math.hypot(a.outX ?? 0, a.outY ?? 0) +
        Math.hypot(b.inX ?? 0, b.inY ?? 0);
      const count = clamp(Math.ceil(distance / 4), 8, 64);
      for (let j = 1; j < count; j++) result.push(cubic(a, b, j / count));
    }
  }
  return result;
}
export function toRegions(s: Shape): MultiPolygon {
  if (s.regions?.length)
    return s.regions.map((poly) =>
      poly.map((ring) =>
        ring.map(([x, y]) => {
          const p = worldPoint(s, { x, y });
          return [p.x, p.y];
        }),
      ),
    );
  let local: Point[];
  if (s.kind === "rect") {
    const r = Math.min(s.radius, s.w / 2, s.h / 2);
    if (r > 0) {
      local = [];
      for (let j = 0; j < 4; j++) {
        const cx = j === 0 || j === 3 ? r : s.w - r,
          cy = j < 2 ? r : s.h - r;
        for (let i = 0; i <= 12; i++) {
          const a = -Math.PI + (j * Math.PI) / 2 + (i * Math.PI) / 24;
          local.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
        }
      }
    } else
      local = [
        { x: 0, y: 0 },
        { x: s.w, y: 0 },
        { x: s.w, y: s.h },
        { x: 0, y: s.h },
      ];
  } else if (s.kind === "ellipse") {
    local = Array.from({ length: 96 }, (_, i) => ({
      x: (s.w / 2) * (1 + Math.cos((i * Math.PI) / 48)),
      y: (s.h / 2) * (1 + Math.sin((i * Math.PI) / 48)),
    }));
  } else if (s.kind === "polygon" || s.kind === "star")
    local = polygonPoints(
      s.w,
      s.h,
      s.kind === "star" ? 5 : 6,
      s.kind === "star",
    );
  else if (s.kind === "path" && s.closed && !s.d && s.points.length >= 3)
    local = flattenBezier(s.points);
  else
    throw Error(
      "Boolean operations require closed editable geometry (not text, open paths or raw imported paths).",
    );
  if (local.length > 20000) throw Error("Geometry exceeds operation limit");
  const ring: Pair[] = local.map((p) => {
    const q = worldPoint(s, p);
    return [q.x, q.y];
  });
  ring.push([...ring[0]] as Pair);
  return [[ring]];
}
export function booleanShapes(
  objects: Shape[],
  mode: BooleanMode,
): Shape | null {
  if (objects.length < 2 || objects.length > 32)
    throw Error("Select between 2 and 32 closed, unlocked objects.");
  const [first, ...others] = objects.map(toRegions);
  const result =
    mode === "union"
      ? union(first, ...others)
      : mode === "subtract"
        ? difference(first, ...others)
        : mode === "intersect"
          ? intersection(first, ...others)
          : xor(first, ...others);
  if (!result.length) return null;
  const pts = result.flat(2);
  if (pts.length > 20000) throw Error("Boolean result exceeds point limit.");
  let x = Infinity,
    y = Infinity,
    r = -Infinity,
    b = -Infinity;
  for (const p of pts) {
    x = Math.min(x, p[0]);
    y = Math.min(y, p[1]);
    r = Math.max(r, p[0]);
    b = Math.max(b, p[1]);
  }
  const original = objects[0];
  return {
    ...shape("path", x, y, Math.max(1, r - x), Math.max(1, b - y)),
    name: mode[0].toUpperCase() + mode.slice(1) + " result",
    closed: true,
    regions: result.map((p) =>
      p.map((r) => r.map(([px, py]) => [px - x, py - y])),
    ),
    fill: original.fill,
    stroke: original.stroke,
    strokeWidth: original.strokeWidth,
    opacity: original.opacity,
  };
}
export type AlignMode =
  | "left"
  | "center"
  | "right"
  | "top"
  | "middle"
  | "bottom"
  | "distribute-x"
  | "distribute-y";
export function arrange(
  objects: Shape[],
  ids: string[],
  mode: AlignMode,
): Shape[] {
  const chosen = objects.filter(
    (s) => ids.includes(s.id) && !s.locked && !s.hidden,
  );
  if (chosen.length < 2) return objects;
  const boxes = chosen.map((s) => ({ s, b: bounds(s) })),
    l = Math.min(...boxes.map((x) => x.b.left)),
    r = Math.max(...boxes.map((x) => x.b.right)),
    t = Math.min(...boxes.map((x) => x.b.top)),
    b = Math.max(...boxes.map((x) => x.b.bottom));
  const result = new Map<string, Shape>();
  if (mode === "distribute-x" || mode === "distribute-y") {
    if (boxes.length < 3) return objects;
    const horizontal = mode === "distribute-x",
      start = (v: Bounds) => (horizontal ? v.left : v.top),
      end = (v: Bounds) => (horizontal ? v.right : v.bottom);
    boxes.sort((a, b) => start(a.b) - start(b.b));
    const length = boxes.reduce((n, x) => n + end(x.b) - start(x.b), 0),
      gap = ((horizontal ? r - l : b - t) - length) / (boxes.length - 1);
    let cursor = horizontal ? l : t;
    for (const { s, b: box } of boxes) {
      const offset = cursor - start(box);
      result.set(s.id, {
        ...s,
        x: s.x + (horizontal ? offset : 0),
        y: s.y + (horizontal ? 0 : offset),
      });
      cursor += end(box) - start(box) + gap;
    }
  } else
    for (const { s, b: box } of boxes) {
      let dx = 0,
        dy = 0;
      if (mode === "left") dx = l - box.left;
      if (mode === "center") dx = (l + r - box.left - box.right) / 2;
      if (mode === "right") dx = r - box.right;
      if (mode === "top") dy = t - box.top;
      if (mode === "middle") dy = (t + b - box.top - box.bottom) / 2;
      if (mode === "bottom") dy = b - box.bottom;
      result.set(s.id, { ...s, x: s.x + dx, y: s.y + dy });
    }
  return objects.map((s) => result.get(s.id) ?? s);
}
export function groupSelection(objects: Shape[], selected: string[]): Shape[] {
  const chosen = objects.filter(
    (s) => selected.includes(s.id) && !s.hidden && !s.locked,
  );
  if (chosen.length < 2) throw Error("Select at least two unlocked layers.");
  if (chosen.some((s) => (s.groupPath?.length ?? 0) >= 16))
    throw Error("Group nesting limit reached.");
  const group = { id: uid(), name: "Group" };
  return objects.map((s) =>
    chosen.includes(s)
      ? { ...s, groupPath: [group, ...(s.groupPath ?? [])] }
      : s,
  );
}
export function ungroupSelection(
  objects: Shape[],
  selected: string[],
): Shape[] {
  const roots = new Set(
    objects
      .filter((s) => selected.includes(s.id) && s.groupPath?.length)
      .map((s) => s.groupPath![0].id),
  );
  return objects.map((s) =>
    s.groupPath?.length && roots.has(s.groupPath[0].id) && !s.locked
      ? { ...s, groupPath: s.groupPath.slice(1) }
      : s,
  );
}
export function groupMembers(objects: Shape[], s: Shape): string[] {
  const g = s.groupPath?.[0];
  return g
    ? objects
        .filter((o) => o.groupPath?.[0]?.id === g.id && !o.hidden && !o.locked)
        .map((o) => o.id)
    : [s.id];
}
