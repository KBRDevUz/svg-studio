import data from "./generated/iconCatalog.json";
import { parseSvgPath } from "./svgPath";
import { shape, solid, uid, type Shape, type Point } from "./model";
import { zipSync, strToU8 } from "fflate";

export type IconNode = [string, Record<string, string>];
export type CatalogIcon = { id: string; nodes: IconNode[] };
export type IconSettings = {
  size: number;
  color: string;
  weight: number;
  cap: "round" | "square" | "butt";
  join: "round" | "bevel" | "miter";
  gap: number;
};
export const catalog = data as unknown as {
  version: string;
  license: string;
  items: CatalogIcon[];
};
export const iconDefaults: IconSettings = {
  size: 96,
  color: "#29283a",
  weight: 2,
  cap: "round",
  join: "round",
  gap: 16,
};
export const iconCategories = {
  "All icons": "",
  "Arrows & navigation":
    "arrow|chevron|corner|move|navigation|compass|route|signpost",
  "Interface & controls":
    "panel|layout|menu|check|toggle|settings|slider|filter|search|cursor|mouse|list|grid|square|circle|maximize|minimize|expand|collapse|plus|minus|x$",
  "Design & illustration":
    "brush|pen|pencil|palette|paint|image|crop|layers|frame|ruler|shapes|vector|triangle|hexagon|polygon|blend|scissors|stamp|swatch",
  "Media & files":
    "file|folder|music|audio|video|camera|film|mic|play|pause|volume|headphone|screen|monitor",
  "Business & commerce":
    "bank|wallet|credit|receipt|shopping|cart|store|briefcase|chart|coins|currency|dollar|package|truck|badge",
  "People & communication":
    "user|person|contact|message|mail|phone|chat|smile|heart|hand|bell|speech",
  "Technology & devices":
    "code|terminal|cpu|server|database|network|wifi|bluetooth|laptop|smartphone|keyboard|bot|cloud|plug|battery|circuit|usb",
  "Nature & travel":
    "sun|moon|cloud|tree|leaf|flower|mountain|snow|wind|rain|flame|bird|fish|cat|dog|plane|car|train|map|globe|ship",
  "Security & status":
    "lock|shield|key|fingerprint|alert|warning|info|ban|circle-help|scan|verified|siren",
} as const;
export type IconCategory = keyof typeof iconCategories;

export function filterIcons(
  query: string,
  category: IconCategory,
  favorites?: Set<string>,
) {
  const tokens = query
    .toLowerCase()
    .trim()
    .split(/[\s_-]+/)
    .filter(Boolean);
  const pattern = new RegExp(iconCategories[category]);
  return catalog.items.filter(
    (icon) =>
      (!favorites || favorites.has(icon.id)) &&
      (!iconCategories[category] || pattern.test(icon.id)) &&
      tokens.every((token) => icon.id.includes(token)),
  );
}

export function validateIconSettings(s: IconSettings) {
  if (
    !Number.isFinite(s.size) ||
    s.size < 16 ||
    s.size > 512 ||
    !Number.isFinite(s.weight) ||
    s.weight < 0.5 ||
    s.weight > 4 ||
    !Number.isFinite(s.gap) ||
    s.gap < 0 ||
    s.gap > 128 ||
    !/^#[0-9a-f]{6}$/i.test(s.color) ||
    !["round", "square", "butt"].includes(s.cap) ||
    !["round", "bevel", "miter"].includes(s.join)
  )
    throw Error("Invalid icon size, stroke, color or spacing.");
}
const xml = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
function iconBody(icon: CatalogIcon, color: string) {
  return icon.nodes
    .map(
      ([tag, attrs]) =>
        "<" +
        tag +
        Object.entries(attrs)
          .map(
            ([k, v]) =>
              " " + k + '="' + xml(v === "currentColor" ? color : v) + '"',
          )
          .join("") +
        "/>",
    )
    .join("");
}
function style(s: IconSettings) {
  return (
    'fill="none" stroke="' +
    s.color +
    '" stroke-width="' +
    s.weight +
    '" stroke-linecap="' +
    s.cap +
    '" stroke-linejoin="' +
    s.join +
    '"'
  );
}
const notice = () =>
  "<metadata>" +
  xml("Lucide " + catalog.version + "\n" + catalog.license) +
  "</metadata>";
export function iconSvg(icon: CatalogIcon, s: IconSettings) {
  validateIconSettings(s);
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="' +
    s.size +
    '" height="' +
    s.size +
    '" ' +
    style(s) +
    ">" +
    notice() +
    iconBody(icon, s.color) +
    "</svg>"
  );
}
export function iconSprite(icons: CatalogIcon[], s: IconSettings) {
  validateIconSettings(s);
  return (
    '<svg xmlns="http://www.w3.org/2000/svg">' +
    notice() +
    icons
      .map(
        (icon) =>
          '<symbol id="' +
          icon.id +
          '" viewBox="0 0 24 24"><g ' +
          style(s) +
          ">" +
          iconBody(icon, s.color) +
          "</g></symbol>",
      )
      .join("") +
    "</svg>"
  );
}
export function iconZip(icons: CatalogIcon[], s: IconSettings) {
  return zipSync(
    Object.fromEntries([
      ...icons.map(
        (icon) => [icon.id + ".svg", strToU8(iconSvg(icon, s))] as const,
      ),
      ["LICENSE.txt", strToU8(catalog.license)],
      ["sprite.svg", strToU8(iconSprite(icons, s))],
    ]),
    { level: 6 },
  );
}

