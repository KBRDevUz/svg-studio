import { describe, it, expect } from "vitest";
import { ease } from "./easing";
import {
  newDocument,
  shape,
  setKey,
  replaceObjects,
  interpolated,
  updateKey,
  parseDocument,
} from "./model";
import { animatedSvg, frameDocument } from "./animationExport";
describe("Animation", () => {
  it("evaluates asymmetric cubic easing and hold", () => {
    expect(ease(0.5, "ease-in")).toBeLessThan(0.5);
    expect(ease(0.5, "ease-out")).toBeGreaterThan(0.5);
    expect(ease(0.99, "hold")).toBe(0);
    expect(ease(1, "hold")).toBe(1);
  });
  it("persists editable key timing, dimension interpolation and markers", () => {
    const s = shape("rect", 0, 0, 20, 20);
    let d = replaceObjects(newDocument(), [s]);
    d = setKey(d, s, "w", 0);
    d = setKey(d, { ...s, w: 40 }, "w", 2);
    d = updateKey(d, s.id, "w", 0, { time: 0, value: 20, easing: "ease-in" });
    d.markers = [{ id: "m", label: "Intro", time: 1 }];
    d = parseDocument(JSON.stringify(d));
    expect(interpolated(s, d.tracks, 1).w).toBeLessThan(30);
    expect(d.markers![0].label).toBe("Intro");
    expect(frameDocument(d, 2).boards[0].objects[0].w).toBe(40);
  });
  it("exports sampled real transform keyframes and warns about unsupported properties", () => {
    const s = shape("rect", 0, 0, 20, 20);
    let d = replaceObjects(newDocument(), [s]);
    d = setKey(d, s, "x", 0);
    d = setKey(d, { ...s, x: 60 }, "x", 2);
    d = setKey(d, s, "w", 0);
    const out = animatedSvg(d);
    expect(out.markup).toContain("@keyframes ss-motion-0");
    expect(out.markup).toContain("matrix(");
    expect(out.warnings).toHaveLength(1);
  });
});
