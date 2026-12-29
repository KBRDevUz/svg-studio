import { parseSvgPath, type Subpath } from "./svgPath";
import {
  Point,
  Shape,
  shape,
  polygonPoints,
  pathFromPoints,
  pathData,
  uid,
} from "./model";
import { worldPoint } from "./geometry";
/** Editable contours are local to the layer, so transforms, fills and animation IDs remain intact. */
const contoursCache = new WeakMap<Shape, Subpath[]>();
export function nodeContours(s: Shape): Subpath[] {
  if (s.kind !== "path") return [];
  if (!s.d && !s.regions?.length)
    return s.points.length ? [{ points: s.points, closed: s.closed }] : [];
  const cached = contoursCache.get(s);
  if (cached) return cached;
  const contours = parseSvgPath(pathData(s));
  contoursCache.set(s, contours);
  return contours;
}
function contourShape(s: Shape, contour: Subpath): Shape {
  return { ...s, ...contour, d: "", regions: undefined };
}
/** Normalize only when a user edits. Encoded compound paths remain a single layer. */
function withContours(s: Shape, contours: readonly Subpath[]): Shape {
  if (
    !contours.length ||
    contours.reduce((n, c) => n + c.points.length, 0) > 20000
  )
    throw Error("Editable contour budget exceeded");
  if (!s.d && !s.regions?.length && contours.length === 1)
    return { ...s, ...contours[0] };
  const bounded = (n: number) => {
    if (!Number.isFinite(n) || Math.abs(n) > 1e7)
      throw Error("Invalid contour coordinate");
    return Number(n.toFixed(6));
  };
  const d = contours
    .map((c) =>
      pathData(
        contourShape(s, {
          ...c,
          points: c.points.map((p) => ({
            x: bounded(p.x),
            y: bounded(p.y),
            ...(p.inX !== undefined
              ? { inX: bounded(p.inX), inY: bounded(p.inY ?? 0) }
              : {}),
            ...(p.outX !== undefined
              ? { outX: bounded(p.outX), outY: bounded(p.outY ?? 0) }
              : {}),
          })),
        }),
      ),
    )
    .join(" ");
  if (d.length > 200000)
    throw Error("Edited path exceeds the SVG geometry limit");
  // Verify generated absolute coordinates too, including control point sums.
  const parsed = parseSvgPath(d);
  if (parsed.length !== contours.length) throw Error("Invalid edited contour");
  const result = {
    ...s,
    points: [],
    d,
    regions: undefined,
    evenOdd: s.evenOdd || !!s.regions?.length,
    closed: contours.every((c) => c.closed),
  };
  contoursCache.set(result, parsed);
  return result;
}
export function editContour(
  s: Shape,
  contourIndex: number,
  edit: (p: Shape) => Shape,
): Shape {
  const contours = nodeContours(s);
  const active = contours[contourIndex];
  if (!active) throw Error("Contour no longer exists");
  const next = edit(contourShape(s, active));
  return withContours(
    s,
    contours.map((c, i) =>
      i === contourIndex ? { points: next.points, closed: next.closed } : c,
    ),
  );
}
export type AnchorOperation =
  | "Insert"
  | "Remove"
  | "Smooth"
  | "Corner"
  | "Split";
