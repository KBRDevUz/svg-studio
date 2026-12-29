import { colorEffects, type ColorEffect } from "./effects";
import { fontCss, isStudioFontCss } from "./fontLibrary";
import { scaledTextPath, normalizeTextPath, textPathId } from "./textPath";
import { alphaMaskMarkup, wrapAlphaMarkup } from "./alphaMask";
import type { AlphaMask } from "./model";
import { richLines, spanMarkup, styledSpans } from "./richText";
import { clipMarkup, clipId, evenOddRegions } from "./clipping";
import { parseSvgPath } from "./svgPath";
import { flattenPath } from "./curveMath";
import {
  gradientAttributes,
  shapeTransform,
  textLayout,
  effectsMarkup,
  appearanceMarkup,
} from "./renderStyle";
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
  defaultTypography,
  blendModes,
  Appearance,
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
    Object.entries(gradientAttributes(f))
      .map(([k, v]) => k + '="' + v + '"')
      .join(" ") +
    ">" +
    [...f.stops]
      .sort((a, b) => a.offset - b.offset)
      .map(
        (t) =>
          '<stop offset="' +
          t.offset +
          '" stop-color="' +
          esc(t.color) +
          '" stop-opacity="' +
          (t.opacity ?? 1) +
          '"/>',
      )
      .join("") +
    "</" +
    tag +
    ">"
  );
}
export const fillValue = (s: Shape) =>
  s.fill.kind === "solid" ? s.fill.color : "url(#" + gradientId(s.id) + ")";
