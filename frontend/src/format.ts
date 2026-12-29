import {
  activeBoard,
  Document,
  Shape,
  Paint,
  shape,
  newDocument,
  polygonPoints,
  pathData,
  solid,
  validColor,
  pathFromPoints,
  Point,
  parseDocument,
} from "./model";
const esc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
export const gradientId = (i: string) =>
  "paint-" + i.replace(/[^a-zA-Z0-9_-]/g, "_");
export function gradientMarkup(s: Shape) {
  if (s.fill.kind === "solid") return "";
  const f = s.fill,
    tag = f.kind === "linear" ? "linearGradient" : "radialGradient";
  return (
    "<" +
    tag +
    ' id="' +
    gradientId(s.id) +
    '" ' +
    (tag === "linearGradient"
      ? 'gradientTransform="rotate(' + f.angle + ' .5 .5)"'
      : "") +
    ">" +
    [...f.stops]
      .sort((a, b) => a.offset - b.offset)
      .map(
        (t) =>
          '<stop offset="' + t.offset + '" stop-color="' + esc(t.color) + '"/>',
      )
      .join("") +
    "</" +
    tag +
    ">"
  );
}
export const fillValue = (s: Shape) =>
  s.fill.kind === "solid" ? s.fill.color : "url(#" + gradientId(s.id) + ")";