// Normalize every source primitive to editable Bézier contours. Lucide's filled
// circles retain their fill; stroke-only subpaths can be edited independently.
export function iconContours([tag, a]: IconNode) {
  const n = (k: string, fallback = 0) =>
    a[k] === undefined ? fallback : Number(a[k]);
  let d: string;
  if (tag === "path") d = a.d;
  else if (tag === "line") d = `M${n("x1")} ${n("y1")} L${n("x2")} ${n("y2")}`;
  else if (tag === "polygon" || tag === "polyline") {
    const p = a.points
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    d = "M" + p.join(" ") + (tag === "polygon" ? " Z" : "");
  } else if (tag === "circle" || tag === "ellipse") {
    const cx = n("cx"),
      cy = n("cy"),
      rx = n(tag === "circle" ? "r" : "rx"),
      ry = n(tag === "circle" ? "r" : "ry");
    d = `M${cx - rx} ${cy} A${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z`;
  } else if (tag === "rect") {
    const x = n("x"),
      y = n("y"),
      w = n("width"),
      h = n("height");
    const rx = Math.min(w / 2, n("rx", n("ry"))),
      ry = Math.min(h / 2, n("ry", n("rx")));
    d =
      rx && ry
        ? `M${x + rx} ${y} H${x + w - rx} A${rx} ${ry} 0 0 1 ${x + w} ${y + ry} V${y + h - ry} A${rx} ${ry} 0 0 1 ${x + w - rx} ${y + h} H${x + rx} A${rx} ${ry} 0 0 1 ${x} ${y + h - ry} V${y + ry} A${rx} ${ry} 0 0 1 ${x + rx} ${y} Z`
        : `M${x} ${y} H${x + w} V${y + h} H${x} Z`;
  } else throw Error("Unsupported icon primitive");
  return parseSvgPath(d);
}

export function iconLayers(
  icon: CatalogIcon,
  s: IconSettings,
  x: number,
  y: number,
): Shape[] {
  validateIconSettings(s);
  const scale = s.size / 24,
    group = { id: uid(), name: "Icon · " + icon.id };
  return icon.nodes.flatMap((node, index) =>
    iconContours(node)
      .filter((c) => c.points.length >= 2)
      .map((c, i) => {
        const points = c.points.map((p) => ({
          x: p.x * scale,
          y: p.y * scale,
          ...(p.inX !== undefined
            ? { inX: p.inX * scale, inY: (p.inY ?? 0) * scale }
            : {}),
          ...(p.outX !== undefined
            ? { outX: p.outX * scale, outY: (p.outY ?? 0) * scale }
            : {}),
        }));
        // Include control handles when estimating bounds so tiny and open paths
        // remain selectable; all coordinates and handles stay in local units.
        const coords = points.flatMap((p) => [
          p,
          { x: p.x + (p.inX ?? 0), y: p.y + (p.inY ?? 0) },
          { x: p.x + (p.outX ?? 0), y: p.y + (p.outY ?? 0) },
        ]);
        const minX = Math.min(...coords.map((p) => p.x)),
          minY = Math.min(...coords.map((p) => p.y));
        const w = Math.max(1, Math.max(...coords.map((p) => p.x)) - minX),
          h = Math.max(1, Math.max(...coords.map((p) => p.y)) - minY);
        return {
          ...shape("path", x + minX, y + minY, w, h),
          name: icon.id + " · " + (index + 1) + "." + (i + 1),
          points: points.map(
            (p): Point => ({ ...p, x: p.x - minX, y: p.y - minY }),
          ),
          closed: c.closed,
          fill: solid(node[1].fill === "currentColor" ? s.color : "none"),
          stroke: s.color,
          strokeWidth: s.weight * scale,
          appearance: { cap: s.cap, join: s.join },
          groupPath: [group],
        };
      }),
  );
}

export function iconGrid(
  icons: CatalogIcon[],
  s: IconSettings,
  width: number,
  height: number,
) {
  validateIconSettings(s);
  if (!icons.length || icons.length > 100) throw Error("Select 1–100 icons.");
  const pitch = s.size + s.gap;
  const maxCols = Math.floor((width + s.gap) / pitch);
  let cols = Math.min(
    icons.length,
    maxCols,
    Math.max(1, Math.ceil(Math.sqrt((icons.length * width) / height))),
  );
  const maxRows = Math.floor((height + s.gap) / pitch);
  if (maxRows > 0) cols = Math.max(cols, Math.ceil(icons.length / maxRows));
  const rows = Math.ceil(icons.length / Math.max(1, cols));
  if (cols < 1 || cols > maxCols || rows > maxRows)
    throw Error(
      "Icons do not fit on this artboard. Reduce size, spacing or selection.",
    );
  const x = (width - (cols * pitch - s.gap)) / 2,
    y = (height - (rows * pitch - s.gap)) / 2;
  return icons.flatMap((icon, i) =>
    iconLayers(
      icon,
      s,
      x + (i % cols) * pitch,
      y + Math.floor(i / cols) * pitch,
    ),
  );
}