export function svgMarkup(
  d: Document,
  selected?: string[],
  localRaster = false,
) {
  const b = activeBoard(d),
    objects = b.objects.filter(
      (s) => !s.hidden && (!selected || selected.includes(s.id)),
    );
  const families = new Set<string>();
  for (const shape of objects)
    if (shape.kind === "text") {
      if (shape.typography?.family) families.add(shape.typography.family);
      for (const run of shape.textRuns ?? [])
        if (run.family) families.add(run.family);
    }
  const css = fontCss(families, localRaster);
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
    (css ? "<style>" + css + "</style>" : "") +
    objects
      .map(
        (s) =>
          gradientMarkup(s) +
          effectsMarkup(s) +
          clipMarkup(s) +
          alphaMaskMarkup(s) +
          (s.textPath
            ? `<path id="${textPathId(s.id)}" d="${esc(scaledTextPath(s))}"/>`
            : ""),
      )
      .join("") +
    "</defs>" +
    (b.background
      ? '<rect data-board-background="true" width="' +
        b.width +
        '" height="' +
        b.height +
        '" fill="' +
        esc(b.background) +
        '" opacity="' +
        (b.backgroundOpacity ?? 1) +
        '"/>'
      : "") +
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
          case "text": {
            const t = textLayout(s);
            inner =
              '<text x="' +
              t.x +
              '" y="' +
              s.fontSize +
              '" font-size="' +
              s.fontSize +
              '" font-family="' +
              esc(t.family) +
              '" font-weight="' +
              t.weight +
              '" font-style="' +
              (t.italic ? "italic" : "normal") +
              '" text-anchor="' +
              t.anchor +
              '" letter-spacing="' +
              t.letterSpacing +
              '" text-decoration="' +
              t.decoration +
              '">' +
              (s.textPath
                ? `<textPath href="#${textPathId(s.id)}" startOffset="${s.textPath.offset * 100}%">${
                    s.textRuns?.length
                      ? styledSpans(s)
                          .map((r) =>
                            spanMarkup({
                              ...r,
                              text: r.text.replace(/\r?\n/g, " "),
                            }),
                          )
                          .join("")
                      : esc(s.text.replace(/\r?\n/g, " "))
                  }</textPath>`
                : s.textRuns?.length
                  ? richLines(s)
                      .map(
                        (line, i) =>
                          '<tspan x="' +
                          t.x +
                          '" y="' +
                          (s.fontSize + i * s.fontSize * t.lineHeight) +
                          '">' +
                          line.map(spanMarkup).join("") +
                          "</tspan>",
                      )
                      .join("")
                  : t.lines
                      .map(
                        (line, i) =>
                          '<tspan x="' +
                          t.x +
                          '" y="' +
                          (s.fontSize + i * s.fontSize * t.lineHeight) +
                          '">' +
                          esc(line) +
                          "</tspan>",
                      )
                      .join("")) +
              "</text>";
            break;
          }
        }
        return (
          '<g data-name="' +
          esc(s.name) +
          '" data-width="' +
          s.w +
          '" data-height="' +
          s.h +
          '" transform="' +
          esc(shapeTransform(s)) +
          '" fill="' +
          esc(fillValue(s)) +
          '" stroke="' +
          esc(s.stroke) +
          '" stroke-width="' +
          s.strokeWidth +
          '" opacity="' +
          s.opacity +
          '"' +
          appearanceMarkup(
            s.alphaMasks?.length
              ? {
                  ...s,
                  appearance: {
                    ...s.appearance,
                    blur: undefined,
                    shadow: undefined,
                    colorEffect: undefined,
                  },
                }
              : s,
          ) +
          (s.clipRegions !== undefined
            ? ' clip-path="url(#' + clipId(s.id) + ')"'
            : "") +
          " >" +
          wrapAlphaMarkup(
            s,
            s.alphaMasks?.length &&
              (s.appearance?.blur ||
                s.appearance?.shadow ||
                s.appearance?.colorEffect)
              ? `<g filter="url(#effect-${s.id.replace(/[^a-zA-Z0-9_-]/g, "_")})">${inner}</g>`
              : inner,
          ) +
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
export async function rasterizeCanvas(
  d: Document,
  reuse?: HTMLCanvasElement,
  options?: { width: number; height: number; matte?: string },
): Promise<HTMLCanvasElement> {
  const b = activeBoard(d);
  if (b.width * b.height > 64_000_000)
    throw Error("Raster pixel limit exceeded");
  const url = URL.createObjectURL(
    new Blob([svgMarkup(d, undefined, true)], { type: "image/svg+xml" }),
  );
  try {
    const i = new Image();
    i.src = url;
    await i.decode();
    const canvas = reuse ?? document.createElement("canvas");
    const width = options?.width ?? Math.max(1, Math.round(b.width)),
      height = options?.height ?? Math.max(1, Math.round(b.height));
    if (
      !Number.isInteger(width) ||
      !Number.isInteger(height) ||
      width < 1 ||
      height < 1 ||
      width * height > 64_000_000
    )
      throw Error("Invalid raster output dimensions");
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: !!reuse });
    if (!ctx) throw Error("Canvas rasterizer unavailable");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (options?.matte) {
      ctx.fillStyle = options.matte;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(i, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}
export async function rasterizePng(d: Document): Promise<Blob> {
  const canvas = await rasterizeCanvas(d);
  return new Promise<Blob>((res, rej) =>
    canvas.toBlob((b) => (b ? res(b) : rej(Error("PNG encoding failed")))),
  );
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
  const filters = new Map<string, Appearance>();
  const clips = new Map<string, Point[][]>();
  const rawMasks: Element[] = [];
  const textPaths = new Map<string, string>();
  const masks = new Map<string, { mask: AlphaMask; matrix: number[] }>();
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
      if (g.localName === "style") {
        allowed(g, []);
        if (g.children.length || !isStudioFontCss(g.textContent ?? ""))
          throw Error("Unsupported or unsafe SVG style");
        warnings.push(
          "Embedded Studio font data was not installed. Import the original font if it is missing.",
        );
        continue;
      }
      if (g.localName === "path") {
        allowed(g, ["id", "d"]);
        const id = g.getAttribute("id"),
          path = g.getAttribute("d");
        if (!id || !path || g.children.length || textPaths.has(id))
          throw Error("Invalid local text path");
        parseSvgPath(path);
        textPaths.set(id, path);
        continue;
      }
      if (g.localName === "mask") {
        rawMasks.push(g);
        continue;
      }
      if (g.localName === "clipPath") {
        allowed(g, ["id", "clipPathUnits"]);
        const id = g.getAttribute("id");
        if (
          !id ||
          clips.has(id) ||
          (g.hasAttribute("clipPathUnits") &&
            g.getAttribute("clipPathUnits") !== "userSpaceOnUse") ||
          g.children.length !== 1
        )
          throw Error("Unsupported clip path");
        const p = g.children[0];
        if (p.localName !== "path")
          throw Error("Only local path clip shapes supported");
        allowed(p, ["d", "fill-rule", "clip-rule"]);
        if (p.children.length) throw Error("Invalid clip path");
        const paths = parseSvgPath(p.getAttribute("d") || "");
        if (paths.some((p) => !p.closed || p.points.length < 3))
          throw Error("Open clip outline");
        if (paths.length > 1 && p.getAttribute("clip-rule") !== "evenodd")
          throw Error("Compound clip requires even-odd rule");
        clips.set(
          id,
          paths.map((p) => flattenPath(p.points, true)),
        );
        continue;
      }
      if (g.localName === "filter") {
        allowed(g, [
          "id",
          "filterUnits",
          "x",
          "y",
          "width",
          "height",
          "color-interpolation-filters",
        ]);
        const id = g.getAttribute("id");
        if (!id || filters.has(id)) throw Error("Invalid filter ID");
        const opts: Appearance = {};
        for (const effect of Array.from(g.children)) {
          if (effect.localName === "feColorMatrix") {
            allowed(effect, ["type", "values"]);
            const value = (effect.getAttribute("values") ?? "")
              .trim()
              .replace(/\s+/g, " ");
            const key = (Object.keys(colorEffects) as ColorEffect[]).find(
              (k) => colorEffects[k] === value,
            );
            if (!key || effect.getAttribute("type") !== "matrix")
              throw Error("Unsupported color matrix");
            opts.colorEffect = key;
          } else if (effect.localName === "feGaussianBlur") {
            allowed(effect, ["stdDeviation"]);
            opts.blur = n(effect, "stdDeviation") * 2;
          } else if (effect.localName === "feDropShadow") {
            allowed(effect, [
              "dx",
              "dy",
              "stdDeviation",
              "flood-color",
              "flood-opacity",
            ]);
            opts.shadow = {
              x: n(effect, "dx"),
              y: n(effect, "dy"),
              blur: n(effect, "stdDeviation") * 2,
              color: color(effect.getAttribute("flood-color"), "#000000"),
              opacity: n(effect, "flood-opacity", 1),
            };
          } else throw Error("Unsupported SVG filter: " + effect.localName);
        }
        filters.set(id, opts);
        continue;
      }
      if (g.localName !== "linearGradient" && g.localName !== "radialGradient")
        throw Error("Unsupported SVG definition: " + g.localName);
      allowed(g, [
        "id",
        "gradientTransform",
        "gradientUnits",
        "x1",
        "y1",
        "x2",
        "y2",
        "cx",
        "cy",
        "r",
      ]);
      const id = g.getAttribute("id");
      if (!id || gradients.has(id)) throw Error("Invalid gradient id");
      let angle = 0;
      const transform = g.getAttribute("gradientTransform");
      const alphaScale =
        transform && /^scale\(([-+\d.eE]+) ([-+\d.eE]+)\)$/.exec(transform);
      if (transform && !alphaScale) {
        const m = /^rotate\(([-+\d.eE]+) \.5 \.5\)$/.exec(transform);
        if (!m || g.localName !== "linearGradient")
          throw Error("Unsupported gradient transform");
        angle = Number(m[1]);
      }
      if (
        g.hasAttribute("gradientUnits") &&
        (!alphaScale || g.getAttribute("gradientUnits") !== "userSpaceOnUse")
      )
        throw Error("Unsupported gradient units");
      if (
        alphaScale &&
        (!g.hasAttribute("gradientUnits") ||
          !alphaScale.slice(1).every((v) => Number(v) > 0 && Number(v) <= 1e7))
      )
        throw Error("Invalid alpha gradient transform");
      const stops = Array.from(g.children).map((t) => {
        if (t.localName !== "stop") throw Error("Invalid gradient stop");
        allowed(t, ["offset", "stop-color", "stop-opacity"]);
        const at = t.getAttribute("offset") ?? "0";
        const offset = at.endsWith("%")
          ? Number(at.slice(0, -1)) / 100
          : Number(at);
        return {
          offset,
          color: color(t.getAttribute("stop-color"), "#000000"),
          opacity: n(t, "stop-opacity", 1),
        };
      });
      const coord = (k: string, def: number) => {
        const v = g.getAttribute(k);
        return v?.endsWith("%") ? Number(v.slice(0, -1)) / 100 : n(g, k, def);
      };
      const geometry =
        transform && !alphaScale
          ? undefined
          : g.localName === "linearGradient"
            ? {
                from: [coord("x1", 0), coord("y1", 0)] as [number, number],
                to: [coord("x2", 1), coord("y2", 0)] as [number, number],
              }
            : {
                from: [coord("cx", 0.5), coord("cy", 0.5)] as [number, number],
                to: [coord("cx", 0.5) + coord("r", 0.5), coord("cy", 0.5)] as [
                  number,
                  number,
                ],
              };
      gradients.set(id, {
        kind: g.localName === "linearGradient" ? "linear" : "radial",
        stops,
        angle,
        geometry,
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
  for (const el of rawMasks) {
    allowed(el, [
      "id",
      "maskUnits",
      "maskContentUnits",
      "mask-type",
      "x",
      "y",
      "width",
      "height",
      "data-source-width",
      "data-source-height",
    ]);
    const id = el.getAttribute("id"),
      g = el.children[0];
    if (
      !id ||
      masks.has(id) ||
      el.getAttribute("mask-type") !== "alpha" ||
      el.getAttribute("maskUnits") !== "userSpaceOnUse" ||
      el.getAttribute("maskContentUnits") !== "userSpaceOnUse" ||
      el.children.length !== 1 ||
      g.localName !== "g" ||
      g.children.length !== 1
    )
      throw Error("Unsupported alpha mask");
    allowed(g, ["transform", "opacity"]);
    const mat = /^matrix\(([-+\d.eE ,]+)\)$/.exec(
      g.getAttribute("transform") ?? "",
    );
    const matrix = mat?.[1].trim().split(/[ ,]+/).map(Number);
    if (!matrix || matrix.length !== 6 || !matrix.every(Number.isFinite))
      throw Error("Invalid mask matrix");
    const width = n(el, "data-source-width"),
      height = n(el, "data-source-height"),
      opacity = n(g, "opacity", 1);
    const node = g.children[0];
    const common = {
      width,
      height,
      opacity,
      matrix: [1, 0, 0, 1, 0, 0] as AlphaMask["matrix"],
    };
    let mask: AlphaMask;
    if (node.localName === "path") {
      allowed(node, ["d", "fill", "fill-rule"]);
      const path = node.getAttribute("d") ?? "";
      parseSvgPath(path);
      mask = {
        ...common,
        kind: "path",
        path,
        fill: paint(node.getAttribute("fill"), solid("#ffffff")),
        evenOdd: node.getAttribute("fill-rule") === "evenodd",
      };
    } else if (node.localName === "image") {
      allowed(node, ["width", "height", "href", "preserveAspectRatio"]);
      if (
        n(node, "width") !== width ||
        n(node, "height") !== height ||
        node.getAttribute("preserveAspectRatio") !== "none"
      )
        throw Error("Invalid mask image geometry");
      mask = {
        ...common,
        kind: "image",
        imageData: node.getAttribute("href") ?? "",
      };
    } else throw Error("Unsupported mask geometry");
    if (node.children.length) throw Error("Invalid mask geometry");
    masks.set(id, { mask, matrix });
  }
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
    appearance?: Appearance;
    w?: number;
    h?: number;
    clip?: Point[][];
    alpha?: { mask: AlphaMask; matrix: number[] }[];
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
    "fill-opacity",
    "stroke-opacity",
    "stroke-linecap",
    "stroke-linejoin",
    "stroke-dasharray",
    "style",
    "filter",
    "clip-path",
    "mask",
  ];
  function walk(el: Element, inherit: Style) {
    const tag = el.localName;
    if (tag === "defs") return;
    if (tag === "rect" && el.getAttribute("data-board-background") === "true") {
      if (
        el.parentElement !== root ||
        b.background !== undefined ||
        n(el, "width") !== b.width ||
        n(el, "height") !== b.height ||
        el.children.length
      )
        throw Error("Invalid board background");
      allowed(el, [
        "data-board-background",
        "width",
        "height",
        "fill",
        "opacity",
      ]);
      b.background = color(el.getAttribute("fill"), "#ffffff");
      b.backgroundOpacity = n(el, "opacity", 1);
      return;
    }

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
      text: [
        "x",
        "y",
        "font-size",
        "font-family",
        "font-weight",
        "font-style",
        "text-anchor",
        "letter-spacing",
        "text-decoration",
      ],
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
    const appearance: Appearance = { ...inherit.appearance };
    if (el.hasAttribute("fill-opacity"))
      appearance.fillOpacity = n(el, "fill-opacity");
    if (el.hasAttribute("stroke-opacity"))
      appearance.strokeOpacity = n(el, "stroke-opacity");
    if (el.hasAttribute("stroke-linecap"))
      appearance.cap = el.getAttribute("stroke-linecap") as Appearance["cap"];
    if (el.hasAttribute("stroke-linejoin"))
      appearance.join = el.getAttribute(
        "stroke-linejoin",
      ) as Appearance["join"];
    if (el.hasAttribute("stroke-dasharray"))
      appearance.dash = el
        .getAttribute("stroke-dasharray")!
        .split(/[ ,]+/)
        .map(Number);
    if (el.hasAttribute("style")) {
      const m = /^mix-blend-mode:([a-z-]+)$/.exec(el.getAttribute("style")!);
      if (!m || !blendModes.includes(m[1] as any))
        throw Error("Unsupported SVG style");
      appearance.blend = m[1] as Appearance["blend"];
    }
    if (el.hasAttribute("clip-path")) {
      const m = /^url\(#([A-Za-z0-9_-]+)\)$/.exec(
        el.getAttribute("clip-path")!,
      );
      if (!m || !clips.has(m[1]) || inherit.clip)
        throw Error("Unsupported clip reference");
      state.clip = clips.get(m[1]);
    }
    if (el.hasAttribute("mask")) {
      const id = /^url\(#([a-zA-Z0-9_-]+)\)$/.exec(
          el.getAttribute("mask") ?? "",
        )?.[1],
        m = id && masks.get(id);
      if (!m || (inherit.alpha?.length ?? 0) >= 4)
        throw Error("Unsupported alpha mask reference");
      state.alpha = [...(inherit.alpha ?? []), m];
    }
    if (el.hasAttribute("filter")) {
      const m = /^url\(#([A-Za-z0-9_-]+)\)$/.exec(el.getAttribute("filter")!);
      if (!m || !filters.has(m[1])) throw Error("Unsupported filter reference");
      Object.assign(appearance, filters.get(m[1]));
    }
    if (Object.keys(appearance).length) state.appearance = appearance;
    if (el.hasAttribute("data-width")) state.w = n(el, "data-width");
    if (el.hasAttribute("data-height")) state.h = n(el, "data-height");
    let transform = el.getAttribute("transform");
    if (transform) {
      const flip =
        / translate\(([-+\d.eE]+) ([-+\d.eE]+)\) scale\((-?1) (-?1)\) translate\(([-+\d.eE]+) ([-+\d.eE]+)\)$/.exec(
          transform,
        );
      if (
        flip &&
        Number(flip[1]) === -Number(flip[5]) &&
        Number(flip[2]) === -Number(flip[6]) &&
        Number(flip[1]) === state.w! / 2 &&
        Number(flip[2]) === state.h! / 2
      ) {
        state.appearance = {
          ...state.appearance,
          flipX: flip[3] === "-1",
          flipY: flip[4] === "-1",
        };
        transform = transform.slice(0, flip.index);
      }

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
      if (
        children.length > 1 &&
        (state.clip ||
          state.alpha ||
          state.rotation ||
          n(el, "opacity", 1) !== 1)
      )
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
      case "text": {
        const fs = n(el, "font-size", 16),
          family = el.getAttribute("font-family") ?? "sans-serif",
          anchor = el.getAttribute("text-anchor") ?? "start",
          align =
            anchor === "middle"
              ? "center"
              : anchor === "end"
                ? "right"
                : "left";
        if (!["start", "middle", "end"].includes(anchor))
          throw Error("Unsupported text anchor");
        const pathEl =
          el.children.length === 1 && el.children[0].localName === "textPath"
            ? el.children[0]
            : null;
        let pathText: string | undefined,
          pathOffset = 0;
        if (pathEl) {
          allowed(pathEl, ["href", "startOffset"]);
          const id = /^#([A-Za-z0-9_-]+)$/.exec(
              pathEl.getAttribute("href") ?? "",
            )?.[1],
            off = pathEl.getAttribute("startOffset") ?? "0%";
          if (
            !id ||
            !textPaths.has(id) ||
            !/^[-+\d.eE]+%$/.test(off) ||
            !state.w ||
            !state.h
          )
            throw Error("Unsupported text path reference");
          pathText = textPaths.get(id);
          pathOffset = Number(off.slice(0, -1)) / 100;
        }
        const lines = pathEl ? [pathEl] : Array.from(el.children);
        for (const t of lines) {
          if (t !== pathEl) {
            if (t.localName !== "tspan")
              throw Error("Complex SVG text not supported");
            allowed(t, ["x", "y"]);
          }
          for (const r of Array.from(t.children)) {
            if (r.localName !== "tspan" || r.children.length)
              throw Error("Complex styled text not supported");
            allowed(r, [
              "font-family",
              "font-size",
              "font-weight",
              "font-style",
              "fill",
              "fill-opacity",
              "letter-spacing",
              "text-decoration",
            ]);
          }
        }
        const width =
            state.w ?? Math.max(1, (el.textContent ?? "").length * fs * 0.6),
          firstX = pathEl
            ? 0
            : lines.length
              ? n(lines[0], "x", n(el, "x"))
              : n(el, "x"),
          firstY = pathEl
            ? fs
            : lines.length
              ? n(lines[0], "y", n(el, "y"))
              : n(el, "y");
        const lineHeight =
          lines.length > 1 ? (n(lines[1], "y") - firstY) / fs : 1.2;
        if (
          !pathEl &&
          lines.some(
            (t, i) =>
              Math.abs(n(t, "x") - firstX) > 0.01 ||
              Math.abs(n(t, "y") - firstY - i * fs * lineHeight) > 0.01,
          )
        )
          throw Error("Unsupported text span layout");
        s = shape(
          "text",
          pathEl
            ? 0
            : firstX -
                (align === "center"
                  ? width / 2
                  : align === "right"
                    ? width
                    : 0),
          firstY - fs,
          width,
          state.h ?? fs * lineHeight * Math.max(1, lines.length),
        );
        if (pathText)
          s.textPath = {
            d: normalizeTextPath(pathText, s.w, s.h),
            offset: pathOffset,
            reverse: false,
          };
        s.fontSize = fs;
        s.text = lines.length
          ? lines.map((t) => t.textContent ?? "").join("\n")
          : (el.textContent ?? "");
        const weight = el.getAttribute("font-weight"),
          decoration = el.getAttribute("text-decoration") ?? "none";
        s.typography = {
          ...defaultTypography,
          family,
          align,
          weight:
            weight === "bold"
              ? 700
              : weight === "normal" || weight === null
                ? 400
                : Number(weight),
          italic: el.getAttribute("font-style") === "italic",
          lineHeight,
          letterSpacing: n(el, "letter-spacing"),
          underline: decoration.includes("underline"),
          strike: decoration.includes("line-through"),
        };
        if (lines.some((t) => t.children.length)) {
          const runs: import("./model").TextRun[] = [];
          let start = 0;
          for (const line of lines) {
            for (const node of Array.from(line.childNodes)) {
              const str = node.textContent ?? "";
              if (node.nodeType === 1 && str.length) {
                const r = node as Element,
                  dec = r.getAttribute("text-decoration") ?? "none";
                runs.push({
                  start,
                  end: start + str.length,
                  family: r.getAttribute("font-family") ?? family,
                  fontSize: n(r, "font-size", fs),
                  weight: n(r, "font-weight", 400),
                  italic: r.getAttribute("font-style") === "italic",
                  color: color(r.getAttribute("fill"), "#000000"),
                  opacity: n(r, "fill-opacity", 1),
                  letterSpacing: n(r, "letter-spacing"),
                  underline: dec.includes("underline"),
                  strike: dec.includes("line-through"),
                });
              }
              start += str.length;
            }
            start++;
          }
          s.textRuns = runs;
        }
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
    if (state.clip) {
      const lx = s.x,
        ly = s.y;
      const rings = state.clip.map((r) =>
        [...r, r[0]].map(
          (p) => [(p.x - lx) / s.w, (p.y - ly) / s.h] as [number, number],
        ),
      );
      s.clipRegions = evenOddRegions(rings);
    }
    if (state.alpha)
      s.alphaMasks = state.alpha.map(
        ({ mask, matrix: [a, b, c, d, e, f] }) => ({
          ...mask,
          matrix: [
            (a * mask.width) / s.w,
            (b * mask.width) / s.h,
            (c * mask.height) / s.w,
            (d * mask.height) / s.h,
            (e - s.x) / s.w,
            (f - s.y) / s.h,
          ],
        }),
      );
    s.x += state.tx;
    s.y += state.ty;
    s.rotation = state.rotation;
    s.name = state.name || s.name;
    s.fill = state.fill;
    s.stroke = state.stroke;
    s.strokeWidth = state.width;
    s.opacity = state.opacity;
    s.appearance = state.appearance;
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
