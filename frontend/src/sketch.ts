import { applyAlphaMask } from "./alphaMask";
import { decodeConstraints } from "./sketchConstraints";
import { validateRasterStack } from "./rasterStack";
import { materializeComponent, linkImportedInstance } from "./components";
import type { ComponentDefinition } from "./model";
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
  Appearance,
  defaultTypography,
  TextRun,
  polygonPoints,
} from "./model";
import { bytesDataUrl } from "./images";
import { clipToRegion, maskRegions } from "./clipping";
import type { MultiPolygon } from "polygon-clipping";
import { booleanShapes } from "./geometry";
type J = Record<string, unknown>;
export type CompatibilityReport = {
  format: "Sketch";
  direction?: "import" | "export";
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
type Transform = {
  x: number;
  y: number;
  angle: number;
  flip?: number;
  scale?: number;
};
const origin: Transform = { x: 0, y: 0, angle: 0 };
function transformPoint(t: Transform, x: number, y: number) {
  const a = (t.angle * Math.PI) / 180;
  x *= t.scale ?? 1;
  y *= (t.scale ?? 1) * (t.flip ?? 1);
  return {
    x: t.x + x * Math.cos(a) - y * Math.sin(a),
    y: t.y + x * Math.sin(a) + y * Math.cos(a),
  };
}
function compose(
  parent: Transform,
  f: ReturnType<typeof frame>,
  rotation: number,
  flipX = false,
  flipY = false,
): Transform {
  const center = transformPoint(parent, f.x + f.w / 2, f.y + f.h / 2),
    flip = (parent.flip ?? 1) * (flipX ? -1 : 1) * (flipY ? -1 : 1),
    angle = parent.angle + (parent.flip ?? 1) * (rotation + (flipX ? 180 : 0));
  const t = { x: 0, y: 0, angle, flip, scale: parent.scale ?? 1 },
    mid = transformPoint(t, f.w / 2, f.h / 2);
  return { ...t, x: center.x - mid.x, y: center.y - mid.y };
}
function curvePoints(layer: J, w: number, h: number): Point[] {
  const src = arr(layer.points);
  if (src.length > 20000) throw Error("Sketch path point budget exceeded");
  return src.map((v) => {
    const p = rec(v),
      q = parsePoint(p.point, w, h);
    if (p.hasCurveFrom) {
      const a = parsePoint(p.curveFrom, w, h);
      q.inX = a.x - q.x;
      q.inY = a.y - q.y;
    }
    if (p.hasCurveTo) {
      const a = parsePoint(p.curveTo, w, h);
      q.outX = a.x - q.x;
      q.outY = a.y - q.y;
    }
    return q;
  });
}
const blendList = [
  "normal",
  "darken",
  "multiply",
  "color-burn",
  "lighten",
  "screen",
  "color-dodge",
  "overlay",
  "soft-light",
  "hard-light",
  "difference",
  "exclusion",
  "hue",
  "saturation",
  "color",
  "luminosity",
] as const;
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
    direction: "import",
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
    "Sketch source is not modified. Editable content is converted into a native document; inspect fidelity notes before exporting.",
  );
  const styleNames = new Map<string, string>();
  const styles = new Map<string, J>(),
    symbols = new Map<string, J>();
  for (const container of [source.layerStyles, source.layerTextStyles])
    for (const item of arr(rec(container).objects).map(rec)) {
      const id = str(item.do_objectID);
      if (id) {
        styles.set(id, rec(item.value));
        styleNames.set(id, str(item.name, "Shared style").slice(0, 200));
      }
    }
  for (const item of [
    ...arr(source.foreignLayerStyles),
    ...arr(source.foreignTextStyles),
  ].map(rec)) {
    const entry = rec(item.localSharedStyle ?? item.sharedStyle);
    if (str(entry.do_objectID)) {
      styles.set(str(entry.do_objectID), rec(entry.value));
      styleNames.set(
        str(entry.do_objectID),
        str(entry.name, "Shared style").slice(0, 200),
      );
    }
  }
  for (const item of arr(source.foreignSymbols).map(rec)) {
    const m = rec(item.symbolMaster ?? item.originalMaster);
    if (str(m.symbolID)) symbols.set(str(m.symbolID), m);
  }
  function indexSymbols(layers: unknown[], depth = 0) {
    if (depth > 16) throw Error("Sketch symbol nesting exceeds limit");
    for (const value of layers) {
      const l = rec(value);
      if (l._class === "symbolMaster" && str(l.symbolID))
        symbols.set(str(l.symbolID), l);
      if (Array.isArray(l.layers)) indexSymbols(l.layers, depth + 1);
    }
  }
  for (const path of Object.keys(files).filter((n) =>
    /^pages\/[^/]+\.json$/.test(n),
  ))
    indexSymbols(arr(json(path).layers));
  function resolve(layer: J): J {
    const ref = str(layer.sharedStyleID),
      shared = styles.get(ref);
    if (!shared) return layer;
    return { ...layer, style: { ...shared, ...rec(layer.style) } };
  }
  const doc = newDocument();
  doc.name = fileName.replace(/\.sketch$/i, "");
  doc.boards = [];
  const linked: {
    symbolId: string;
    board: Board;
    leaves: Shape[];
    name: string;
    x: number;
    y: number;
    w: number;
    h: number;
    instanceId: string;
  }[] = [];
  let indexingMasters = false;
  let objects = 0,
    embedded = 0;
  const imageCache = new Map<string, string>();
  function embeddedImage(ref: string) {
    if (
      !ref ||
      !/^(?:images\/)?[^/\\]+$/.test(ref) ||
      ref === "." ||
      ref === ".."
    )
      throw Error("Invalid bitmap reference");
    const path = ref.startsWith("images/") ? ref : "images/" + ref;
    const cached = imageCache.get(path);
    if (cached) return cached;
    const file = files[path];
    if (!file) throw Error("Missing embedded bitmap");
    embedded += file.length;
    if (embedded > 20_000_000) throw Error("Document image budget exceeded");
    const data = bytesDataUrl(file);
    imageCache.set(path, data);
    return data;
  }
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
          return {
            offset: clamp(num(v.position), 0, 1),
            color: rgb(v.color),
            opacity: clamp(num(rec(v.color).alpha, 1), 0, 1),
          };
        });
      if (stops.length < 2) return solid(stops[0]?.color ?? "#000000");
      let angle = 0,
        geometry: Extract<Paint, { kind: "linear" | "radial" }>["geometry"];
      try {
        const from = parsePoint(g.from, 1, 1),
          to = parsePoint(g.to, 1, 1);
        if ([from.x, from.y, to.x, to.y].every((v) => Math.abs(v) <= 100))
          geometry = { from: [from.x, from.y], to: [to.x, to.y] };
        angle = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
      } catch {
        note("partial", name, "Invalid gradient positions; defaults used.");
      }
      if (type === 1 && num(g.elipseLength, 1) !== 1)
        note("partial", name, "Elliptic radial gradient aspect approximated.");
      return { kind: type === 0 ? "linear" : "radial", stops, angle, geometry };
    }
    note("partial", name, "Pattern or image fill not converted.");
    return solid("none");
  }
  function styleShape(s: Shape, layer: J, name: string, parentOpacity: number) {
    const style = rec(layer.style),
      ctx = rec(style.contextSettings);
    s.opacity = clamp(num(ctx.opacity, 1) * parentOpacity, 0, 1);
    const appearance: Appearance = { ...s.appearance };
    const blend = blendList[num(ctx.blendMode)];
    if (blend && blend !== "normal") appearance.blend = blend;
    else if (num(ctx.blendMode) > 15)
      note("partial", name, "Unsupported blend mode; Normal used.");
    const fill = arr(style.fills)
      .map(rec)
      .filter((f) => f.isEnabled !== false)
      .at(-1);
    if (fill)
      appearance.fillOpacity = clamp(
        num(rec(fill.contextSettings).opacity, 1) *
          (num(fill.fillType) === 0 ? num(rec(fill.color).alpha, 1) : 1),
        0,
        1,
      );
    const borders = arr(style.borders)
        .map(rec)
        .filter((b) => b.isEnabled !== false),
      border = borders.at(-1);
    if (border) {
      s.stroke = rgb(border.color);
      s.strokeWidth = clamp(num(border.thickness, 1), 0, 1000);
      appearance.strokeOpacity = clamp(
        num(rec(border.contextSettings).opacity, 1) *
          num(rec(border.color).alpha, 1),
        0,
        1,
      );
      if (
        borders.length > 1 ||
        num(border.fillType) !== 0 ||
        num(border.position) !== 0
      )
        note("partial", name, "Only topmost solid centered border retained.");
    } else {
      s.stroke = "none";
      s.strokeWidth = 0;
    }
    const opts = rec(style.borderOptions);
    if (opts.isEnabled !== false) {
      const cap = (["butt", "round", "square"] as const)[
          num(opts.lineCapStyle)
        ],
        join = (["miter", "round", "bevel"] as const)[num(opts.lineJoinStyle)];
      if (cap) appearance.cap = cap;
      if (join) appearance.join = join;
      const dash = arr(opts.dashPattern)
        .slice(0, 16)
        .map((v) => clamp(num(v), 0, 10000));
      if (dash.length) appearance.dash = dash;
    }
    const shadows = arr(style.shadows)
        .map(rec)
        .filter((v) => v.isEnabled !== false),
      shadow = shadows.at(-1);
    if (shadow) {
      appearance.shadow = {
        x: clamp(num(shadow.offsetX), -10000, 10000),
        y: clamp(num(shadow.offsetY), -10000, 10000),
        blur: clamp(num(shadow.blurRadius), 0, 500),
        color: rgb(shadow.color),
        opacity: clamp(
          num(rec(shadow.color).alpha, 1) *
            num(rec(shadow.contextSettings).opacity, 1),
          0,
          1,
        ),
      };
      if (shadows.length > 1 || num(shadow.spread) !== 0)
        note("partial", name, "Only one outer shadow; spread is not retained.");
    }
    const blur = rec(style.blur);
    if (blur.isEnabled === true) {
      if (num(blur.type) === 0)
        appearance.blur = clamp(num(blur.radius), 0, 500);
      else note("partial", name, "Non-Gaussian blur not converted.");
    }
    if (
      arr(style.innerShadows).some((v) => rec(v).isEnabled !== false) ||
      rec(style.colorControls).isEnabled === true
    )
      note("partial", name, "Inner shadow or color controls not converted.");
    s.appearance = appearance;
    s.evenOdd = num(style.windingRule) === 1 || s.evenOdd;
  }
  function walkSiblings(
    values: unknown[],
    board: Board,
    parent: Transform,
    groups: { id: string; name: string }[],
    depth: number,
    parentOpacity = 1,
    chain: string[] = [],
    overrides: Map<string, unknown> = new Map(),
  ) {
    let mask: MultiPolygon | undefined;
    let alphaSource: Shape | undefined;
    for (const value of values) {
      const l = rec(value),
        name = str(l.name, "Layer");
      if (l.shouldBreakMaskChain === true) {
        mask = undefined;
        alphaSource = undefined;
      }
      const start = board.objects.length;
      walk(
        value,
        board,
        parent,
        groups,
        depth,
        parentOpacity,
        chain,
        overrides,
      );
      if (mask !== undefined) {
        for (let i = start; i < board.objects.length; i++)
          try {
            board.objects[i] = clipToRegion(board.objects[i], mask);
          } catch (e) {
            note("partial", name, "Outline clipping failed: " + String(e));
          }
      }
      if (alphaSource)
        for (let i = start; i < board.objects.length; i++)
          try {
            board.objects[i] = applyAlphaMask(
              board.objects[i],
              alphaSource,
              parentOpacity > 0 ? alphaSource.opacity / parentOpacity : 0,
            );
          } catch (e) {
            note("partial", name, "Alpha mask not converted: " + String(e));
          }
      if (l.hasClippingMask === true) {
        const leaves = board.objects.slice(start);
        alphaSource = undefined;
        const alpha = num(l.clippingMaskMode) !== 0;
        if (alpha) {
          mask = undefined;
          if (leaves.length === 1 && !leaves[0].hidden)
            try {
              applyAlphaMask(leaves[0], leaves[0]);
              alphaSource = leaves[0];
              board.objects[start] = { ...leaves[0], hidden: true };
              note(
                "info",
                name,
                "Alpha mask coverage preserved as editable snapshot; source retained hidden.",
              );
            } catch (e) {
              note("partial", name, "Unsupported alpha mask: " + String(e));
            }
          else
            note(
              "partial",
              name,
              "Complex or invisible alpha mask not converted.",
            );
          continue;
        }
        if (leaves.length === 1 && !leaves[0].hidden) {
          try {
            mask = maskRegions(leaves[0]);
            note(
              "partial",
              name,
              "Outline mask retained as editable source and per-layer clipped geometry; live mask linkage is not retained.",
            );
          } catch (e) {
            mask = undefined;
            note("partial", name, "Unsupported mask geometry: " + String(e));
          }
        } else {
          mask = undefined;
          note(
            "partial",
            name,
            "Complex or invisible mask source not converted.",
          );
        }
      }
    }
  }
  function walk(
    value: unknown,
    board: Board,
    parent: Transform,
    groups: { id: string; name: string }[],
    depth: number,
    parentOpacity = 1,
    chain: string[] = [],
    overrides: Map<string, unknown> = new Map(),
  ) {
    if (depth > 16) throw Error("Sketch nesting exceeds limit");
    if (++objects > 10000) throw Error("Sketch layer count exceeds limit");
    const raw = rec(value),
      overrideStyle =
        overrides.get(str(raw.do_objectID) + "_layerStyle") ??
        overrides.get(str(raw.do_objectID) + "_textStyle");
    const layer =
        typeof overrideStyle === "string" && styles.has(overrideStyle)
          ? {
              ...raw,
              sharedStyleID: overrideStyle,
              style: styles.get(overrideStyle),
            }
          : resolve(raw),
      name = str(layer.name, "Layer"),
      cls = str(layer._class),
      f = frame(layer),
      rotation = -num(layer.rotation),
      here = compose(
        parent,
        f,
        rotation,
        layer.isFlippedHorizontal === true,
        layer.isFlippedVertical === true,
      ),
      effectiveW = f.w * (here.scale ?? 1),
      effectiveH = f.h * (here.scale ?? 1);
    const opacity = clamp(
      num(rec(rec(layer.style).contextSettings).opacity, 1) * parentOpacity,
      0,
      1,
    );

    if (layer.sharedStyleID && !styles.has(str(layer.sharedStyleID)))
      note(
        "partial",
        name,
        "Referenced shared style unavailable; local style used.",
      );
    const lid = str(layer.do_objectID),
      visible =
        layer.isVisible !== false &&
        overrides.get(lid + "_isVisible") !== false;
    if (cls === "symbolInstance") {
      const symbolId = str(
          overrides.get(lid + "_symbolID"),
          str(layer.symbolID),
        ),
        master = symbols.get(symbolId);
      if (!master || chain.includes(symbolId) || chain.length >= 8) {
        note("unsupported", name, "Unresolved or cyclic symbol instance");
        return;
      }
      const m = frame(master),
        scaleX = f.w / m.w,
        scaleY = f.h / m.h,
        scale = Math.min(scaleX, scaleY);
      const group = { id: uid(), name: name.slice(0, 200) },
        local = new Map<string, unknown>();
      for (const [k, v] of overrides)
        if (k.startsWith(lid + "/")) local.set(k.slice(lid.length + 1), v);
      for (const ov of arr(layer.overrideValues).map(rec)) {
        const key = str(ov.overrideName),
          match =
            /^([^/]+(?:\/[^/]+){0,7})_(stringValue|isVisible|symbolID|layerStyle|textStyle|image)$/.exec(
              key,
            );
        if (
          match &&
          ((match[2] === "isVisible" && typeof ov.value === "boolean") ||
            (match[2] === "image" && typeof rec(ov.value)._ref === "string") ||
            (["stringValue", "symbolID", "layerStyle", "textStyle"].includes(
              match[2],
            ) &&
              typeof ov.value === "string"))
        )
          local.set(key, ov.value);
        else
          note(
            "partial",
            name,
            "Unsupported symbol override: " + key.slice(0, 100),
          );
      }
      const masterChildren = arr(master.layers).map(rec);
      const directResize =
        !chain.length &&
        Math.abs(here.angle) < 0.0001 &&
        (here.flip ?? 1) === 1 &&
        (here.scale ?? 1) === 1 &&
        (Math.abs(scaleX - 1) > 0.001 || Math.abs(scaleY - 1) > 0.001) &&
        masterChildren.length > 0 &&
        masterChildren.length <= 512 &&
        masterChildren.every(
          (ch) =>
            ["rectangle", "oval", "bitmap"].includes(str(ch._class)) &&
            !ch.hasClippingMask &&
            !num(ch.rotation) &&
            decodeConstraints(ch.resizingConstraint ?? 63),
        );
      if (directResize) {
        const temp: Board = {
          id: uid(),
          name,
          width: m.w,
          height: m.h,
          objects: [],
        };
        walkSiblings(
          masterChildren,
          temp,
          origin,
          [...groups, group],
          depth + 1,
          opacity,
          [...chain, symbolId],
          local,
        );
        if (temp.objects.length === masterChildren.length) {
          const constraints = Object.fromEntries(
            temp.objects.map((o, i) => [
              o.id,
              decodeConstraints(masterChildren[i].resizingConstraint ?? 63)!,
            ]),
          );
          const variant = {
            id: uid(),
            name,
            width: m.w,
            height: m.h,
            objects: temp.objects,
            constraints,
          };
          const component = { id: uid(), name, variants: [variant] };
          const leaves = materializeComponent(
            component,
            variant,
            here.x,
            here.y,
            f.w,
            f.h,
            group.id,
          ).map((o, i) => ({
            ...o,
            component: undefined,
            groupPath: [...groups, group],
            // Native resizing does not uniformly scale border width, corner radius or type.
            strokeWidth: temp.objects[i].strokeWidth,
            radius: temp.objects[i].radius,
            hidden: o.hidden || !visible,
            locked: o.locked || layer.isLocked === true,
          }));
          board.objects.push(...leaves);
          if (!indexingMasters)
            linked.push({
              symbolId,
              board,
              leaves,
              name,
              x: here.x,
              y: here.y,
              w: f.w,
              h: f.h,
              instanceId: group.id,
            });
          return;
        }
        // Unsupported direct children are retained, rather than walked twice.
        board.objects.push(
          ...temp.objects.map((o) => ({
            ...o,
            x: o.x + here.x,
            y: o.y + here.y,
          })),
        );
        note(
          "partial",
          name,
          "Incomplete symbol resize retained as editable layers.",
        );
        return;
      }
      if (Math.abs(scaleX - scaleY) > 0.001)
        note(
          "partial",
          name,
          "Complex nonuniform symbol fitted uniformly; native responsive layout is not fully representable.",
        );
      const centerOffset = transformPoint(
        here,
        (f.w - m.w * scale) / 2,
        (f.h - m.h * scale) / 2,
      );
      const t = { ...here, ...centerOffset, scale: (here.scale ?? 1) * scale };
      const start = board.objects.length;
      walkSiblings(
        arr(master.layers),
        board,
        t,
        [...groups, group],
        depth + 1,
        opacity,
        [...chain, symbolId],
        local,
      );
      for (const s of board.objects.slice(start)) {
        if (!visible) s.hidden = true;
        if (layer.isLocked === true) s.locked = true;
      }
      // Only top-level, unrotated, uniformly scaled instances have a reliable editable frame.
      if (
        !indexingMasters &&
        !chain.length &&
        Math.abs(here.angle) < 0.0001 &&
        (here.flip ?? 1) === 1 &&
        Math.abs(scaleX - scaleY) < 0.001 &&
        board.objects.length > start
      )
        linked.push({
          symbolId,
          board,
          leaves: board.objects.slice(start),
          name,
          x: t.x,
          y: t.y,
          w: m.w * (t.scale ?? 1),
          h: m.h * (t.scale ?? 1),
          instanceId: group.id,
        });
      else if (!indexingMasters && !chain.length)
        note(
          "partial",
          name,
          "Transformed symbol flattened into editable layers; live frame unavailable.",
        );

      return;
    }
    if (cls === "group" || cls === "shapeGroup" || cls === "symbolMaster") {
      const group = { id: uid(), name: name.slice(0, 200) },
        start = board.objects.length,
        before = report.imported;
      const children = arr(layer.layers);
      walkSiblings(
        children,
        board,
        here,
        [...groups, group],
        depth + 1,
        cls === "shapeGroup" ? parentOpacity : opacity,
        chain,
        overrides,
      );
      const leaves = board.objects.slice(start);
      if (
        cls === "shapeGroup" &&
        leaves.length === children.length &&
        leaves.length &&
        leaves.every((s) => !s.hidden && s.clipRegions === undefined) &&
        children.every(
          (v) =>
            !["group", "symbolInstance", "shapeGroup"].includes(
              str(rec(v)._class),
            ),
        )
      ) {
        try {
          let result = leaves[0],
            ops = children.map((v) => num(rec(v).booleanOperation, -1));
          if (leaves.length > 1) {
            for (let i = 1; i < leaves.length; i++) {
              const mode =
                ops[i] === 1
                  ? "subtract"
                  : ops[i] === 2
                    ? "intersect"
                    : ops[i] === 3
                      ? "exclude"
                      : "union";
              const next = booleanShapes([result, leaves[i]], mode);
              if (!next) throw Error("Empty/redundant Boolean result");
              result = next;
            }
          }
          result = {
            ...result,
            name,
            groupPath: groups,
            hidden: !visible,
            locked: layer.isLocked === true || result.locked,
          };
          if (Object.keys(rec(layer.style)).length) {
            result.fill = paint(layer, name);
            styleShape(result, layer, name, parentOpacity);
          }
          board.objects.splice(start, leaves.length, result);
          report.imported = before + 1;
          if (leaves.length > 1)
            note(
              "partial",
              name,
              "Boolean group evaluated as editable compound polygon; Bézier topology approximated.",
            );
          return;
        } catch {
          note(
            "partial",
            name,
            "Boolean group could not be evaluated; component layers retained.",
          );
        }
      }
      if (opacity !== 1)
        note(
          "partial",
          name,
          "Group opacity applied per leaf; overlaps may differ.",
        );
      if (cls === "symbolMaster")
        note(
          "partial",
          name,
          "Symbol master retained as editable group; component linkage not retained.",
        );
      for (const s of leaves) {
        if (!visible) s.hidden = true;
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
        center.x - effectiveW / 2,
        center.y - effectiveH / 2,
        effectiveW,
        effectiveH,
      );
      if (cls === "rectangle")
        s.radius = clamp(
          num(layer.fixedRadius) * (here.scale ?? 1),
          0,
          Math.min(effectiveW, effectiveH) / 2,
        );
      if ((cls !== "rectangle" && cls !== "oval") || layer.edited === true) {
        try {
          const pts = curvePoints(layer, effectiveW, effectiveH);
          if (pts.length >= 2) {
            s.kind = "path";
            s.points = pts;
            s.closed = layer.isClosed !== false;
            s.radius = 0;
          } else if (cls === "triangle") {
            s.kind = "path";
            s.points = polygonPoints(effectiveW, effectiveH, 3);
            s.closed = true;
          } else
            note(
              "partial",
              name,
              "Missing shape points; native primitive approximation.",
            );
        } catch {
          note(
            "partial",
            name,
            "Invalid custom shape points; native primitive used.",
          );
        }
      }
    } else if (cls === "shapePath") {
      s = shape(
        "path",
        center.x - effectiveW / 2,
        center.y - effectiveH / 2,
        effectiveW,
        effectiveH,
      );
      try {
        s.points = curvePoints(layer, effectiveW, effectiveH);
        s.closed = layer.isClosed === true;
        if (s.points.length < 2) throw Error("Missing path points");
      } catch (e) {
        note("unsupported", name, "Invalid or unsupported path: " + String(e));
        return;
      }
    } else if (cls === "text") {
      if (layer.automaticallyDrawOnUnderlyingPath === true)
        note(
          "partial",
          name,
          "Native Sketch underlying-path text imported as editable plain text.",
        );
      s = shape(
        "text",
        center.x - effectiveW / 2,
        center.y - effectiveH / 2,
        effectiveW,
        effectiveH,
      );
      const a = rec(layer.attributedString),
        first = rec(arr(a.attributes)[0]),
        textStyle = rec(rec(layer.style).textStyle),
        attrs =
          typeof overrideStyle === "string" && styles.has(overrideStyle)
            ? { ...rec(first.attributes), ...rec(textStyle.encodedAttributes) }
            : { ...rec(textStyle.encodedAttributes), ...rec(first.attributes) },
        font = rec(rec(attrs.MSAttributedStringFontAttribute).attributes),
        paragraph = rec(attrs.paragraphStyle);
      s.text = str(overrides.get(lid + "_stringValue"), str(a.string, ""));
      s.fontSize = clamp(num(font.size, 16) * (here.scale ?? 1), 1, 1000);
      s.fill = solid(rgb(attrs.MSAttributedStringColorAttribute));
      const post = str(font.name, "sans-serif"),
        family =
          (post.startsWith("Helvetica")
            ? "Helvetica"
            : post.replace(
                /[-_](Bold|Italic|Oblique|Regular|Medium|Light).*$/i,
                "",
              )
          )
            .replace(/[^-\p{L}\p{N} ., _]/gu, "")
            .slice(0, 200) || "sans-serif";
      s.typography = {
        ...defaultTypography,
        family,
        weight: /bold/i.test(post)
          ? 700
          : /medium/i.test(post)
            ? 500
            : /light/i.test(post)
              ? 300
              : 400,
        italic: /italic|oblique/i.test(post),
        align:
          num(paragraph.alignment) === 2
            ? "center"
            : num(paragraph.alignment) === 1
              ? "right"
              : "left",
        lineHeight: clamp(
          (num(
            paragraph.maximumLineHeight ?? paragraph.minimumLineHeight,
            num(font.size, 16) * 1.2,
          ) *
            (here.scale ?? 1)) /
            s.fontSize,
          0.5,
          5,
        ),
        letterSpacing: clamp(num(attrs.kerning) * (here.scale ?? 1), -100, 100),
        underline: num(attrs.underlineStyle) !== 0,
        strike: num(attrs.strikethroughStyle) !== 0,
      };
      s.appearance = {
        fillOpacity: clamp(
          num(rec(attrs.MSAttributedStringColorAttribute).alpha, 1),
          0,
          1,
        ),
      };
      if (
        arr(a.attributes).length > 1 &&
        !(typeof overrideStyle === "string" && styles.has(overrideStyle))
      ) {
        if (s.text !== str(a.string, ""))
          note(
            "partial",
            name,
            "Changed symbol string uses first text style; original ranges not applicable.",
          );
        else {
          const runs: TextRun[] = [];
          for (const raw of arr(a.attributes).slice(0, 256)) {
            const r = rec(raw),
              start = num(r.location, -1),
              end = start + num(r.length);
            if (
              !Number.isInteger(start) ||
              !Number.isInteger(end) ||
              start < 0 ||
              end <= start ||
              end > s.text.length
            )
              continue;
            const attrs = {
                ...rec(textStyle.encodedAttributes),
                ...rec(r.attributes),
              },
              f = rec(rec(attrs.MSAttributedStringFontAttribute).attributes),
              post = str(f.name, s.typography.family);
            const family =
              (post.startsWith("Helvetica")
                ? "Helvetica"
                : post.replace(
                    /[-_](Bold|Italic|Oblique|Regular|Medium|Light).*$/i,
                    "",
                  )
              )
                .replace(/[^-\p{L}\p{N} ., _]/gu, "")
                .trim()
                .slice(0, 200) || s.typography.family;
            runs.push({
              start,
              end,
              family,
              fontSize: clamp(
                num(f.size, num(font.size, 16)) * (here.scale ?? 1),
                1,
                1000,
              ),
              weight: /bold/i.test(post)
                ? 700
                : /medium/i.test(post)
                  ? 500
                  : /light/i.test(post)
                    ? 300
                    : 400,
              italic: /italic|oblique/i.test(post),
              color: attrs.MSAttributedStringColorAttribute
                ? rgb(attrs.MSAttributedStringColorAttribute)
                : s.fill.kind === "solid"
                  ? s.fill.color
                  : "#000000",
              opacity: clamp(
                num(rec(attrs.MSAttributedStringColorAttribute).alpha, 1),
                0,
                1,
              ),
              letterSpacing: clamp(
                num(attrs.kerning) * (here.scale ?? 1),
                -100,
                100,
              ),
              underline: num(attrs.underlineStyle) !== 0,
              strike: num(attrs.strikethroughStyle) !== 0,
            });
          }
          let end = 0;
          s.textRuns = runs
            .sort((a, b) => a.start - b.start)
            .filter((r) => {
              if (r.start < end) return false;
              end = r.end;
              return true;
            });
          if (s.textRuns.length !== arr(a.attributes).length)
            note(
              "partial",
              name,
              "Invalid, overlapping or excess styled ranges omitted.",
            );
          note(
            "info",
            name,
            "Multiple editable text ranges retained; platform font metrics and wrapping may differ.",
          );
        }
      }
    } else if (cls === "bitmap") {
      const ref = str(rec(overrides.get(lid + "_image") ?? layer.image)._ref);
      try {
        const imageData = embeddedImage(ref);
        s = {
          ...shape(
            "image",
            center.x - effectiveW / 2,
            center.y - effectiveH / 2,
            effectiveW,
            effectiveH,
          ),
          imageData,
          fill: solid("none"),
        };
        const metadata = rec(rec(layer.userInfo)["uz.kbrdev.svgstudio.raster"]);
        if (!overrides.has(lid + "_image") && metadata.compositeRef === ref) {
          try {
            const { compositeRef, layers, ...stack } = metadata;
            const restored = {
              ...stack,
              layers: arr(layers)
                .slice(0, 13)
                .map((item) => {
                  const { imageRef, materialRef, ...data } = rec(item);
                  return {
                    ...data,
                    imageData: embeddedImage(str(imageRef)),
                    ...(materialRef
                      ? { materialData: embeddedImage(str(materialRef)) }
                      : {}),
                  };
                }),
            };
            if (!validateRasterStack(restored))
              throw Error("Invalid raster layer metadata");
            s.rasterStack = restored;
            note(
              "info",
              name,
              "Editable raster layers and paint material restored.",
            );
          } catch (e) {
            note(
              "partial",
              name,
              "Paint stack metadata unavailable; composite bitmap retained.",
            );
          }
        }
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
    s.hidden = !visible;
    s.locked = layer.isLocked === true;
    s.groupPath = groups;
    s.appearance = { ...s.appearance, flipY: here.flip === -1 };
    if (cls !== "text" && cls !== "bitmap") s.fill = paint(layer, name);
    styleShape(s, layer, name, parentOpacity);
    const styleId = str(layer.sharedStyleID);
    if (styleId && styleNames.has(styleId))
      s.sketchStyle = {
        id: styleId.slice(0, 200),
        name: styleNames.get(styleId)!,
      };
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
      pageId = str(page.do_objectID, pageName).slice(0, 200),
      pageLabel = str(page.name, "Page").slice(0, 200),
      layers = arr(page.layers).map(rec),
      rootLayers = layers.filter(
        (l) => l._class !== "artboard" && l._class !== "symbolMaster",
      );
    for (const layer of layers.filter((l) => l._class === "artboard")) {
      if (doc.boards.length >= 100)
        throw Error("Sketch artboard count exceeds limit");
      const f = frame(layer),
        board: Board = {
          id: uid(),
          name: str(layer.name, "Artboard"),
          pageId,
          pageName: pageLabel,
          pageX: f.x,
          pageY: f.y,
          ...(layer.hasBackgroundColor === true
            ? {
                background: rgb(layer.backgroundColor),
                backgroundOpacity: clamp(
                  num(rec(layer.backgroundColor).alpha, 1),
                  0,
                  1,
                ),
              }
            : {}),
          width: f.w,
          height: f.h,
          objects: [],
        };
      walkSiblings(arr(layer.layers), board, origin, [], 0);
      doc.boards.push(board);
    }
    if (rootLayers.length || !layers.length) {
      if (doc.boards.length >= 100)
        throw Error("Sketch artboard count exceeds limit");
      const bounds = rootLayers.map(frame),
        left = Math.min(0, ...bounds.map((f) => f.x)),
        top = Math.min(0, ...bounds.map((f) => f.y));
      const board: Board = {
        id: uid(),
        name: str(page.name, "Page"),
        pageId,
        pageName: pageLabel,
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
      walkSiblings(rootLayers, board, { x: -left, y: -top, angle: 0 }, [], 0);
      doc.boards.push(board);
    }
  }
  // Import masters independently of page placement and retain local variants for
  // supported instances; nested or unsupported geometry stays editable and reported.
  const library: ComponentDefinition[] = [];
  const exportedGroups = new Map<string, ComponentDefinition>();

  indexingMasters = true;
  for (const [symbolId, master] of symbols) {
    if (library.length >= 128) {
      note(
        "partial",
        "Symbols",
        "Component library limit reached; remaining symbols remain flattened.",
      );
      break;
    }
    const f = frame(master),
      tmp: Board = {
        id: uid(),
        name: "Master",
        width: f.w,
        height: f.h,
        objects: [],
      };
    const oldImported = report.imported,
      oldPartial = report.partial,
      oldUnsupported = report.unsupported,
      oldNotes = report.notes.length;
    walkSiblings(arr(master.layers), tmp, origin, [], 0, 1, [symbolId]);
    const incomplete = report.unsupported > oldUnsupported;
    report.imported = oldImported;
    report.partial = oldPartial;
    report.unsupported = oldUnsupported;
    report.notes.length = oldNotes;
    if (incomplete || !tmp.objects.length || tmp.objects.length > 512) {
      note(
        "partial",
        str(master.name, "Symbol"),
        "Master could not be represented completely; instances remain editable groups.",
      );
      continue;
    }
    const metadata = rec(rec(master.userInfo)["uz.kbrdev.svgstudio"]),
      key = str(metadata.componentKey).slice(0, 200);
    const group = key ? exportedGroups.get(key) : undefined;
    const layerNodes = arr(metadata.nodeKeys),
      isTrusted =
        metadata.version === 1 &&
        layerNodes.length === tmp.objects.length &&
        layerNodes.every((v) => typeof v === "string" && v.length <= 190) &&
        new Set(layerNodes).size === layerNodes.length;
    const v = {
      id: uid(),
      name: isTrusted
        ? str(metadata.variantName, "Default").slice(0, 200)
        : "Default",
      width: f.w,
      height: f.h,
      objects: tmp.objects.map((s, i) => ({
        ...s,
        id: isTrusted ? "node-" + String(layerNodes[i]) : s.id,
        groupPath: undefined,
      })),
      constraints:
        undefined as import("./model").ComponentVariant["constraints"],
    };
    const children = arr(master.layers).map(rec);
    if (
      children.length === v.objects.length &&
      children.every(
        (ch) =>
          !["group", "shapeGroup", "symbolInstance"].includes(str(ch._class)),
      )
    ) {
      children.forEach((ch, i) => {
        const c = decodeConstraints(ch.resizingConstraint ?? 63);
        if (c && (c.horizontal !== "scale" || c.vertical !== "scale"))
          v.constraints = { ...v.constraints, [v.objects[i].id]: c };
        else if (!c)
          note(
            "partial",
            str(master.name, "Symbol"),
            "Unsupported resizing flag combination; proportional fallback.",
          );
      });
    }
    if (isTrusted) {
      const cs = rec(metadata.constraints);
      for (let i = 0; i < v.objects.length; i++) {
        const r = rec(cs[String(layerNodes[i])]);
        const modes = ["scale", "start", "end", "center", "stretch"];
        if (
          modes.includes(str(r.horizontal)) &&
          modes.includes(str(r.vertical))
        )
          v.constraints = {
            ...v.constraints,
            [v.objects[i].id]: {
              horizontal: r.horizontal as import("./model").ConstraintMode,
              vertical: r.vertical as import("./model").ConstraintMode,
            },
          };
      }
    }
    const c: ComponentDefinition =
      group && isTrusted && group.variants.length < 32
        ? group
        : {
            id: uid(),
            name: (isTrusted
              ? str(metadata.componentName, str(master.name, "Symbol"))
              : str(master.name, "Symbol")
            ).slice(0, 200),
            variants: [],
          };
    c.variants.push(v);
    if (!library.includes(c)) library.push(c);
    if (isTrusted && key && !exportedGroups.has(key))
      exportedGroups.set(key, c);

    for (const p of linked.filter((p) => p.symbolId === symbolId)) {
      // Match current board leaves by ID because outer masks may have replaced objects.
      const leaves = p.leaves
        .map((s) => p.board.objects.find((o) => o.id === s.id))
        .filter((s): s is Shape => !!s);
      const result = linkImportedInstance(
        c,
        v,
        leaves,
        p.x,
        p.y,
        p.w,
        p.h,
        p.instanceId,
      );
      if (!result) {
        note(
          "partial",
          p.name,
          "Symbol structure differs from master; retained as editable group.",
        );
        continue;
      }
      const replacements = new Map(result.map((s) => [s.id, s]));
      p.board.objects = p.board.objects.map((s) => replacements.get(s.id) ?? s);
      note("info", p.name, "Linked editable symbol instance retained.");
    }
  }
  for (const p of linked)
    if (!p.board.objects.some((s) => s.component?.instanceId === p.instanceId))
      note(
        "partial",
        p.name,
        "Live symbol link not retained; editable layers preserved.",
      );
  if (library.length) doc.components = library;
  if (!doc.boards.length && library.length)
    doc.boards.push({
      id: uid(),
      name: "Artboard 1",
      width: 960,
      height: 640,
      objects: [],
    });
  if (!doc.boards.length) throw Error("No usable Sketch artboards");
  doc.activeBoard = doc.boards[0].id;
  return { document: parseDocument(JSON.stringify(doc)), report };
}
