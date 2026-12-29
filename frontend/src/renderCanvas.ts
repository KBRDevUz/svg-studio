import { richLines } from "./richText";
import { Board, Shape, Point, polygonPoints, pathData } from "./model";
import { bounds, worldPoint } from "./geometry";
import { localPoint } from "./curveMath";
import { clipData } from "./clipping";
import { gradientGeometry, textLayout } from "./renderStyle";
export type Box = { left: number; top: number; right: number; bottom: number };
const intersects = (a: Box, b: Box) =>
  a.left <= b.right &&
  a.right >= b.left &&
  a.top <= b.bottom &&
  a.bottom >= b.top;
const paths = new WeakMap<Shape, Path2D>();
export function geometryPath(s: Shape): Path2D {
  const cached = paths.get(s);
  if (cached) return cached;
  const p = new Path2D();
  if (s.kind === "rect") {
    const r = Math.max(0, Math.min(s.radius, s.w / 2, s.h / 2));
    p.roundRect(0, 0, s.w, s.h, r);
  } else if (s.kind === "ellipse")
    p.ellipse(s.w / 2, s.h / 2, s.w / 2, s.h / 2, 0, 0, Math.PI * 2);
  else if (s.kind === "line") {
    p.moveTo(0, 0);
    p.lineTo(s.w, s.h);
  } else if (s.kind === "polygon" || s.kind === "star") {
    polygonPoints(
      s.w,
      s.h,
      s.kind === "star" ? 5 : 6,
      s.kind === "star",
    ).forEach((v, i) => (i ? p.lineTo(v.x, v.y) : p.moveTo(v.x, v.y)));
    p.closePath();
  } else if (s.kind === "path") {
    const path = new Path2D(pathData(s));
    paths.set(s, path);
    return path;
  } else p.rect(0, 0, s.w, s.h);
  paths.set(s, p);
  return p;
}
function conservativeBounds(s: Shape): Box | null {
  if (s.d || s.kind === "text") return null;
  const b = bounds(s),
    points = s.points.flatMap((p) => [
      p,
      { x: p.x + (p.inX ?? 0), y: p.y + (p.inY ?? 0) },
      { x: p.x + (p.outX ?? 0), y: p.y + (p.outY ?? 0) },
    ]);
  if (s.regions)
    for (const poly of s.regions)
      for (const ring of poly) for (const [x, y] of ring) points.push({ x, y });
  for (const p of points) {
    const v = worldPoint(s, p);
    b.left = Math.min(b.left, v.x);
    b.top = Math.min(b.top, v.y);
    b.right = Math.max(b.right, v.x);
    b.bottom = Math.max(b.bottom, v.y);
  }
  const shadow = s.appearance?.shadow,
    pad = Math.max(
      8,
      s.strokeWidth * 2,
      (s.appearance?.blur ?? 0) * 4,
      shadow
        ? Math.max(Math.abs(shadow.x), Math.abs(shadow.y)) + shadow.blur * 4
        : 0,
    );
  return {
    left: b.left - pad,
    top: b.top - pad,
    right: b.right + pad,
    bottom: b.bottom + pad,
  };
}
export class SceneIndex {
  private cells = new Map<string, number[]>();
  private fallback: number[] = [];
  private boxes: (Box | null)[] = [];
  private cell = 256;
  constructor(public readonly shapes: Shape[]) {
    for (let i = 0; i < shapes.length; i++) {
      const s = shapes[i],
        b = conservativeBounds(s);
      this.boxes.push(b);
      if (s.hidden) continue;
      if (!b) {
        this.fallback.push(i);
        continue;
      }
      const l = Math.floor(b.left / this.cell),
        r = Math.floor(b.right / this.cell),
        t = Math.floor(b.top / this.cell),
        bottom = Math.floor(b.bottom / this.cell);
      if ((r - l + 1) * (bottom - t + 1) > 256) {
        this.fallback.push(i);
        continue;
      }
      for (let y = t; y <= bottom; y++)
        for (let x = l; x <= r; x++) {
          const k = x + "," + y;
          let values = this.cells.get(k);
          if (!values) this.cells.set(k, (values = []));
          values.push(i);
        }
    }
  }
  query(box: Box): Shape[] {
    const l = Math.floor(box.left / this.cell),
      r = Math.floor(box.right / this.cell),
      t = Math.floor(box.top / this.cell),
      b = Math.floor(box.bottom / this.cell);
    if ((r - l + 1) * (b - t + 1) > 4096)
      return this.shapes.filter(
        (s, i) =>
          !s.hidden && (!this.boxes[i] || intersects(box, this.boxes[i]!)),
      );
    const ids = new Set(this.fallback);
    for (let y = t; y <= b; y++)
      for (let x = l; x <= r; x++)
        for (const i of this.cells.get(x + "," + y) ?? []) ids.add(i);
    return [...ids]
      .sort((a, b) => a - b)
      .filter((i) => !this.boxes[i] || intersects(box, this.boxes[i]!))
      .map((i) => this.shapes[i]);
  }
}
let hitCtx: CanvasRenderingContext2D | null = null;
export function hitShape(
  index: SceneIndex,
  p: Point,
  tolerance: number,
): Shape | undefined {
  if (!hitCtx) hitCtx = document.createElement("canvas").getContext("2d");
  const c = hitCtx;
  if (!c) return;
  for (const s of index
    .query({
      left: p.x - tolerance,
      top: p.y - tolerance,
      right: p.x + tolerance,
      bottom: p.y + tolerance,
    })
    .reverse()) {
    if (s.hidden || s.opacity === 0) continue;
    const q = localPoint(s, p),
      path = geometryPath(s);
    if (
      s.clipRegions !== undefined &&
      !c.isPointInPath(new Path2D(clipData(s)), q.x, q.y, "evenodd")
    )
      continue;
    if (s.kind === "text" || s.kind === "image") {
      if (q.x >= 0 && q.y >= 0 && q.x <= s.w && q.y <= s.h) return s;
      continue;
    }
    if (
      !(s.fill.kind === "solid" && s.fill.color === "none") &&
      s.kind !== "line" &&
      c.isPointInPath(
        path,
        q.x,
        q.y,
        s.regions?.length || s.evenOdd ? "evenodd" : "nonzero",
      )
    )
      return s;
    c.lineWidth = Math.max(s.strokeWidth, tolerance * 2);
    c.lineCap = s.appearance?.cap ?? "butt";
    c.lineJoin = s.appearance?.join ?? "miter";
    if (s.stroke !== "none" && c.isPointInStroke(path, q.x, q.y)) return s;
  }
}
const colorAlpha = (color: string, alpha = 1) => {
  if (color === "none") return "rgba(0,0,0,0)";
  const c =
    color.length === 4
      ? color
          .slice(1)
          .split("")
          .map((s) => s + s)
          .join("")
      : color.slice(1);
  return (
    "rgba(" +
    [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16)).join(",") +
    "," +
    alpha +
    ")"
  );
};
const images = new Map<
  string,
  { image: HTMLImageElement; ready: boolean; listeners: Set<() => void> }
