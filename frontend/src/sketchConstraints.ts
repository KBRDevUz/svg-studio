import type { ComponentConstraint, ConstraintMode } from "./model";
// Legacy Sketch six-bit, active-low resizing constraints (format 146).
// https://zendesk.engineering/reverse-engineering-sketchs-resizing-functionality-23f6aae2da1a
function axisBits(
  mode: ConstraintMode,
  start: number,
  end: number,
  fixed: number,
) {
  return mode === "start"
    ? start | fixed
    : mode === "end"
      ? end | fixed
      : mode === "center"
        ? fixed
        : mode === "stretch"
          ? start | end
          : 0;
}
export function encodeConstraints(c: ComponentConstraint) {
  return (
    63 & ~(axisBits(c.horizontal, 4, 1, 2) | axisBits(c.vertical, 32, 8, 16))
  );
}
export function decodeConstraints(
  value: unknown,
): ComponentConstraint | undefined {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < 0 ||
    value > 63
  )
    return;
  const axis = (
    start: number,
    end: number,
    fixed: number,
  ): ConstraintMode | undefined => {
    const bits = ~value & (start | end | fixed);
    if (bits === 0) return "scale";
    if (bits === (start | fixed)) return "start";
    if (bits === (end | fixed)) return "end";
    if (bits === fixed) return "center";
    if (bits === (start | end)) return "stretch";
  };
  const horizontal = axis(4, 1, 2),
    vertical = axis(32, 8, 16);
  if (horizontal && vertical) return { horizontal, vertical };
}
