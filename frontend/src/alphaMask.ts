// Alpha masks are editable snapshots in the artwork's normalized coordinate
// space. They survive target moves, rotation, flips and nonuniform resizing.
import { AlphaMask, Shape, pathData, shape, solid, resize } from "./model";
import { localPoint } from "./curveMath";
import { worldPoint } from "./geometry";
import { toEditablePath } from "./pathEditing";
import { parseSvgPath } from "./svgPath";
import { escapeXml, gradientGeometry } from "./renderStyle";

export function applyAlphaMask(
  target: Shape,
  source: Shape,
  opacity = source.opacity,
): Shape {
  if (
    source.kind === "text" ||
    source.kind === "line" ||
    source.appearance?.shadow ||
    source.appearance?.blur ||
    source.clipRegions ||
    source.alphaMasks
  )
    throw Error(
      "Alpha mask source must be a vector fill or bitmap without nested clips/effects",
    );
  if (source.kind !== "image" && source.stroke !== "none" && source.strokeWidth)
    throw Error("Convert mask strokes to filled paths before applying");
  const p = (x: number, y: number) =>
    localPoint(target, worldPoint(source, { x, y }));
  const a = p(0, 0),
    b = p(source.w, 0),
    c = p(0, source.h);
  const matrix: AlphaMask["matrix"] = [
    (b.x - a.x) / target.w,
    (b.y - a.y) / target.h,
    (c.x - a.x) / target.w,
    (c.y - a.y) / target.h,
    a.x / target.w,
    a.y / target.h,
  ];
  const mask: AlphaMask = {
    matrix,
    width: source.w,
    height: source.h,
    opacity:
      opacity *
      (source.kind === "image" ? 1 : (source.appearance?.fillOpacity ?? 1)),
    ...(source.kind === "image"
      ? { kind: "image", imageData: source.imageData! }
      : {
          kind: "path",
          path: pathData(
            source.kind === "path" ? source : toEditablePath(source),
          ),
          fill: source.fill,
          evenOdd: !!(source.evenOdd || source.regions?.length),
        }),
  };
  if (mask.kind === "path" && !mask.path) throw Error("Empty mask path");
  if ((target.alphaMasks?.length ?? 0) >= 4)
    throw Error("Limit of four alpha masks per artwork layer");
  return { ...target, alphaMasks: [...(target.alphaMasks ?? []), mask] };
}
export function localMaskMatrix(
  s: Shape,
  m: AlphaMask,
): [number, number, number, number, number, number] {
  const [a, b, c, d, e, f] = m.matrix;
  return [
    (a * s.w) / m.width,
    (b * s.h) / m.width,
    (c * s.w) / m.height,
    (d * s.h) / m.height,
    e * s.w,
    f * s.h,
  ];
}
export const alphaMaskId = (id: string, i: number) =>
  "alpha-" + id.replace(/[^a-zA-Z0-9_-]/g, "_") + "-" + i;
export const alphaGradientId = (id: string, i: number) =>
  alphaMaskId(id, i) + "-paint";
