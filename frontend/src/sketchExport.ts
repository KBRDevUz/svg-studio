import { maskSourceShape } from "./alphaMask";
import { encodeConstraints } from "./sketchConstraints";
import { materializeComponent } from "./components";
import { zipSync, strToU8 } from "fflate";
import {
  Document,
  Shape,
  Point,
  Paint,
  defaultTypography,
  parseDocument,
  uid,
  shape,
  solid,
  clamp,
} from "./model";
import { toEditablePath } from "./pathEditing";
import { parseSvgPath, Subpath } from "./svgPath";
import { styledSpans } from "./richText";
import { gradientGeometry } from "./renderStyle";
import { bounds } from "./geometry";
import type { CompatibilityReport } from "./sketch";
type J = Record<string, any>;
const uuid = () => {
  const id = uid().replace(/-/g, "").toUpperCase();
  return (
    id.slice(0, 8) +
    "-" +
    id.slice(8, 12) +
    "-" +
    id.slice(12, 16) +
    "-" +
    id.slice(16, 20) +
    "-" +
    id.slice(20, 32)
  );
};
const rect = (x: number, y: number, width: number, height: number) => ({
  _class: "rect",
  constrainProportions: false,
  x,
  y,
  width,
  height,
});
const exportOptions = () => ({
  _class: "exportOptions",
  exportFormats: [],
  includedLayerIds: [],
  layerOptions: 0,
  shouldTrim: false,
});
const ruler = () => ({ _class: "rulerData", base: 0, guides: [] });
const base = (
  cls: string,
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
  visible = true,
  locked = false,
  rotation = 0,
) => ({
  _class: cls,
  do_objectID: uuid(),
  booleanOperation: -1,
  exportOptions: exportOptions(),
  frame: rect(x, y, w, h),
  isFixedToViewport: false,
  isFlippedHorizontal: false,
  isFlippedVertical: false,
  isLocked: locked,
  isTemplate: false,
  isVisible: visible,
  layerListExpandedType: 0,
  name,
  nameIsFixed: false,
  resizingConstraint: 63,
  resizingType: 0,
  rotation,
  shouldBreakMaskChain: false,
});
const container = () => ({
  hasClickThrough: false,
  horizontalRulerData: ruler(),
  verticalRulerData: ruler(),
});
const groupBase = () => ({ hasClickThrough: false });
const hex = (s: string) => {
  const c = s.replace(/^#/, "");
  return c.length === 3
    ? c
        .split("")
        .map((v) => v + v)
        .join("")
    : c.length === 6
      ? c
      : "000000";
};
function color(s: string, alpha = 1) {
  const c = hex(s);
  return {
    _class: "color",
    red: parseInt(c.slice(0, 2), 16) / 255,
    green: parseInt(c.slice(2, 4), 16) / 255,
    blue: parseInt(c.slice(4, 6), 16) / 255,
    alpha: s === "none" ? 0 : clamp(alpha, 0, 1),
  };
}
const point = (x: number, y: number) =>
  "{" + Number(x.toFixed(8)) + ", " + Number(y.toFixed(8)) + "}";
const context = (opacity = 1, blendMode = 0) => ({
  _class: "graphicsContextSettings",
  opacity,
  blendMode,
});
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
];
function gradient(f?: Exclude<Paint, { kind: "solid" }>) {
  const g = f ? gradientGeometry(f) : { from: [0, 0], to: [1, 0] };
  return {
    _class: "gradient",
    gradientType: f?.kind === "radial" ? 1 : 0,
    elipseLength: 1,
    from: point(g.from[0], g.from[1]),
    to: point(g.to[0], g.to[1]),
    stops: (f
      ? [...f.stops].sort((a, b) => a.offset - b.offset)
      : [
          { offset: 0, color: "#000000" },
          { offset: 1, color: "#ffffff" },
        ]
    ).map((t) => ({
      _class: "gradientStop",
      position: t.offset,
      color: color(t.color, "opacity" in t ? (t.opacity as number) : 1),
    })),
  };
}
function styling(s: Shape) {
  const a = s.appearance,
    v = a?.shadow,
    fill = s.fill,
    cap = ["butt", "round", "square"].indexOf(a?.cap ?? "butt"),
    join = ["miter", "round", "bevel"].indexOf(a?.join ?? "miter");
  return {
    _class: "style",
    do_objectID: uuid(),
    borderOptions: {
      _class: "borderOptions",
      isEnabled: true,
      dashPattern: a?.dash ?? [],
      lineCapStyle: cap,
      lineJoinStyle: join,
    },
    startMarkerType: 0,
    endMarkerType: 0,
    miterLimit: 10,
    windingRule: s.evenOdd || s.regions ? 1 : 0,
    innerShadows: [],
    colorControls: {
      _class: "colorControls",
      isEnabled: false,
      brightness: 0,
      contrast: 0,
      hue: 0,
      saturation: 0,
    },
    contextSettings: context(
      s.opacity,
      Math.max(0, blendList.indexOf(a?.blend ?? "normal")),
    ),
    fills:
      fill.kind === "solid" && fill.color === "none"
        ? []
        : [
            {
              _class: "fill",
              isEnabled: true,
              color: color(fill.kind === "solid" ? fill.color : "#000000"),
              fillType: fill.kind === "solid" ? 0 : 1,
              noiseIndex: 0,
              noiseIntensity: 0,
              patternFillType: 1,
              patternTileScale: 1,
              contextSettings: context(a?.fillOpacity ?? 1),
              gradient: gradient(fill.kind === "solid" ? undefined : fill),
            },
          ],
    borders:
      s.stroke === "none" || !s.strokeWidth
        ? []
        : [
            {
              _class: "border",
              isEnabled: true,
              color: color(s.stroke),
              fillType: 0,
              position: 0,
              thickness: s.strokeWidth,
              contextSettings: context(a?.strokeOpacity ?? 1),
              gradient: gradient(),
            },
          ],
    shadows: v
      ? [
          {
            _class: "shadow",
            isEnabled: true,
            blurRadius: v.blur,
            color: color(v.color, v.opacity),
            contextSettings: context(),
            offsetX: v.x,
            offsetY: v.y,
            spread: 0,
          },
        ]
      : [],
    ...(a?.blur
      ? {
          blur: {
            _class: "blur",
            isEnabled: true,
            center: point(0.5, 0.5),
            saturation: 1,
            type: 0,
            radius: a.blur,
          },
        }
      : {}),
  };
}
function curvePoints(pts: Point[], w: number, h: number, radius = 0) {
  return pts.map((p) => ({
    _class: "curvePoint",
    cornerRadius: radius,
    cornerStyle: 0,
    curveMode: p.inX !== undefined || p.outX !== undefined ? 4 : 1,
    point: point(p.x / w, p.y / h),
    curveFrom: point((p.x + (p.inX ?? 0)) / w, (p.y + (p.inY ?? 0)) / h),
    curveTo: point((p.x + (p.outX ?? 0)) / w, (p.y + (p.outY ?? 0)) / h),
    hasCurveFrom: p.inX !== undefined || p.inY !== undefined,
    hasCurveTo: p.outX !== undefined || p.outY !== undefined,
  }));
}
const pathFields = (
  pts: Point[],
  w: number,
  h: number,
  closed: boolean,
  radius = 0,
) => ({
  edited: true,
  isClosed: closed,
  pointRadiusBehaviour: 1,
  points: curvePoints(pts, w, h, radius),
});
export type SketchExport = { bytes: Uint8Array; report: CompatibilityReport };
export function exportSketch(doc: Document): SketchExport {
  parseDocument(JSON.stringify(doc));
  const files: Record<string, Uint8Array> = {},
    images: J[] = [],
    sharedLayers: J[] = [],
    sharedText: J[] = [],
    sharedSignatures = new Map<string, string>(),
    imageRefs = new Map<string, J>(),
    report: CompatibilityReport = {
      format: "Sketch",
      sourceVersion: "SVG Studio → Sketch format 146",
      imported: 0,
      partial: 0,
      unsupported: 0,
      notes: [],
      direction: "export",
    };
  const note = (
    level: "info" | "partial" | "unsupported",
    layer: string,
    message: string,
  ) => {
    if (level !== "info") report[level]++;
    if (report.notes.length < 1000)
      report.notes.push({ level, layer, message });
  };
  const json = (name: string, obj: unknown) => {
    files[name] = strToU8(JSON.stringify(obj));
  };
  note(
    "info",
    "Document",
    "Export targets the public format version 146 schema. Native Sketch runtime compatibility has not been certified. Save the SVG Studio source separately.",
  );
  if (doc.tracks.length || doc.markers?.length)
    note(
      "partial",
      "Document",
      "Timeline animation and markers are not part of this static Sketch export.",
    );
  let generated = 0,
    assetBytes = 0;
  function stashImage(source: string): J {
    const m = /^data:image\/(png|jpeg|webp|gif);base64,(.*)$/.exec(source);
    if (!m) throw Error("Invalid Sketch bitmap");
    let image = imageRefs.get(source);
    if (!image) {
      const data = Uint8Array.from(atob(m[2]), (v) => v.charCodeAt(0));
      assetBytes += data.length;
      if (assetBytes > 20_000_000) throw Error("Sketch image budget exceeded");
      const key = "images/" + uuid() + "." + (m[1] === "jpeg" ? "jpg" : m[1]);
      files[key] = data;
      image = {
        _class: "MSJSONFileReference",
        _ref_class: "MSImageData",
        _ref: key,
      };
      images.push(image);
      imageRefs.set(source, image);
    }
    return image;
  }
  function childPath(pts: Point[], closed: boolean, name: string, op = -1): J {
    if (++generated > 10000) throw Error("Sketch export layer budget exceeded");
    const minX = Math.min(...pts.map((p) => p.x)),
      minY = Math.min(...pts.map((p) => p.y)),
      w = Math.max(1, Math.max(...pts.map((p) => p.x)) - minX),
      h = Math.max(1, Math.max(...pts.map((p) => p.y)) - minY);
    return {
      ...base("shapePath", name, minX, minY, w, h),
      booleanOperation: op,
      ...pathFields(
        pts.map((p) => ({ ...p, x: p.x - minX, y: p.y - minY })),
        w,
        h,
        closed,
      ),
    };
  }
  function registerStyle(s: Shape, style: J) {
    const ref = s.sketchStyle ?? {
      id: "local-override",
      name: s.name + " override",
    };
    const type = s.kind === "text" ? "text" : "layer",
      signature = JSON.stringify({ ...style, do_objectID: undefined }),
      key = type + "|" + ref.id + "|" + signature;
    let id = sharedSignatures.get(key);
    if (!id) {
      id = uuid();
      sharedSignatures.set(key, id);
      (type === "text" ? sharedText : sharedLayers).push({
        _class: "sharedStyle",
        do_objectID: id,
        name: ref.name,
        value: { ...style, do_objectID: uuid() },
      });
    }
    return id;
  }
  function encodeShape(s: Shape, ox: number, oy: number): J | null {
    if (++generated > 10000) throw Error("Sketch export layer budget exceeded");
    if (s.alphaMasks?.length) {
      const [m, ...rest] = s.alphaMasks;
      const source = maskSourceShape(s, m);
      if (!source) {
        note(
          "partial",
          s.name,
          "Sheared alpha mask cannot be represented by a native Sketch layer; keep the native project.",
        );
        return encodeShape({ ...s, alphaMasks: rest }, ox, oy);
      }
      const b = bounds(s),
        x = b.left,
        y = b.top,
        w = Math.max(1, b.right - x),
        h = Math.max(1, b.bottom - y);
      const mask = encodeShape(source, x, y),
        art = encodeShape({ ...s, alphaMasks: rest }, x, y);
      if (!mask || !art) return art;
      Object.assign(mask, { hasClippingMask: true, clippingMaskMode: 1 });
      report.imported--;
      note("info", s.name, "Native Sketch alpha mask layer exported.");
      return {
        ...base("group", s.name + " · Alpha masked", x - ox, y - oy, w, h),
        ...groupBase(),
        layers: [mask, art],
      };
    }
    if (s.clipRegions !== undefined) {
      if (!s.clipRegions.length) {
        note("partial", s.name, "Empty outline clip exported as hidden layer.");
        return encodeShape(
          { ...s, hidden: true, clipRegions: undefined },
          ox,
          oy,
        );
      }
      const clip: Shape = {
        ...shape("path", s.x, s.y, s.w, s.h),
        name: s.name + " · Outline mask",
        closed: true,
        regions: s.clipRegions.map((p) =>
          p.map((r) => r.map(([x, y]) => [x * s.w, y * s.h])),
        ),
        rotation: s.rotation,
        appearance: { flipX: s.appearance?.flipX, flipY: s.appearance?.flipY },
        fill: solid("none"),
        stroke: "none",
      };
      const b = bounds(s),
        x = b.left,
        y = b.top,
        w = Math.max(1, b.right - x),
        h = Math.max(1, b.bottom - y);
      const mask = encodeShape(clip, x, y),
        art = encodeShape({ ...s, clipRegions: undefined }, x, y);
      if (!mask || !art) return art;
      Object.assign(mask, { hasClippingMask: true, clippingMaskMode: 0 });
      report.imported--;
      note(
        "info",
        s.name,
        "Outline clipping exported as editable Sketch mask group.",
      );
      return {
        ...base("group", s.name + " · Clipped", x - ox, y - oy, w, h),
        ...groupBase(),
        layers: [mask, art],
      };
    }
    const common = {
      ...base(
        "shapePath",
        s.name,
        s.x - ox,
        s.y - oy,
        s.w,
        s.h,
        !s.hidden,
        s.locked,
        -s.rotation,
      ),
      isFlippedHorizontal: s.appearance?.flipX ?? false,
      isFlippedVertical: s.appearance?.flipY ?? false,
      style: styling(s),
    };
    if (s.brush)
      note(
        "partial",
        s.name,
        "Brush vector appearance exported; procedural samples/preset are native-only.",
      );
    let layer: J;
    if (s.kind === "text") {
      if (s.textPath)
        note(
          "partial",
          s.name,
          "Text-on-path exported as ordinary editable text; Sketch native path typography is not mapped.",
        );
      const t = s.typography ?? defaultTypography,
        family =
          t.family === "sans-serif"
            ? "Helvetica"
            : t.family === "serif"
              ? "TimesNewRomanPSMT"
              : t.family === "monospace"
                ? "Menlo"
                : t.family;
      let postScript = family;
      if (family === "Helvetica" && (t.weight >= 600 || t.italic))
        postScript +=
          "-" + (t.weight >= 600 ? "Bold" : "") + (t.italic ? "Oblique" : "");
      else if (t.weight !== 400 || t.italic)
        note(
          "partial",
          s.name,
          "Font family exported; custom bold/italic face depends on the installed font.",
        );
      const attrs = {
        MSAttributedStringFontAttribute: {
          _class: "fontDescriptor",
          attributes: { name: postScript, size: s.fontSize },
        },
        MSAttributedStringColorAttribute: color(
          s.fill.kind === "solid" ? s.fill.color : s.fill.stops[0].color,
          s.appearance?.fillOpacity ?? 1,
        ),
        kerning: t.letterSpacing,

        paragraphStyle: {
          _class: "paragraphStyle",
          alignment: t.align === "center" ? 2 : t.align === "right" ? 1 : 0,
          maximumLineHeight: s.fontSize * t.lineHeight,
          minimumLineHeight: s.fontSize * t.lineHeight,
        },
      };
      if (s.fill.kind !== "solid")
        note(
          "partial",
          s.name,
          "Text gradient may be approximated by first color in Sketch text attributes.",
        );
      if (
        s.textRuns?.some(
          (r) => r.underline !== t.underline || r.strike !== t.strike,
        )
      )
        note(
          "partial",
          s.name,
          "Per-range decorations are not supported by the pinned Sketch schema; layer text decoration retained.",
        );
      layer = {
        ...common,
        _class: "text",
        automaticallyDrawOnUnderlyingPath: false,
        dontSynchroniseWithSymbol: false,
        lineSpacingBehaviour: 2,
        textBehaviour: 2,
        glyphBounds:
          "{{0, 0}, {" + Math.round(s.w) + ", " + Math.round(s.h) + "}}",
        attributedString: {
          _class: "attributedString",
          string: s.text,
          attributes: s.textRuns?.length
            ? styledSpans(s).map((r) => {
                const family =
                  r.family === "sans-serif"
                    ? "Helvetica"
                    : r.family === "serif"
                      ? "TimesNewRomanPSMT"
                      : r.family === "monospace"
                        ? "Menlo"
                        : r.family;
                const post =
                  family === "Helvetica" && (r.weight >= 600 || r.italic)
                    ? family +
                      "-" +
                      (r.weight >= 600 ? "Bold" : "") +
                      (r.italic ? "Oblique" : "")
                    : family;
                return {
                  _class: "stringAttribute",
                  location: r.start,
                  length: r.end - r.start,
                  attributes: {
                    ...attrs,
                    MSAttributedStringFontAttribute: {
                      _class: "fontDescriptor",
                      attributes: { name: post, size: r.fontSize },
                    },
                    MSAttributedStringColorAttribute: color(r.color, r.opacity),
                    kerning: r.letterSpacing,
                  },
                };
              })
            : [
                {
                  _class: "stringAttribute",
                  location: 0,
                  length: s.text.length,
                  attributes: attrs,
                },
              ],
        },
        style: {
          ...common.style,
          textStyle: {
            _class: "textStyle",
            verticalAlignment: 0,
            encodedAttributes: {
              ...attrs,
              underlineStyle: t.underline ? 1 : 0,
              strikethroughStyle: t.strike ? 1 : 0,
            },
          },
        },
      };
    } else if (s.kind === "image") {
      const m = /^data:image\/(png|jpeg|webp|gif);base64,(.*)$/.exec(
        s.imageData ?? "",
      );
      if (!m) {
        note("unsupported", s.name, "Invalid image skipped.");
        return null;
      }
      if (m[1] === "webp" || m[1] === "gif")
        note(
          "partial",
          s.name,
          "Original bitmap preserved; Sketch decode support may vary, animated GIF is not preserved as animation.",
        );
      const image = stashImage(s.imageData!);
      layer = {
        ...common,
        _class: "bitmap",
        image,
        fillReplacesImage: false,
        intendedDPI: 72,
        clippingMask: "{{0, 0}, {1, 1}}",
      };
      if (s.rasterStack) {
        const { layers, ...stack } = s.rasterStack;
        layer.userInfo = {
          "uz.kbrdev.svgstudio.raster": {
            ...stack,
            compositeRef: image._ref,
            layers: layers.map(({ imageData, materialData, ...item }) => ({
              ...item,
              imageRef: stashImage(imageData)._ref,
              ...(materialData
                ? { materialRef: stashImage(materialData)._ref }
                : {}),
            })),
          },
        };
        note(
          "info",
          s.name,
          "Editable paint stack preserved in SVG Studio metadata; other editors see the composite bitmap.",
        );
      }
    } else if (s.regions?.length) {
      const layers: J[] = [];
      for (const poly of s.regions)
        for (let i = 0; i < poly.length; i++) {
          const ring = poly[i];
          layers.push(
            childPath(
              (ring.length > 1 &&
              ring[0][0] === ring[ring.length - 1][0] &&
              ring[0][1] === ring[ring.length - 1][1]
                ? ring.slice(0, -1)
                : ring
              ).map(([x, y]) => ({ x, y })),
              true,
              i ? "Cutout" : "Contour",
              layers.length ? (i ? 1 : 0) : -1,
            ),
          );
        }
      layer = {
        ...common,
        ...groupBase(),
        _class: "shapeGroup",
        windingRule: 1,
        layers,
      };
    } else if (s.d) {
      let paths: Subpath[];
      try {
        paths = parseSvgPath(s.d);
      } catch (e) {
        note("unsupported", s.name, "Invalid SVG path skipped: " + e);
        return null;
      }
      if (paths.length === 1)
        layer = {
          ...common,
          ...pathFields(paths[0].points, s.w, s.h, paths[0].closed),
        };
      else if (paths.length > 1) {
        note(
          "partial",
          s.name,
          "Multiple SVG contours exported as a Sketch shape group; complex overlapping winding may differ.",
        );
        layer = {
          ...common,
          ...groupBase(),
          _class: "shapeGroup",
          windingRule: s.evenOdd ? 1 : 0,
          layers: paths.map((p, i) =>
            childPath(p.points, p.closed, "Contour " + (i + 1), i ? 0 : -1),
          ),
        };
      } else {
        note("unsupported", s.name, "Empty path skipped.");
        return null;
      }
    } else {
      let path: Shape;
      try {
        path = toEditablePath(s);
      } catch (e) {
        note("unsupported", s.name, String(e));
        return null;
      }
      if (path.points.length < 2) {
        note("unsupported", s.name, "Empty geometry skipped.");
        return null;
      }
      layer = { ...common, ...pathFields(path.points, s.w, s.h, path.closed) };
      if (s.kind === "rect")
        layer = {
          ...layer,
          _class: "rectangle",
          fixedRadius: s.radius,
          hasConvertedToNewRoundCorners: true,
          needsConvertionToNewRoundCorners: false,
          ...pathFields(path.points, s.w, s.h, true, s.radius),
          edited: false,
        };
      else if (s.kind === "ellipse")
        layer = { ...layer, _class: "oval", edited: false };
    }
    if (s.sketchStyle && layer.style)
      layer.sharedStyleID = registerStyle(s, layer.style);
    report.imported++;
    return layer;
  }
  const symbols = new Map<
    string,
    { symbolID: string; nodes: Map<string, string>; compatible: boolean }
  >();
  const masterLayers: J[] = [];
  let masterX = 0;
  for (const c of doc.components ?? [])
    for (const v of c.variants) {
      const symbolID = uuid(),
        nodes = new Map<string, string>(),
        layers: J[] = [];
      let compatible = true;
      for (const node of v.objects) {
        const layer = encodeShape(node, 0, 0);
        if (!layer) {
          compatible = false;
          continue;
        }
        if (v.constraints?.[node.id])
          layer.resizingConstraint = encodeConstraints(v.constraints[node.id]);
        nodes.set(node.id, layer.do_objectID);
        if (
          layer._class === "group" ||
          layer._class === "shapeGroup" ||
          node.textPath
        )
          compatible = false;
        layers.push(layer);
      }
      symbols.set(c.id + "/" + v.id, { symbolID, nodes, compatible });
      masterLayers.push({
        ...base(
          "symbolMaster",
          c.name + " / " + v.name,
          masterX,
          0,
          v.width,
          v.height,
        ),
        ...container(),
        symbolID,
        allowsOverrides: true,
        overrideProperties: [],
        // Standard Sketch userInfo is ignored by other editors. SVG Studio can
        // reconstruct variant families and app-specific constraints on reimport.
        ...(compatible
          ? {
              userInfo: {
                "uz.kbrdev.svgstudio": {
                  version: 1,
                  componentKey: c.id,
                  componentName: c.name,
                  variantName: v.name,
                  nodeKeys: v.objects.map((s) => s.id),
                  constraints: v.constraints ?? {},
                },
              },
            }
          : {}),
        backgroundColor: color("#ffffff", 0),
        hasBackgroundColor: false,
        includeBackgroundColorInExport: false,
        includeBackgroundColorInInstance: false,
        isFlowHome: false,
        resizesContent: !!Object.keys(v.constraints ?? {}).length,
        layers,
      });
      if (v.constraints && Object.keys(v.constraints).length)
        note(
          "info",
          c.name + " / " + v.name,
          "Responsive constraints encoded as native Sketch resizing flags and metadata.",
        );
      masterX += v.width + 80;
    }
  function encodeInstance(leaves: Shape[], ox: number, oy: number): J | null {
    const link = leaves[0]?.component;
    if (!link) return null;
    const c = doc.components?.find((c) => c.id === link.componentId),
      v = c?.variants.find((v) => v.id === link.variantId),
      sym = symbols.get(link.componentId + "/" + link.variantId);
    if (!c || !v || !sym?.compatible || leaves.length !== v.objects.length)
      return null;
    const resized =
      Math.abs(link.w - v.width) > 0.0001 ||
      Math.abs(link.h - v.height) > 0.0001;
    if (
      resized &&
      v.objects.some(
        (n) =>
          !["rect", "ellipse", "image"].includes(n.kind) ||
          n.rotation ||
          n.radius ||
          n.strokeWidth ||
          n.appearance?.shadow ||
          n.appearance?.blur ||
          n.clipRegions,
      )
    )
      return null;
    const expected = materializeComponent(
      c,
      v,
      link.x,
      link.y,
      link.w,
      link.h,
      link.instanceId,
    );
    const overrideValues: J[] = [];
    const equal = (a: any, b: any) => JSON.stringify(a) === JSON.stringify(b);
    const keys = [
      "kind",
      "x",
      "y",
      "w",
      "h",
      "rotation",
      "locked",
      "radius",
      "points",
      "closed",
      "d",
      "regions",
      "clipRegions",
      "alphaMasks",
      "brush",
      "rasterStack",
      "textRuns",
      "textPath",
    ] as const;
    for (let i = 0; i < leaves.length; i++) {
      const s = leaves[i],
        n = expected[i],
        id = s.component?.nodeId;
      if (
        id !== n.component?.nodeId ||
        !id ||
        keys.some((k) => !equal(s[k], n[k]))
      )
        return null;
      const node = sym.nodes.get(id)!;
      const styleKeys = [
        "opacity",
        "fill",
        "stroke",
        "strokeWidth",
        "appearance",
        "evenOdd",
        "sketchStyle",
        "fontSize",
        "typography",
      ] as const;
      if (styleKeys.some((k) => !equal(s[k], n[k]))) {
        if (
          !s.sketchStyle ||
          !!s.appearance?.flipX !== !!n.appearance?.flipX ||
          !!s.appearance?.flipY !== !!n.appearance?.flipY
        )
          return null;
        if (s.kind === "text") {
          if (
            s.textRuns?.length ||
            n.textRuns?.length ||
            s.textPath ||
            n.textPath ||
            s.fill.kind !== "solid"
          )
            return null;
          const encoded = encodeShape(s, 0, 0);
          if (!encoded?.sharedStyleID) return null;
          report.imported--;
          overrideValues.push({
            _class: "overrideValue",
            overrideName: node + "_textStyle",
            value: encoded.sharedStyleID,
          });
        } else {
          overrideValues.push({
            _class: "overrideValue",
            overrideName: node + "_layerStyle",
            value: registerStyle(s, styling(s)),
          });
        }
      }
      if (s.imageData !== n.imageData) {
        if (
          s.kind !== "image" ||
          !s.imageData ||
          s.rasterStack ||
          n.rasterStack
        )
          return null;
        overrideValues.push({
          _class: "overrideValue",
          overrideName: node + "_image",
          value: stashImage(s.imageData),
        });
      }
      if (s.text !== n.text) {
        if (s.kind !== "text") return null;
        overrideValues.push({
          _class: "overrideValue",
          overrideName: node + "_stringValue",
          value: s.text,
        });
      }
      if (s.hidden !== n.hidden)
        overrideValues.push({
          _class: "overrideValue",
          overrideName: node + "_isVisible",
          value: !s.hidden,
        });
    }
    report.imported += leaves.length;
    return {
      ...base(
        "symbolInstance",
        c.name + " / " + v.name,
        link.x - ox,
        link.y - oy,
        link.w,
        link.h,
      ),
      symbolID: sym.symbolID,
      overrideValues,
      scale: 1,
      horizontalSpacing: 0,
      verticalSpacing: 0,
    };
  }
  function encodeGroup(
    objects: Shape[],
    depth: number,
    ox: number,
    oy: number,
  ): J[] {
    const out: J[] = [];
    const encountered = new Set<string>();
    let i = 0;
    while (i < objects.length) {
      const s = objects[i],
        g = s.groupPath?.[depth];
      if (!g) {
        const item = encodeShape(s, ox, oy);
        if (item) out.push(item);
        i++;
        continue;
      }
      let j = i + 1;
      while (j < objects.length && objects[j].groupPath?.[depth]?.id === g.id)
        j++;
      const members = objects.slice(i, j);
      if (
        s.component &&
        members.every(
          (m) => m.component?.instanceId === s.component!.instanceId,
        )
      ) {
        const native = encodeInstance(members, ox, oy);
        if (native) {
          out.push(native);
          i = j;
          continue;
        }
        note(
          "partial",
          g.name,
          "Unsupported instance resize, override or structure exported as editable group; master retained on Components page.",
        );
      }
      const boxes = members.map(bounds),
        x = Math.min(...boxes.map((b) => b.left)),
        y = Math.min(...boxes.map((b) => b.top)),
        w = Math.max(1, Math.max(...boxes.map((b) => b.right)) - x),
        h = Math.max(1, Math.max(...boxes.map((b) => b.bottom)) - y);
      if (encountered.has(g.id))
        note(
          "partial",
          g.name,
          "Non-contiguous group split to preserve stacking order.",
        );
      encountered.add(g.id);
      out.push({
        ...base("group", g.name, x - ox, y - oy, w, h),
        ...groupBase(),
        layers: encodeGroup(members, depth + 1, x, y),
      });
      i = j;
    }
    return out;
  }
  const pageMap = new Map<
    string,
    { name: string; boards: typeof doc.boards }
  >();
  for (const b of doc.boards) {
    const key = b.pageId ?? b.pageName ?? "default";
    if (!pageMap.has(key))
      pageMap.set(key, { name: b.pageName ?? "Page 1", boards: [] });
    pageMap.get(key)!.boards.push(b);
  }
  const pages: J[] = [],
    pagesAndArtboards: Record<string, J> = {};
  let currentPageIndex = 0;
  for (const [_, p] of pageMap) {
    const id = uuid(),
      artboards: Record<string, J> = {},
      layers: J[] = [];
    let x = 0;
    for (const b of p.boards) {
      const l = {
        ...base(
          "artboard",
          b.name,
          b.pageX ?? x,
          b.pageY ?? 0,
          b.width,
          b.height,
        ),
        ...container(),
        backgroundColor: color(
          b.background ?? "#ffffff",
          b.backgroundOpacity ?? 1,
        ),
        hasBackgroundColor: !!b.background,
        includeBackgroundColorInExport: !!b.background,
        isFlowHome: false,
        resizesContent: false,
        layers: encodeGroup(b.objects, 0, 0, 0),
      };
      layers.push(l);
      artboards[l.do_objectID] = { name: b.name };
      x += b.width + 100;
      if (b.id === doc.activeBoard) currentPageIndex = pages.length;
    }
    const page = {
      ...base("page", p.name, 0, 0, 0, 0),
      ...container(),
      do_objectID: id,
      layers,
    };
    pagesAndArtboards[id] = { name: p.name, artboards };
    json("pages/" + id + ".json", page);
    pages.push({
      _class: "MSJSONFileReference",
      _ref_class: "MSImmutablePage",
      _ref: "pages/" + id,
    });
  }
  if (masterLayers.length) {
    const id = uuid(),
      page = {
        ...base("page", "Components", 0, 0, 0, 0),
        ...container(),
        do_objectID: id,
        layers: masterLayers,
      };
    pagesAndArtboards[id] = { name: "Components", artboards: {} };
    json("pages/" + id + ".json", page);
    pages.push({
      _class: "MSJSONFileReference",
      _ref_class: "MSImmutablePage",
      _ref: "pages/" + id,
    });
    note(
      "info",
      "Components",
      "Exported " +
        masterLayers.length +
        " native symbol masters. Each SVG Studio variant is a Sketch symbol master.",
    );
  }
  // Format compatibility fields are required by the public Sketch schema. Mark the exported file as third-party generated in commit.
  const version = {
    commit: "svg-studio-generated",
    appVersion: "0.1.0",
    build: 0,
    app: "com.bohemiancoding.sketch3",
    compatibilityVersion: 99,
    version: 146,
    variant: "NONAPPSTORE",
  };
  json("meta.json", {
    ...version,
    pagesAndArtboards,
    autosaved: 0,
    created: version,
    saveHistory: [],
  });
  json("document.json", {
    _class: "document",
    do_objectID: uuid(),
    assets: {
      _class: "assetCollection",
      do_objectID: uuid(),
      colorAssets: [],
      gradientAssets: [],
      images,
      colors: [],
      gradients: [],
      exportPresets: [],
    },
    colorSpace: 1,
    currentPageIndex,
    foreignLayerStyles: [],
    foreignSymbols: [],
    foreignTextStyles: [],
    layerStyles: { _class: "sharedStyleContainer", objects: sharedLayers },
    layerTextStyles: {
      _class: "sharedTextStyleContainer",
      objects: sharedText,
    },
    pages,
    perDocumentLibraries: [],
  });
  json("user.json", {
    document: { pageListHeight: 100, pageListCollapsed: 0 },
  });
  const total = Object.values(files).reduce((a, v) => a + v.length, 0);
  if (total > 40_000_000) throw Error("Sketch export expansion limit exceeded");
  const bytes = zipSync(files, { level: 6 });
  if (bytes.byteLength > 32_000_000)
    throw Error("Sketch export exceeds archive limit");
  return { bytes, report };
}