>();
function cachedImage(data: string, onReady?: () => void) {
  let rec = images.get(data);
  if (!rec) {
    if (images.size >= 64) images.delete(images.keys().next().value!);
    const image = new Image();
    rec = { image, ready: false, listeners: new Set() };
    images.set(data, rec);
    const r = rec;
    image.onload = () => {
      r.ready = true;
      for (const listener of r.listeners) listener();
      r.listeners.clear();
    };
    image.onerror = () => r.listeners.clear();
    image.src = data;
  }
  if (!rec.ready && onReady && rec.listeners.size < 32)
    rec.listeners.add(onReady);
  return rec.ready ? rec.image : null;
}
function fillPath(c: CanvasRenderingContext2D, s: Shape, p: Path2D) {
  const f = s.fill,
    rule = s.regions?.length || s.evenOdd ? "evenodd" : "nonzero";
  if (f.kind === "solid") {
    if (f.color === "none") return;
    c.fillStyle = f.color;
    c.fill(p, rule);
    return;
  }
  // Build gradients in bounding-box coordinates, including non-square radial gradients.
  c.save();
  c.scale(s.w, s.h);
  const normalized = new Path2D();
  normalized.addPath(p, new DOMMatrix().scale(1 / s.w, 1 / s.h));
  const { from, to } = gradientGeometry(f);
  const g =
    f.kind === "linear"
      ? c.createLinearGradient(...from, ...to)
      : c.createRadialGradient(
          ...from,
          0,
          ...from,
          Math.max(0.0001, Math.hypot(to[0] - from[0], to[1] - from[1])),
        );
  for (const t of [...f.stops].sort((a, b) => a.offset - b.offset))
    g.addColorStop(t.offset, colorAlpha(t.color, t.opacity ?? 1));
  c.fillStyle = g;
  c.fill(normalized, rule);
  c.restore();
}
export function drawCanvasShape(
  c: CanvasRenderingContext2D,
  s: Shape,
  onReady?: () => void,
) {
  if (s.hidden || s.opacity <= 0) return;
  const a = s.appearance,
    t = textLayout(s);
  c.save();
  c.translate(s.x + s.w / 2, s.y + s.h / 2);
  c.rotate((s.rotation * Math.PI) / 180);
  c.scale(a?.flipX ? -1 : 1, a?.flipY ? -1 : 1);
  c.translate(-s.w / 2, -s.h / 2);
  if (s.clipRegions !== undefined) c.clip(new Path2D(clipData(s)), "evenodd");
  c.globalCompositeOperation = (
    a?.blend && a.blend !== "normal" ? a.blend : "source-over"
  ) as GlobalCompositeOperation;
  if (a?.blur && "filter" in c) c.filter = "blur(" + a.blur / 2 + "px)";
  if (a?.shadow) {
    const v = a.shadow;
    c.shadowColor = colorAlpha(v.color, v.opacity);
    const transform = c.getTransform();
    const scale = Math.hypot(transform.a, transform.b);
    c.shadowBlur = v.blur * scale;
    c.shadowOffsetX = transform.a * v.x + transform.c * v.y;
    c.shadowOffsetY = transform.b * v.x + transform.d * v.y;
  }
  c.lineWidth = s.strokeWidth;
  c.lineCap = a?.cap ?? "butt";
  c.lineJoin = a?.join ?? "miter";
  c.setLineDash(a?.dash ?? []);
  if (s.kind === "image") {
    const img = cachedImage(s.imageData ?? "", onReady);
    c.globalAlpha = s.opacity;
    if (img) c.drawImage(img, 0, 0, s.w, s.h);
  } else if (s.kind === "text") {
    if (s.textRuns?.length) {
      const font = (r: import("./richText").StyledSpan) => {
        c.font =
          (r.italic ? "italic " : "") +
          r.weight +
          " " +
          r.fontSize +
          "px " +
          r.family;
        if ("letterSpacing" in c) c.letterSpacing = r.letterSpacing + "px";
      };
      c.textAlign = "left";
      c.textBaseline = "alphabetic";
      for (const [i, line] of richLines(s).entries()) {
        const widths = line.map((r) => {
            font(r);
            return c.measureText(r.text).width;
          }),
          total = widths.reduce((a, b) => a + b, 0);
        let x =
          t.align === "center"
            ? s.w / 2 - total / 2
            : t.align === "right"
              ? s.w - total
              : 0;
        const y = s.fontSize + i * s.fontSize * t.lineHeight;
        for (const [j, r] of line.entries()) {
          font(r);
          c.globalAlpha = s.opacity * r.opacity;
          c.fillStyle = r.color === "none" ? "transparent" : r.color;
          if (r.color !== "none") {
            c.fillText(r.text, x, y);
            if (r.underline)
              c.fillRect(
                x,
                y + r.fontSize * 0.1,
                widths[j],
                Math.max(1, r.fontSize * 0.06),
              );
            if (r.strike)
              c.fillRect(
                x,
                y - r.fontSize * 0.3,
                widths[j],
                Math.max(1, r.fontSize * 0.06),
              );
          }
          if (s.stroke !== "none" && s.strokeWidth) {
            c.globalAlpha = s.opacity * (a?.strokeOpacity ?? 1);
            c.strokeStyle = s.stroke;
            c.strokeText(r.text, x, y);
          }
          x += widths[j];
        }
      }
      c.restore();
      return;
    }
    c.font =
      (t.italic ? "italic " : "") +
      t.weight +
      " " +
      s.fontSize +
      "px " +
      t.family;
    c.textAlign = t.align;
    c.textBaseline = "alphabetic";
    if ("letterSpacing" in c) c.letterSpacing = t.letterSpacing + "px";
    for (let i = 0; i < t.lines.length; i++) {
      const line = t.lines[i],
        y = s.fontSize + i * s.fontSize * t.lineHeight;
      if (s.fill.kind !== "solid" || s.fill.color !== "none") {
        c.globalAlpha = s.opacity * (a?.fillOpacity ?? 1);
        if (s.fill.kind === "solid") c.fillStyle = s.fill.color;
        else {
          const g = gradientGeometry(s.fill),
            from = g.from.map((v, i) => v * (i ? s.h : s.w)),
            to = g.to.map((v, i) => v * (i ? s.h : s.w)),
            gr =
              s.fill.kind === "linear"
                ? c.createLinearGradient(from[0], from[1], to[0], to[1])
                : c.createRadialGradient(
                    from[0],
                    from[1],
                    0,
                    from[0],
                    from[1],
                    Math.max(
                      0.001,
                      Math.hypot(to[0] - from[0], to[1] - from[1]),
                    ),
                  );
          for (const st of s.fill.stops)
            gr.addColorStop(st.offset, colorAlpha(st.color, st.opacity));
          c.fillStyle = gr;
        }
        c.fillText(line, t.x, y);
        const width = c.measureText(line).width,
          left =
            t.align === "center"
              ? t.x - width / 2
              : t.align === "right"
                ? t.x - width
                : t.x;
        if (t.underline)
          c.fillRect(
            left,
            y + s.fontSize * 0.1,
            width,
            Math.max(1, s.fontSize * 0.06),
          );
        if (t.strike)
          c.fillRect(
            left,
            y - s.fontSize * 0.3,
            width,
            Math.max(1, s.fontSize * 0.06),
          );
      }
      if (s.stroke !== "none" && s.strokeWidth) {
        c.globalAlpha = s.opacity * (a?.strokeOpacity ?? 1);
        c.strokeStyle = s.stroke;
        c.strokeText(line, t.x, y);
      }
    }
  } else {
    const p = geometryPath(s);
    c.globalAlpha = s.opacity * (a?.fillOpacity ?? 1);
    if (s.kind !== "line") fillPath(c, s, p);
    if (s.stroke !== "none" && s.strokeWidth) {
      c.globalAlpha = s.opacity * (a?.strokeOpacity ?? 1);
      c.strokeStyle = s.stroke;
      c.stroke(p);
    }
  }
  c.restore();
}
export type Camera = {
  width: number;
  height: number;
  zoom: number;
  pan: Point;
  grid: boolean;
};
export function renderViewport(
  canvas: HTMLCanvasElement,
  b: Board,
  index: SceneIndex,
  view: Camera,
  onReady?: () => void,
) {
  const dpr = Math.min(2, window.devicePixelRatio || 1),
    w = Math.max(1, Math.floor(view.width * dpr)),
    h = Math.max(1, Math.floor(view.height * dpr));
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const c = canvas.getContext("2d");
  if (!c) return 0;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, view.width, view.height);
  const zoom = view.zoom,
    x = view.width / 2 + view.pan.x - (b.width * zoom) / 2,
    y = view.height / 2 + view.pan.y - (b.height * zoom) / 2;
  c.save();
  c.translate(x, y);
  c.scale(zoom, zoom);
  c.fillStyle = b.background ?? "#ffffff";
  c.globalAlpha = b.backgroundOpacity ?? 1;
  c.fillRect(0, 0, b.width, b.height);
  c.globalAlpha = 1;
  if (view.grid && zoom > 0.25) {
    c.strokeStyle = "#dadbe5";
    c.lineWidth = 0.5 / zoom;
    c.beginPath();
    for (let k = 0; k <= b.width; k += 10) {
      c.moveTo(k, 0);
      c.lineTo(k, b.height);
    }
    for (let k = 0; k <= b.height; k += 10) {
      c.moveTo(0, k);
      c.lineTo(b.width, k);
    }
    c.stroke();
  }
  const draw = index.query({
    left: -x / zoom,
    top: -y / zoom,
    right: (view.width - x) / zoom,
    bottom: (view.height - y) / zoom,
  });
  for (const s of draw) drawCanvasShape(c, s, onReady);
  c.restore();
  return draw.length;
}