// Use user-space gradient coordinates relative to the original source frame,
// including elliptic radial alpha gradients on non-square mask layers.
export function alphaGradientAttrs(m: Extract<AlphaMask, { kind: "path" }>) {
  if (m.fill.kind === "solid") throw Error("Solid mask has no gradient");
  const g = gradientGeometry(m.fill);
  return m.fill.kind === "linear"
    ? { x1: g.from[0], y1: g.from[1], x2: g.to[0], y2: g.to[1] }
    : {
        cx: g.from[0],
        cy: g.from[1],
        r: Math.max(
          0.0001,
          Math.hypot(g.to[0] - g.from[0], g.to[1] - g.from[1]),
        ),
      };
}
export function alphaMaskMarkup(s: Shape) {
  return (s.alphaMasks ?? [])
    .map((m, i) => {
      const id = alphaMaskId(s.id, i),
        gid = alphaGradientId(s.id, i);
      // The mask uses a luminance-independent alpha channel; white RGB is used
      // for all vector stops so legacy luminance readers also see the same result.
      const f = m.kind === "path" ? m.fill : undefined;
      const gradient =
        f && f.kind !== "solid" && m.kind === "path"
          ? (() => {
              const tag =
                f.kind === "linear" ? "linearGradient" : "radialGradient";
              const attrs = Object.entries(alphaGradientAttrs(m))
                .map(([k, v]) => k + '="' + v + '"')
                .join(" ");
              return (
                "<" +
                tag +
                ' id="' +
                gid +
                '" gradientUnits="userSpaceOnUse" gradientTransform="scale(' +
                m.width +
                " " +
                m.height +
                ')" ' +
                attrs +
                ">" +
                [...f.stops]
                  .sort((a, b) => a.offset - b.offset)
                  .map(
                    (t) =>
                      '<stop offset="' +
                      t.offset +
                      '" stop-color="#ffffff" stop-opacity="' +
                      (t.opacity ?? 1) +
                      '"/>',
                  )
                  .join("") +
                "</" +
                tag +
                ">"
              );
            })()
          : "";
      const content =
        m.kind === "image"
          ? '<image width="' +
            m.width +
            '" height="' +
            m.height +
            '" href="' +
            escapeXml(m.imageData) +
            '" preserveAspectRatio="none"/>'
          : '<path d="' +
            escapeXml(m.path) +
            '" fill="' +
            (m.fill.kind === "solid"
              ? m.fill.color === "none"
                ? "none"
                : "#ffffff"
              : "url(#" + gid + ")") +
            '" fill-rule="' +
            (m.evenOdd ? "evenodd" : "nonzero") +
            '"/>';
      // Restrict mask output to the target bounding region; source path itself
      // controls coverage. The generous padding includes outlines/effects.
      const pad = maskPadding(s);
      return (
        gradient +
        '<mask id="' +
        id +
        '" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" mask-type="alpha" x="' +
        -pad +
        '" y="' +
        -pad +
        '" width="' +
        (s.w + 2 * pad) +
        '" height="' +
        (s.h + 2 * pad) +
        '" data-source-width="' +
        m.width +
        '" data-source-height="' +
        m.height +
        '"><g transform="matrix(' +
        localMaskMatrix(s, m).join(" ") +
        ')" opacity="' +
        m.opacity +
        '">' +
        content +
        "</g></mask>"
      );
    })
    .join("");
}
export function maskPadding(s: Shape) {
  const a = s.appearance,
    v = a?.shadow;
  return Math.max(
    8,
    s.strokeWidth * 2,
    (a?.blur ?? 0) * 4,
    v ? Math.max(Math.abs(v.x), Math.abs(v.y)) + v.blur * 4 : 0,
  );
}
export function wrapAlphaMarkup(s: Shape, inner: string) {
  return (s.alphaMasks ?? []).reduceRight(
    (out, _, i) =>
      '<g mask="url(#' + alphaMaskId(s.id, i) + ')">' + out + "</g>",
    inner,
  );
}
// Decompose an affine mask into a native Sketch source layer when the resulting
// axes are orthogonal. Skew from nonuniform target resize is reported instead.
export function maskSourceShape(target: Shape, m: AlphaMask): Shape | null {
  const [a, b, c, d, e, f] = m.matrix;
  const p = worldPoint(target, { x: e * target.w, y: f * target.h });
  const u = worldPoint(target, {
    x: (e + a) * target.w,
    y: (f + b) * target.h,
  });
  const v = worldPoint(target, {
    x: (e + c) * target.w,
    y: (f + d) * target.h,
  });
  const ux = u.x - p.x,
    uy = u.y - p.y,
    vx = v.x - p.x,
    vy = v.y - p.y;
  const w = Math.hypot(ux, uy),
    h = Math.hypot(vx, vy);
  if (w < 1 || h < 1 || Math.abs((ux * vx + uy * vy) / (w * h)) > 1e-5)
    return null;
  const cx = p.x + (ux + vx) / 2,
    cy = p.y + (uy + vy) / 2;
  let s = {
    ...shape(
      m.kind === "image" ? "image" : "path",
      cx - w / 2,
      cy - h / 2,
      w,
      h,
    ),
    name: "Alpha mask",
    stroke: "none",
    strokeWidth: 0,
    opacity: m.opacity,
    rotation: (Math.atan2(uy, ux) * 180) / Math.PI,
    appearance: { flipY: ux * vy - uy * vx < 0 },
  };
  if (m.kind === "image")
    return { ...s, fill: solid("none"), imageData: m.imageData };
  const paths = parseSvgPath(m.path);
  const base = shape("path", 0, 0, m.width, m.height);
  const dPath = paths
    .map((path) =>
      pathData(
        resize({ ...base, points: path.points, closed: path.closed }, w, h),
      ),
    )
    .join(" ");
  return {
    ...s,
    d: dPath,
    closed: paths.every((p) => p.closed),
    fill: m.fill,
    evenOdd: m.evenOdd,
  };
}
