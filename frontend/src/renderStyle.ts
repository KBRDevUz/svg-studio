import { colorEffects } from "./effects";
import { Shape, Paint, defaultTypography, GradientGeometry } from "./model";
export const escapeXml = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
export const effectId = (id: string) =>
  "effect-" + id.replace(/[^a-zA-Z0-9_-]/g, "_");
export const gradientGeometry = (
  f: Exclude<Paint, { kind: "solid" }>,
): GradientGeometry => {
  if (f.geometry) return f.geometry;
  if (f.kind === "radial") return { from: [0.5, 0.5], to: [1, 0.5] };
  const a = (f.angle * Math.PI) / 180;
  return {
    from: [
      0.5 - 0.5 * Math.cos(a) - -0.5 * Math.sin(a),
      0.5 - 0.5 * Math.sin(a) - 0.5 * Math.cos(a),
    ],
    to: [
      0.5 + 0.5 * Math.cos(a) + 0.5 * Math.sin(a),
      0.5 + 0.5 * Math.sin(a) - 0.5 * Math.cos(a),
    ],
  };
};
export function gradientAttributes(f: Exclude<Paint, { kind: "solid" }>) {
  const { from, to } = gradientGeometry(f);
  return f.kind === "linear"
    ? { x1: from[0], y1: from[1], x2: to[0], y2: to[1] }
    : {
        cx: from[0],
        cy: from[1],
        r: Math.max(0.0001, Math.hypot(to[0] - from[0], to[1] - from[1])),
      };
}
export function shapeTransform(s: Shape) {
  const a = s.appearance;
  return (
    `translate(${s.x} ${s.y}) rotate(${s.rotation} ${s.w / 2} ${s.h / 2})` +
    (a?.flipX || a?.flipY
      ? ` translate(${s.w / 2} ${s.h / 2}) scale(${a.flipX ? -1 : 1} ${a.flipY ? -1 : 1}) translate(${-s.w / 2} ${-s.h / 2})`
      : "")
  );
}
export const textLayout = (s: Shape) => {
  const t = s.typography ?? defaultTypography;
  return {
    ...t,
    anchor:
      t.align === "left" ? "start" : t.align === "center" ? "middle" : "end",
    x: t.align === "left" ? 0 : t.align === "center" ? s.w / 2 : s.w,
    lines: s.text.split(/\r?\n/),
    decoration:
      [t.underline ? "underline" : "", t.strike ? "line-through" : ""]
        .filter(Boolean)
        .join(" ") || "none",
  };
};
export const hasEffect = (s: Shape) =>
  !!(s.appearance?.shadow || s.appearance?.blur || s.appearance?.colorEffect);
export function effectsMarkup(s: Shape) {
  if (!hasEffect(s)) return "";
  const a = s.appearance!,
    v = a.shadow;
  // User-space padding accommodates physical offsets independently of the shape bounding box.
  const padding =
    Math.max(
      1,
      (a.blur ?? 0) * 4,
      v ? Math.max(Math.abs(v.x), Math.abs(v.y)) + v.blur * 4 : 0,
    ) + (s.strokeWidth || 0);
  return `<filter id="${effectId(s.id)}" filterUnits="userSpaceOnUse" x="${-padding}" y="${-padding}" width="${s.w + padding * 2}" height="${s.h + padding * 2}" color-interpolation-filters="sRGB">${a.colorEffect ? `<feColorMatrix type="matrix" values="${colorEffects[a.colorEffect]}"/>` : ""}${a.blur ? `<feGaussianBlur stdDeviation="${a.blur / 2}"/>` : ""}${v ? `<feDropShadow dx="${v.x}" dy="${v.y}" stdDeviation="${v.blur / 2}" flood-color="${escapeXml(v.color)}" flood-opacity="${v.opacity}"/>` : ""}</filter>`;
}
export function appearanceMarkup(s: Shape) {
  const a = s.appearance;
  if (!a) return "";
  const attrs: Record<string, string | number> = {};
  if (a.fillOpacity !== undefined) attrs["fill-opacity"] = a.fillOpacity;
  if (a.strokeOpacity !== undefined) attrs["stroke-opacity"] = a.strokeOpacity;
  if (a.cap) attrs["stroke-linecap"] = a.cap;
  if (a.join) attrs["stroke-linejoin"] = a.join;
  if (a.dash?.length) attrs["stroke-dasharray"] = a.dash.join(" ");
  if (a.blend && a.blend !== "normal")
    attrs.style = "mix-blend-mode:" + a.blend;
  if (hasEffect(s)) attrs.filter = "url(#" + effectId(s.id) + ")";
  return Object.entries(attrs)
    .map(([k, v]) => ` ${k}="${escapeXml(String(v))}"`)
    .join("");
}