export function editPathAnchor(
  s: Shape,
  contour: number,
  index: number,
  operation: AnchorOperation,
): Shape[] {
  const contours = nodeContours(s);
  const active = contours[contour];
  if (!active?.points[index]) throw Error("Anchor no longer exists");
  const p = contourShape(s, active);
  const result =
    operation === "Insert"
      ? [insertNode(p, index)]
      : operation === "Remove"
        ? [removeNode(p, index)]
        : operation === "Smooth"
          ? [smoothNodes(p, index)]
          : operation === "Corner"
            ? [cornerNode(p, index)]
            : splitPath(p, index);
  if (!s.d && !s.regions?.length) return result;
  const next = [...contours];
  next.splice(
    contour,
    1,
    ...result.map(({ points, closed }) => ({ points, closed })),
  );
  return [withContours(s, next)];
}
export function toEditablePath(s: Shape): Shape {
  if (s.kind === "path" && !s.d && !s.regions) return s;
  let points: Point[] = [],
    closed = true;
  if (s.kind === "path" && (s.d || s.regions?.length)) {
    const contours = nodeContours(s);
    if (!contours.length) throw Error("No editable contours");
    if (contours.length > 1) return withContours(s, contours);
    return {
      ...contourShape(s, contours[0]),
      evenOdd: s.evenOdd || !!s.regions?.length,
    };
  }
  if (s.kind === "rect") {
    const r = Math.min(s.radius, s.w / 2, s.h / 2),
      k = 0.552284749831;
    if (!r)
      points = [
        { x: 0, y: 0 },
        { x: s.w, y: 0 },
        { x: s.w, y: s.h },
        { x: 0, y: s.h },
      ];
    else
      points = [
        { x: r, y: 0, inX: -r * k, inY: 0 },
        { x: s.w - r, y: 0, outX: r * k, outY: 0 },
        { x: s.w, y: r, inX: 0, inY: -r * k },
        { x: s.w, y: s.h - r, outX: 0, outY: r * k },
        { x: s.w - r, y: s.h, inX: r * k, inY: 0 },
        { x: r, y: s.h, outX: -r * k, outY: 0 },
        { x: 0, y: s.h - r, inX: 0, inY: r * k },
        { x: 0, y: r, outX: 0, outY: -r * k },
      ];
  } else if (s.kind === "ellipse") {
    const rx = s.w / 2,
      ry = s.h / 2,
      k = 0.552284749831;
    points = [
      { x: rx, y: 0, inX: -rx * k, inY: 0, outX: rx * k, outY: 0 },
      { x: s.w, y: ry, inX: 0, inY: -ry * k, outX: 0, outY: ry * k },
      { x: rx, y: s.h, inX: rx * k, inY: 0, outX: -rx * k, outY: 0 },
      { x: 0, y: ry, inX: 0, inY: ry * k, outX: 0, outY: -ry * k },
    ];
  } else if (s.kind === "polygon" || s.kind === "star")
    points = polygonPoints(
      s.w,
      s.h,
      s.kind === "star" ? 5 : 6,
      s.kind === "star",
    );
  else if (s.kind === "line") {
    points = [
      { x: 0, y: 0 },
      { x: s.w, y: s.h },
    ];
    closed = false;
  } else
    throw Error(
      "Only primitive geometry or editable node paths can be converted.",
    );
  return { ...s, kind: "path", points, closed, d: "", regions: undefined };
}
export function reversePoints(p: Point[]): Point[] {
  return [...p].reverse().map((a) => ({
    x: a.x,
    y: a.y,
    ...(a.outX !== undefined ? { inX: a.outX, inY: a.outY ?? 0 } : {}),
    ...(a.inX !== undefined ? { outX: a.inX, outY: a.inY ?? 0 } : {}),
  }));
}
export function reversePath(s: Shape): Shape {
  const editable = toEditablePath(s);
  if (editable.d || editable.regions?.length)
    return withContours(
      editable,
      nodeContours(editable).map((c) => ({
        ...c,
        points: reversePoints(c.points),
      })),
    );
  return { ...editable, points: reversePoints(editable.points) };
}
export function cornerNode(s: Shape, i: number): Shape {
  return {
    ...s,
    points: s.points.map((p, j) => (i === j ? { x: p.x, y: p.y } : p)),
  };
}
export function smoothNodes(s: Shape, only?: number): Shape {
  if (s.d || s.regions?.length) {
    return withContours(
      s,
      nodeContours(s).map((c) => {
        const next = smoothNodes(contourShape(s, c), only);
        return { points: next.points, closed: next.closed };
      }),
    );
  }
  const pts = s.points;
  return {
    ...s,
    points: pts.map((p, i) => {
      if (only !== undefined && only !== i) return p;
      const a = pts[i - 1] ?? (s.closed ? pts[pts.length - 1] : p),
        b = pts[i + 1] ?? (s.closed ? pts[0] : p);
      const dx = (b.x - a.x) / 6,
        dy = (b.y - a.y) / 6;
      return { ...p, inX: -dx, inY: -dy, outX: dx, outY: dy };
    }),
  };
}
const lerp = (a: Point, b: Point, t: number): Point => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});
export function insertNode(s: Shape, i: number): Shape {
  if (i < 0 || i >= s.points.length || (!s.closed && i === s.points.length - 1))
    throw Error("No following segment");
  const j = (i + 1) % s.points.length,
    a = s.points[i],
    b = s.points[j],
    a1 = { x: a.x + (a.outX ?? 0), y: a.y + (a.outY ?? 0) },
    b1 = { x: b.x + (b.inX ?? 0), y: b.y + (b.inY ?? 0) };
  if (a.outX === undefined && b.inX === undefined)
    return {
      ...s,
      points: [
        ...s.points.slice(0, i + 1),
        lerp(a, b, 0.5),
        ...s.points.slice(i + 1),
      ],
    };
  const q0 = lerp(a, a1, 0.5),
    q1 = lerp(a1, b1, 0.5),
    q2 = lerp(b1, b, 0.5),
    r0 = lerp(q0, q1, 0.5),
    r1 = lerp(q1, q2, 0.5),
    p = lerp(r0, r1, 0.5);
  const next = s.points.map((v, k) =>
    k === i
      ? { ...v, outX: q0.x - a.x, outY: q0.y - a.y }
      : k === j
        ? { ...v, inX: q2.x - b.x, inY: q2.y - b.y }
        : v,
  );
  next.splice(i + 1, 0, {
    ...p,
    inX: r0.x - p.x,
    inY: r0.y - p.y,
    outX: r1.x - p.x,
    outY: r1.y - p.y,
  });
  return { ...s, points: next };
}
export function removeNode(s: Shape, i: number): Shape {
  if (s.points.length <= (s.closed ? 3 : 2))
    throw Error("Path needs more anchors");
  return { ...s, points: s.points.filter((_, j) => i !== j) };
}
export function splitPath(s: Shape, i: number): Shape[] {
  if (s.closed) {
    const a = [...s.points.slice(i), ...s.points.slice(0, i), s.points[i]];
    return [{ ...s, points: a, closed: false }];
  }
  if (i === 0 || i === s.points.length - 1)
    throw Error("Select an internal anchor to split");
  return [
    { ...s, points: s.points.slice(0, i + 1), closed: false },
    {
      ...s,
      id: uid(),
      name: s.name + " split",
      points: s.points.slice(i),
      closed: false,
    },
  ];
}
function distanceToSegment(p: Point, a: Point, b: Point) {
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
}
export function simplifyPath(s: Shape, tolerance = 2): Shape {
  if (s.d || s.regions?.length)
    return withContours(
      s,
      nodeContours(s).map((c) => {
        const next = simplifyPath(contourShape(s, c), tolerance);
        return { points: next.points, closed: next.closed };
      }),
    );
  if (s.points.some((p) => p.inX !== undefined || p.outX !== undefined))
    throw Error("Simplification currently supports polyline nodes only.");
  if (s.closed || s.points.length < 3) return s;
  const points = s.points,
    keep = new Set([0, points.length - 1]),
    stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [start, end] = stack.pop()!;
    let index = -1,
      max = tolerance;
    for (let i = start + 1; i < end; i++) {
      const d = distanceToSegment(points[i], points[start], points[end]);
      if (d > max) {
        max = d;
        index = i;
      }
    }
    if (index >= 0) {
      keep.add(index);
      stack.push([start, index], [index, end]);
    }
  }
  return { ...s, points: points.filter((_, i) => keep.has(i)) };
}
function worldNodes(s: Shape): Point[] {
  const a = (s.rotation * Math.PI) / 180,
    cos = Math.cos(a),
    sin = Math.sin(a);
  return s.points.map((p) => ({
    ...worldPoint(s, p),
    ...(p.inX !== undefined
      ? {
          inX: p.inX * cos - (p.inY ?? 0) * sin,
          inY: p.inX * sin + (p.inY ?? 0) * cos,
        }
      : {}),
    ...(p.outX !== undefined
      ? {
          outX: p.outX * cos - (p.outY ?? 0) * sin,
          outY: p.outX * sin + (p.outY ?? 0) * cos,
        }
      : {}),
  }));
}
export function joinPaths(a: Shape, b: Shape): Shape {
  if (
    a.closed ||
    b.closed ||
    a.d ||
    b.d ||
    a.points.length < 2 ||
    b.points.length < 2
  )
    throw Error("Select two open editable node paths");
  const p = worldNodes(a),
    q = worldNodes(b),
    choices = [
      { p, q },
      { p: reversePoints(p), q },
      { p, q: reversePoints(q) },
      { p: reversePoints(p), q: reversePoints(q) },
    ];
  choices.sort(
    (a, b) =>
      Math.hypot(a.p.at(-1)!.x - a.q[0].x, a.p.at(-1)!.y - a.q[0].y) -
      Math.hypot(b.p.at(-1)!.x - b.q[0].x, b.p.at(-1)!.y - b.q[0].y),
  );
  const best = choices[0],
    result = pathFromPoints([...best.p, ...best.q]);
  return {
    ...result,
    name: "Joined path",
    fill: a.fill,
    stroke: a.stroke,
    strokeWidth: a.strokeWidth,
    opacity: a.opacity,
  };
}
export type ParametricKind =
  | "rounded"
  | "circle"
  | "triangle"
  | "spiral"
  | "arc"
  | "ring";
