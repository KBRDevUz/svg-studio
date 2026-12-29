import { unzipSync, strFromU8 } from "fflate";
import {
  Board,
  Document,
  Shape,
  Point,
  Paint,
  newDocument,
  shape,
  solid,
  uid,
  clamp,
  parseDocument,
} from "./model";
import { bytesDataUrl } from "./images";
type J = Record<string, unknown>;
export type CompatibilityReport = {
  format: "Sketch";
  sourceVersion: string;
  imported: number;
  partial: number;
  unsupported: number;
  notes: {
    level: "partial" | "unsupported" | "info";
    layer: string;
    message: string;
  }[];
};
export type SketchImport = { document: Document; report: CompatibilityReport };
const rec = (v: unknown): J =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as J) : {};
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const num = (v: unknown, fallback = 0) =>
  typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= 1e7
    ? v
    : fallback;
const str = (v: unknown, fallback = "") =>
  typeof v === "string" ? v.slice(0, 10000) : fallback;
const rgb = (v: unknown) =>
  "#" +
  ["red", "green", "blue"]
    .map((k) =>
      Math.round(clamp(num(rec(v)[k]), 0, 1) * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");
function parsePoint(v: unknown, w: number, h: number): Point {
  const m = /^\{\s*([-+\d.eE]+)\s*,\s*([-+\d.eE]+)\s*\}$/.exec(str(v));
  if (!m) throw Error("Invalid Sketch point");
  const x = Number(m[1]) * w,
    y = Number(m[2]) * h;
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    Math.abs(x) > 1e7 ||
    Math.abs(y) > 1e7
  )
    throw Error("Invalid Sketch coordinates");
  return { x, y };
}
function frame(layer: J) {
  const f = rec(layer.frame);
  return {
    x: num(f.x),
    y: num(f.y),
    w: clamp(num(f.width, 1), 1, 16384),
    h: clamp(num(f.height, 1), 1, 16384),
  };
}
type Transform = { x: number; y: number; angle: number };
const origin: Transform = { x: 0, y: 0, angle: 0 };
function transformPoint(t: Transform, x: number, y: number) {
  const a = (t.angle * Math.PI) / 180;
  return {
    x: t.x + x * Math.cos(a) - y * Math.sin(a),
    y: t.y + x * Math.sin(a) + y * Math.cos(a),
  };
}
function compose(
  parent: Transform,
  f: ReturnType<typeof frame>,
  rotation: number,
): Transform {
  const a = (rotation * Math.PI) / 180,
    dx = f.x + f.w / 2 - ((f.w / 2) * Math.cos(a) - (f.h / 2) * Math.sin(a)),
    dy = f.y + f.h / 2 - ((f.w / 2) * Math.sin(a) + (f.h / 2) * Math.cos(a));
  return { ...transformPoint(parent, dx, dy), angle: parent.angle + rotation };
}
export function importSketch(
  bytes: Uint8Array,
  fileName = "Imported Sketch document",
): SketchImport {
  if (bytes.length > 32_000_000) throw Error("Sketch archive exceeds 32 MB");
  let total = 0,
    entries = 0;
  const seen = new Set<string>();
  const files = unzipSync(bytes, {
    filter: (f) => {
      entries++;
      if (
        entries > 1500 ||
        f.name.includes("\\") ||
        f.name.includes("\0") ||
        f.name.startsWith("/") ||
        f.name.split("/").some((p) => p === "..") ||
        seen.has(f.name)
      )
        throw Error("Unsafe or oversized Sketch archive");
      seen.add(f.name);
      if (
        !(
          /^(meta|document)\.json$/.test(f.name) ||
          /^pages\/[^/]+\.json$/.test(f.name) ||
          /^images\/[^/]+$/.test(f.name)
        )
      )
        return false;
      if (f.originalSize > 8_000_000)
        throw Error("Sketch archive entry exceeds limit");
      total += f.originalSize;
      if (total > 40_000_000)
        throw Error("Sketch archive expansion limit exceeded");
      return true;
    },
  });
  function json(name: string): J {
    const data = files[name];
    if (!data) throw Error("Missing Sketch entry: " + name);
    if (data.length > 8_000_000) throw Error("Invalid Sketch entry size");
    const obj = rec(JSON.parse(strFromU8(data)));
    return obj;
  }
  const metadata = json("meta.json"),
    source = json("document.json");
  const report: CompatibilityReport = {
    format: "Sketch",
    sourceVersion: str(
      metadata.appVersion,
      String(metadata.version ?? "unknown"),
    ),
    imported: 0,
    partial: 0,
    unsupported: 0,
    notes: [],
  };
  const note = (
    level: CompatibilityReport["notes"][number]["level"],
    layer: string,
    message: string,
  ) => {
    if (level === "partial") report.partial++;
    if (level === "unsupported") report.unsupported++;
    if (report.notes.length < 1000)
      report.notes.push({ level, layer: layer.slice(0, 200), message });
  };
  note(
    "info",
    "Document",
    "Sketch archive retained on disk; SVG Studio imports supported content into a new document. Unsupported shared styles, text runs and symbols are not silently interpreted.",
  );
  const doc = newDocument();
  doc.name = fileName.replace(/\.sketch$/i, "");
  doc.boards = [];
  let objects = 0,
    embedded = 0;
  function paint(layer: J, name: string): Paint {
    const style = rec(layer.style),
      fills = arr(style.fills)
        .map(rec)
        .filter((f) => f.isEnabled !== false);
    if (fills.length > 1)
      note("partial", name, "Multiple fills: using the topmost enabled fill.");
    const fill = fills[fills.length - 1];
    if (!fill) return solid("none");
    if (num(fill.fillType) === 0) {
      if (num(rec(fill.color).alpha, 1) !== 1)
        note("partial", name, "Fill alpha approximated by object opacity.");
      return solid(rgb(fill.color));
    }
    if (num(fill.fillType) === 1) {
      const g = rec(fill.gradient),
        type = num(g.gradientType);
      if (type !== 0 && type !== 1) {
        note("partial", name, "Angular gradient unsupported; first stop used.");
        return solid(rgb(rec(arr(g.stops)[0]).color));
      }
      const stops = arr(g.stops)
        .slice(0, 32)
        .map((s) => {
          const v = rec(s);
          return { offset: clamp(num(v.position), 0, 1), color: rgb(v.color) };
        });
      if (stops.length < 2) return solid(stops[0]?.color ?? "#000000");
      let angle = 0;
      try {
        const from = parsePoint(g.from, 1, 1),
          to = parsePoint(g.to, 1, 1);
        angle = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
      } catch {}
      note(
        "partial",
        name,
        "Gradient stop colors imported; exact Sketch gradient positions/alpha approximated.",
      );
      return { kind: type === 0 ? "linear" : "radial", stops, angle };
    }
    note("partial", name, "Pattern or image fill not converted.");
    return solid("none");
  }
  function walk(
    value: unknown,
    board: Board,
    parent: Transform,
    groups: { id: string; name: string }[],
    depth: number,
    parentOpacity = 1,
  ) {
    if (depth > 16) throw Error("Sketch nesting exceeds limit");
    if (++objects > 10000) throw Error("Sketch layer count exceeds limit");
    const layer = rec(value),
      name = str(layer.name, "Layer"),
      cls = str(layer._class),
      f = frame(layer),
      rotation = -num(layer.rotation),
      here = compose(parent, f, rotation);
    const opacity = clamp(
      num(rec(rec(layer.style).contextSettings).opacity, 1) * parentOpacity,
      0,
      1,
    );
    if (
      layer.hasClippingMask ||
      layer.isFlippedHorizontal ||
      layer.isFlippedVertical
    )
      note("partial", name, "Clipping or flip metadata is not converted.");
    if (cls === "group" || cls === "shapeGroup") {
      if (
        cls === "shapeGroup" &&
        arr(layer.layers).some((v) => num(rec(v).booleanOperation, -1) !== -1)
      )
        note(
          "partial",
          name,
          "Sketch shape-group Boolean operations are not evaluated.",
        );
      if (opacity !== 1)
        note(
          "partial",
          name,
          "Group opacity applied per leaf; overlaps may differ.",
        );
      const group = { id: uid(), name: name.slice(0, 200) };
      for (const child of arr(layer.layers))
        walk(child, board, here, [...groups, group], depth + 1, opacity);
      // Group visibility and lock are reflected in leaves.
      if (layer.isVisible === false || layer.isLocked === true)
        for (const s of board.objects)
          if (s.groupPath?.some((g) => g.id === group.id)) {
            if (layer.isVisible === false) s.hidden = true;
            if (layer.isLocked === true) s.locked = true;
          }
      return;
    }
    let s: Shape;
    const center = transformPoint(here, f.w / 2, f.h / 2);
    if (
      cls === "rectangle" ||
      cls === "oval" ||
      cls === "triangle" ||
      cls === "polygon" ||
      cls === "star"
    ) {
      s = shape(
        cls === "rectangle"
          ? "rect"
          : cls === "oval"
            ? "ellipse"
            : cls === "star"
              ? "star"
              : "polygon",
        center.x - f.w / 2,
        center.y - f.h / 2,
        f.w,
        f.h,
      );
      if (cls === "rectangle")
        s.radius = clamp(num(layer.fixedRadius), 0, Math.min(f.w, f.h) / 2);
      if (cls === "triangle" || cls === "polygon" || cls === "star")
        note(
          "partial",
          name,
          "Parametric shape converted to native default polygon/star geometry.",
        );
    } else if (cls === "shapePath") {
      s = shape("path", center.x - f.w / 2, center.y - f.h / 2, f.w, f.h);
      try {
        s.points = arr(layer.points)
          .slice(0, 20000)
          .map((v) => {
            const p = rec(v),
              q = parsePoint(p.point, f.w, f.h);
            if (p.hasCurveFrom) {
              const a = parsePoint(p.curveFrom, f.w, f.h);
              q.inX = a.x - q.x;
              q.inY = a.y - q.y;
            }
            if (p.hasCurveTo) {
              const a = parsePoint(p.curveTo, f.w, f.h);
              q.outX = a.x - q.x;
              q.outY = a.y - q.y;
            }
            return q;
          });
        s.closed = layer.isClosed === true;
        if (s.points.length < 2) throw Error("Missing path points");
      } catch (e) {
        note("unsupported", name, "Invalid or unsupported path: " + String(e));
        return;
      }
    } else if (cls === "text") {
      s = shape("text", center.x - f.w / 2, center.y - f.h / 2, f.w, f.h);
      const a = rec(layer.attributedString);
      s.text = str(a.string, "");
      const first = rec(arr(a.attributes)[0]);
      const attrs = rec(first.attributes),
        font = rec(rec(attrs.MSAttributedStringFontAttribute).attributes);
      s.fontSize = clamp(num(font.size, 16), 1, 1000);
      s.fill = solid(rgb(attrs.MSAttributedStringColorAttribute));
      if (arr(a.attributes).length > 1 || font.name)
        note(
          "partial",
          name,
          "Text runs/font imported as plain editable text with first font size; typographic fidelity limited.",
        );
    } else if (cls === "bitmap") {
      const ref = str(rec(layer.image)._ref),
        file = files[ref] ?? files["images/" + ref];
      if (!file) {
        note("unsupported", name, "Missing embedded bitmap");
        return;
      }
      try {
        embedded += file.length;
        if (embedded > 10_000_000)
          throw Error("Document image budget exceeded");
        s = {
          ...shape("image", center.x - f.w / 2, center.y - f.h / 2, f.w, f.h),
          imageData: bytesDataUrl(file),
          fill: solid("none"),
        };
      } catch (e) {
        note("unsupported", name, String(e));
        return;
      }
    } else {
      note("unsupported", name, "Layer class not supported: " + cls);
      return;
    }
    s.name = name;
    s.rotation = here.angle;
    s.hidden = layer.isVisible === false;
    s.locked = layer.isLocked === true;
    s.opacity = opacity;
    s.groupPath = groups;
    const style = rec(layer.style);
    if (cls !== "text" && cls !== "bitmap") s.fill = paint(layer, name);
    const border = arr(style.borders)
      .map(rec)
      .filter((b) => b.isEnabled !== false);
    if (border.length) {
      s.stroke = rgb(border[border.length - 1].color);
      s.strokeWidth = clamp(
        num(border[border.length - 1].thickness, 1),
        0,
        1000,
      );
      if (border.length > 1 || num(border[border.length - 1].fillType) !== 0)
        note("partial", name, "Only the topmost solid border was retained.");
    }
    if (
      [...arr(style.shadows), ...arr(style.innerShadows)].some(
        (v) => rec(v).isEnabled !== false,
      ) ||
      rec(style.blur).isEnabled === true
    )
      note("partial", name, "Shadow/blur effects not converted.");
    board.objects.push(s);
    report.imported++;
  }
  const refs = arr(source.pages)
    .map(rec)
    .map((p) => str(p._ref))
    .filter(Boolean)
    .map((p) => (p.endsWith(".json") ? p : p + ".json"));
  const pageNames = refs.length
    ? refs
    : Object.keys(files).filter((n) => /^pages\/[^/]+\.json$/.test(n));
  if (!pageNames.length) throw Error("Sketch file contains no pages");
  for (const pageName of pageNames) {
    if (!/^pages\/[^/]+\.json$/.test(pageName))
      throw Error("Invalid Sketch page reference");
    const page = json(pageName),
      layers = arr(page.layers).map(rec),
      rootLayers = layers.filter((l) => l._class !== "artboard");
    for (const layer of layers.filter((l) => l._class === "artboard")) {
      if (doc.boards.length >= 100)
        throw Error("Sketch artboard count exceeds limit");
      const f = frame(layer),
        board: Board = {
          id: uid(),
          name: str(layer.name, "Artboard"),
          width: f.w,
          height: f.h,
          objects: [],
        };
      for (const child of arr(layer.layers)) walk(child, board, origin, [], 0);
      doc.boards.push(board);
    }
    if (rootLayers.length || !layers.length) {
      const bounds = rootLayers.map(frame),
        left = Math.min(0, ...bounds.map((f) => f.x)),
        top = Math.min(0, ...bounds.map((f) => f.y));
      const board: Board = {
        id: uid(),
        name: str(page.name, "Page"),
        width: clamp(
          Math.max(960, ...bounds.map((f) => f.x + f.w - left)),
          1,
          16384,
        ),
        height: clamp(
          Math.max(640, ...bounds.map((f) => f.y + f.h - top)),
          1,
          16384,
        ),
        objects: [],
      };
      for (const layer of rootLayers)
        walk(layer, board, { x: -left, y: -top, angle: 0 }, [], 0);
      doc.boards.push(board);
    }
  }
  if (!doc.boards.length) throw Error("No usable Sketch artboards");
  doc.activeBoard = doc.boards[0].id;
  return { document: parseDocument(JSON.stringify(doc)), report };
}