export function svgMarkup(d: Document, selected?: string[]) {
  const b = activeBoard(d),
    objects = b.objects.filter(
      (s) => !s.hidden && (!selected || selected.includes(s.id)),
    );
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    b.width +
    '" height="' +
    b.height +
    '" viewBox="0 0 ' +
    b.width +
    " " +
    b.height +
    '"><defs>' +
    objects.map(gradientMarkup).join("") +
    "</defs>" +
    objects
      .map((s) => {
        let inner = "";
        switch (s.kind) {
          case "rect":
            inner =
              '<rect width="' +
              s.w +
              '" height="' +
              s.h +
              '" rx="' +
              s.radius +
              '"/>';
            break;
          case "ellipse":
            inner =
              '<ellipse cx="' +
              s.w / 2 +
              '" cy="' +
              s.h / 2 +
              '" rx="' +
              s.w / 2 +
              '" ry="' +
              s.h / 2 +
              '"/>';
            break;
          case "line":
            inner = '<line x2="' + s.w + '" y2="' + s.h + '"/>';
            break;
          case "polygon":
          case "star":
            inner =
              '<polygon points="' +
              polygonPoints(
                s.w,
                s.h,
                s.kind === "star" ? 5 : 6,
                s.kind === "star",
              )
                .map((p) => p.x + "," + p.y)
                .join(" ") +
              '"/>';
            break;
          case "path":
            inner =
              '<path d="' +
              esc(pathData(s)) +
              '"' +
              (s.regions?.length || s.evenOdd ? ' fill-rule="evenodd"' : "") +
              "/>";
            break;
          case "image":
            inner =
              '<image width="' +
              s.w +
              '" height="' +
              s.h +
              '" href="' +
              esc(s.imageData ?? "") +
              '" preserveAspectRatio="none"/>';
            break;
          case "text":
            inner =
              '<text y="' +
              s.fontSize +
              '" font-size="' +
              s.fontSize +
              '" font-family="sans-serif">' +
              esc(s.text) +
              "</text>";
        }
        return (
          '<g data-name="' +
          esc(s.name) +
          '" data-width="' +
          s.w +
          '" data-height="' +
          s.h +
          '" transform="translate(' +
          s.x +
          " " +
          s.y +
          ") rotate(" +
          s.rotation +
          " " +
          s.w / 2 +
          " " +
          s.h / 2 +
          ')" fill="' +
          esc(fillValue(s)) +
          '" stroke="' +
          esc(s.stroke) +
          '" stroke-width="' +
          s.strokeWidth +
          '" opacity="' +
          s.opacity +
          '">' +
          inner +
          "</g>"
        );
      })
      .join("") +
    "</svg>"
  );
}
export function download(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
export async function rasterizePng(d: Document): Promise<Blob> {
  const b = activeBoard(d);
  if (b.width * b.height > 64_000_000) throw Error("PNG pixel limit exceeded");
  const url = URL.createObjectURL(
    new Blob([svgMarkup(d)], { type: "image/svg+xml" }),
  );
  try {
    const i = new Image();
    i.src = url;
    await i.decode();
    const canvas = document.createElement("canvas");
    canvas.width = b.width;
    canvas.height = b.height;
    canvas.getContext("2d")!.drawImage(i, 0, 0);
    const blob = await new Promise<Blob>((res, rej) =>
      canvas.toBlob((b) => (b ? res(b) : rej(Error("PNG encoding failed")))),
    );
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}
export async function exportPng(d: Document) {
  download(d.name + ".png", await rasterizePng(d));
}
export function importSvg(raw: string): {
  document: Document;
  warnings: string[];
} {
  if (raw.length > 5_000_000 || /<!DOCTYPE|<!ENTITY/i.test(raw))
    throw Error("SVG exceeds limit or contains a forbidden declaration");
  const xml = new DOMParser().parseFromString(raw, "image/svg+xml"),
    root = xml.documentElement;
  if (root.localName !== "svg" || xml.querySelector("parsererror"))
    throw Error("Invalid SVG");
  const warnings: string[] = [],
    d = newDocument(),
    b = activeBoard(d);
  const n = (el: Element, k: string, def = 0) => {
    const v = el.getAttribute(k);
    if (v === null) return def;
    if (!/^[+-]?(?:\d*\.)?\d+(?:e[+-]?\d+)?(?:px)?$/i.test(v))
      throw Error("Unsupported length: " + v);
    const result = Number.parseFloat(v);
    if (!Number.isFinite(result)) throw Error("Invalid length");
    return result;
  };
  const vb = (root.getAttribute("viewBox") ?? "")
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  if (vb.length === 4) {
    if (vb[0] || vb[1]) throw Error("Non-zero viewBox origin is not supported");
    b.width = vb[2];
    b.height = vb[3];
  } else {
    b.width = n(root, "width", 960);
    b.height = n(root, "height", 640);
  }
  const color = (v: string | null, def: string) => {
    if (v === null) return def;
    if (v === "black") return "#000000";
    if (v === "white") return "#ffffff";
    if (validColor(v)) return v;
    throw Error("Unsupported paint: " + v);
  };
  const gradients = new Map<string, Paint>();
  const allowed = (el: Element, attrs: string[]) => {
    if (el.namespaceURI !== "http://www.w3.org/2000/svg")
      throw Error("Foreign SVG elements are not supported");
    for (const a of Array.from(el.attributes)) {
      if (a.name === "xmlns") continue;
      if (!attrs.includes(a.name))
        throw Error("Unsupported or unsafe SVG attribute: " + a.name);
    }
  };
  for (const defs of Array.from(root.children).filter(
    (el) => el.localName === "defs",
  )) {
    allowed(defs, []);
    for (const g of Array.from(defs.children)) {
      if (g.localName !== "linearGradient" && g.localName !== "radialGradient")
        throw Error("Unsupported SVG definition: " + g.localName);
      allowed(g, ["id", "gradientTransform"]);
      const id = g.getAttribute("id");
      if (!id || gradients.has(id)) throw Error("Invalid gradient id");
      let angle = 0;
      const transform = g.getAttribute("gradientTransform");
      if (transform) {
        const m = /^rotate\(([-+\d.eE]+) \.5 \.5\)$/.exec(transform);
        if (!m || g.localName !== "linearGradient")
          throw Error("Unsupported gradient transform");
        angle = Number(m[1]);
      }
      const stops = Array.from(g.children).map((t) => {
        if (t.localName !== "stop") throw Error("Invalid gradient stop");
        allowed(t, ["offset", "stop-color"]);
        const at = t.getAttribute("offset") ?? "0";
        const offset = at.endsWith("%")
          ? Number(at.slice(0, -1)) / 100
          : Number(at);
        return {
          offset,
          color: color(t.getAttribute("stop-color"), "#000000"),
        };
      });
      gradients.set(id, {
        kind: g.localName === "linearGradient" ? "linear" : "radial",
        stops,
        angle,
      });
    }
  }
  const paint = (v: string | null, def: Paint): Paint => {
    if (v === null) return def;
    const m = /^url\(#([A-Za-z0-9_-]+)\)$/.exec(v);
    if (m) {
      const g = gradients.get(m[1]);
      if (!g) throw Error("Unknown gradient reference");
      return g;
    }
    return solid(color(v, "#000000"));
  };
  type Style = {
    fill: Paint;
    stroke: string;
    width: number;
    opacity: number;
    tx: number;
    ty: number;
    rotation: number;
    centerX: number;
    centerY: number;
    name: string;
    w?: number;
    h?: number;
  };
  const common = [
    "id",
    "fill",
    "stroke",
    "stroke-width",
    "opacity",
    "data-name",
    "data-width",
    "data-height",
    "transform",
  ];
  function walk(el: Element, inherit: Style) {
    const tag = el.localName;
    if (tag === "defs") return;
    if (tag === "title" || tag === "desc" || tag === "metadata") {
      warnings.push("Metadata omitted: " + tag);
      return;
    }
    const attrs: Record<string, string[]> = {
      svg: ["width", "height", "viewBox", "version"],
      g: [],
      rect: ["x", "y", "width", "height", "rx"],
      ellipse: ["cx", "cy", "rx", "ry"],
      circle: ["cx", "cy", "r"],
      line: ["x1", "y1", "x2", "y2"],
      polygon: ["points"],
      polyline: ["points"],
      path: ["d", "fill-rule"],
      text: ["x", "y", "font-size", "font-family"],
      image: ["x", "y", "width", "height", "href", "preserveAspectRatio"],
    };
    if (!(tag in attrs)) throw Error("Unsupported SVG element: " + tag);
    allowed(el, [...common, ...attrs[tag]]);
    const state: Style = {
      ...inherit,
      fill: paint(el.getAttribute("fill"), inherit.fill),
      stroke: color(el.getAttribute("stroke"), inherit.stroke),
      width: n(el, "stroke-width", inherit.width),
      opacity: n(el, "opacity", 1) * inherit.opacity,
      name:
        el.getAttribute("data-name") || el.getAttribute("id") || inherit.name,
    };
    if (el.hasAttribute("data-width")) state.w = n(el, "data-width");
    if (el.hasAttribute("data-height")) state.h = n(el, "data-height");
    const transform = el.getAttribute("transform");
    if (transform) {
      const m =
        /^translate\(\s*([-+\d.eE]+)[ ,]+([-+\d.eE]+)\s*\)(?:\s+rotate\(\s*([-+\d.eE]+)[ ,]+([-+\d.eE]+)[ ,]+([-+\d.eE]+)\s*\))?$/.exec(
          transform,
        );
      if (!m || inherit.rotation)
        throw Error(
          "Unsupported transform (only translate and centered rotation supported)",
        );
      state.tx += Number(m[1]);
      state.ty += Number(m[2]);
      if (m[3]) {
        state.rotation = Number(m[3]);
        state.centerX = Number(m[4]);
        state.centerY = Number(m[5]);
      }
    }
    if (tag === "g" || tag === "svg") {
      const children = Array.from(el.children).filter(
        (c) => !["defs", "title", "desc", "metadata"].includes(c.localName),
      );
      if (children.length > 1 && (state.rotation || n(el, "opacity", 1) !== 1))
        throw Error("Group rotation/opacity requires a single editable object");
      for (const child of Array.from(el.children)) walk(child, state);
      return;
    }
    let s: Shape;
    switch (tag) {
      case "rect":
        s = shape(
          "rect",
          n(el, "x"),
          n(el, "y"),
          n(el, "width"),
          n(el, "height"),
        );
        s.radius = n(el, "rx");
        break;
      case "ellipse":
      case "circle": {
        const rx = n(el, tag === "circle" ? "r" : "rx"),
          ry = n(el, tag === "circle" ? "r" : "ry");
        s = shape(
          "ellipse",
          n(el, "cx") - rx,
          n(el, "cy") - ry,
          2 * rx,
          2 * ry,
        );
        break;
      }
      case "line":
        s = pathFromPoints([
          { x: n(el, "x1"), y: n(el, "y1") },
          { x: n(el, "x2"), y: n(el, "y2") },
        ]);
        break;
      case "polygon":
      case "polyline": {
        const nums = (el.getAttribute("points") ?? "")
          .trim()
          .split(/[\s,]+/)
          .map(Number);
        if (
          nums.length < 4 ||
          nums.length % 2 ||
          nums.some((v) => !Number.isFinite(v))
        )
          throw Error("Invalid polygon");
        const pts: Point[] = [];
        for (let i = 0; i < nums.length; i += 2)
          pts.push({ x: nums[i], y: nums[i + 1] });
        s = pathFromPoints(pts, tag === "polygon");
        break;
      }
      case "path":
        s = shape("path", 0, 0, state.w ?? b.width, state.h ?? b.height);
        s.d = el.getAttribute("d") ?? "";
        const rule = el.getAttribute("fill-rule");
        if (rule && rule !== "evenodd" && rule !== "nonzero")
          throw Error("Unsupported fill rule");
        s.evenOdd = rule === "evenodd";
        if (state.w === undefined)
          warnings.push(
            "Path geometry editable as SVG path data; bounds use artboard",
          );
        break;
      case "image": {
        const href = el.getAttribute("href") ?? "";
        if (
          !/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/.test(
            href,
          ) ||
          href.length > 5400000
        )
          throw Error("Only embedded raster images are supported");
        s = shape(
          "image",
          n(el, "x"),
          n(el, "y"),
          n(el, "width"),
          n(el, "height"),
        );
        s.imageData = href;
        break;
      }
      case "text":
        if (
          el.children.length ||
          (el.getAttribute("font-family") &&
            el.getAttribute("font-family") !== "sans-serif")
        )
          throw Error("Complex text or font family is not supported");
        {
          const fs = n(el, "font-size", 16);
          s = shape(
            "text",
            n(el, "x"),
            n(el, "y") - fs,
            state.w ?? Math.max(1, (el.textContent ?? "").length * fs * 0.6),
            state.h ?? fs * 1.4,
          );
          s.fontSize = fs;
          s.text = el.textContent ?? "";
          break;
        }
      default:
        throw Error("Unsupported SVG element: " + tag);
    }
    if (state.rotation) {
      // Model rotates around object center; adjust translation if SVG uses a different pivot.
      const a = (state.rotation * Math.PI) / 180,
        cx = s.x + s.w / 2,
        cy = s.y + s.h / 2,
        dx = cx - state.centerX,
        dy = cy - state.centerY;
      s.x += Math.cos(a) * dx - Math.sin(a) * dy - dx;
      s.y += Math.sin(a) * dx + Math.cos(a) * dy - dy;
    }
    s.x += state.tx;
    s.y += state.ty;
    s.rotation = state.rotation;
    s.name = state.name || s.name;
    s.fill = state.fill;
    s.stroke = state.stroke;
    s.strokeWidth = state.width;
    s.opacity = state.opacity;
    b.objects.push(s);
  }
  walk(root, {
    fill: solid("#000000"),
    stroke: "none",
    width: 1,
    opacity: 1,
    tx: 0,
    ty: 0,
    rotation: 0,
    centerX: 0,
    centerY: 0,
    name: "",
  });
  return { document: parseDocument(JSON.stringify(d)), warnings };
}