export function parametric(
  kind: ParametricKind,
  x: number,
  y: number,
  w: number,
  h: number,
): Shape {
  if (kind === "rounded")
    return {
      ...shape("rect", x, y, w, h),
      name: "Rounded rectangle",
      radius: Math.min(w, h) * 0.2,
    };
  if (kind === "circle") {
    const size = Math.min(w, h);
    return { ...shape("ellipse", x, y, size, size), name: "Circle" };
  }
  const origin = shape("path", x, y, w, h),
    name = kind[0].toUpperCase() + kind.slice(1);
  if (kind === "ring") {
    const circle = (scale: number) =>
      Array.from(
        { length: 65 },
        (_, i) =>
          [
            w / 2 + ((Math.cos((i * Math.PI) / 32) * w) / 2) * scale,
            h / 2 + ((Math.sin((i * Math.PI) / 32) * h) / 2) * scale,
          ] as [number, number],
      );
    return {
      ...origin,
      name,
      regions: [[circle(1), circle(0.58)]],
      closed: true,
      fill: { kind: "solid", color: "#8470ef" },
      stroke: "none",
    };
  }
  if (kind === "triangle")
    return {
      ...origin,
      name,
      points: [
        { x: w / 2, y: 0 },
        { x: w, y: h },
        { x: 0, y: h },
      ],
      closed: true,
      fill: { kind: "solid", color: "#8470ef" },
      stroke: "none",
    };
  const count = kind === "spiral" ? 96 : 40,
    points = Array.from({ length: count + 1 }, (_, i) => {
      const t = i / count,
        a =
          kind === "spiral"
            ? t * Math.PI * 6
            : -Math.PI / 2 + t * Math.PI * 1.5,
        r = kind === "spiral" ? t : 1;
      return {
        x: w / 2 + ((Math.cos(a) * w) / 2) * r,
        y: h / 2 + ((Math.sin(a) * h) / 2) * r,
      };
    });
  return { ...origin, name, points, closed: false };
}
