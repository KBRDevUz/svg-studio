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
  resize,
  type Track,
} from "./model";
import { animatedSvg, frameDocument, motionMatrix } from "./animationExport";
import {
  snapTime,
  stepTime,
  frameCount,
  animationIndex,
  sampleKeys,
} from "./timelineMath";
import { worldPoint } from "./geometry";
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
  it("keeps fractional endpoints and exact frame stepping", () => {
    expect(snapTime(1.03, 24, 1.03)).toBe(1.03);
    expect(stepTime(1.03, -1, 24, 1.03)).toBe(1);
    expect(stepTime(1, 1, 24, 1.03)).toBe(1.03);
    expect(frameCount(0.1, 30)).toBe(3);
    expect(frameCount(1.03, 24)).toBe(25);
    const s = shape("rect", 0, 0, 20, 20);
    let d = { ...replaceObjects(newDocument(), [s]), duration: 1.03, fps: 24 };
    d = setKey(d, s, "x", 1.03);
    d = setKey(d, { ...s, x: 5 }, "x", 1.03);
    expect(d.tracks[0].keys).toHaveLength(1);
    expect(d.tracks[0].keys[0]).toMatchObject({ time: 1.03, value: 5 });
  });
  it("compiles duplicate legacy keys deterministically, holds until exact boundary and reuses static shapes", () => {
    const s = shape("rect", 0, 0, 20, 20);
    const tracks: Track[] = [
      {
        objectId: s.id,
        property: "x",
        keys: [
          { time: 2, value: 90 },
          { time: 0, value: 10, easing: "hold" },
          { time: 2, value: 100 },
        ],
      },
    ];
    const index = animationIndex(tracks);
    expect(animationIndex(tracks)).toBe(index);
    expect(sampleKeys(index.get(s.id)!.get("x")!, 1.999)).toBe(10);
    expect(interpolated(s, tracks, 2).x).toBe(100);
    const other = shape("rect", 0, 0, 20, 20);
    expect(interpolated(other, tracks, 1)).toBe(other);
  });
  it("scales independent vertical and horizontal bezier handles", () => {
    const s = {
      ...shape("path", 0, 0, 20, 20),
      points: [{ x: 10, y: 10, inY: -3, outX: 5 }],
    };
    expect(resize(s, 40, 60).points[0]).toEqual({
      x: 20,
      y: 30,
      inY: -9,
      outX: 10,
    });
  });
  it("animates imported compound path dimensions without mutating source", () => {
    const s = {
      ...shape("path", 0, 0, 20, 20),
      d: "M0 0 L20 20 Z M5 5 L10 10 Z",
    };
    const d = setKey(
      replaceObjects(newDocument(), [s]),
      { ...s, w: 40 },
      "w",
      0,
    );
    const frame = interpolated(s, d.tracks, 0);
    expect(frame.d).toContain("L40 20");
    expect(frame.d).toContain("M10 5");
    expect(s.d).toBe("M0 0 L20 20 Z M5 5 L10 10 Z");
  });
  it("exports transform matrix including mirror, hold boundary and non-looping playback", () => {
    const s = {
      ...shape("rect", 10, 20, 20, 30),
      rotation: 63,
      appearance: { flipX: true, flipY: false },
    };
    const m = motionMatrix(s),
      p = { x: 7, y: 9 },
      q = worldPoint(s, p);
    expect(m[0] * p.x + m[2] * p.y + m[4]).toBeCloseTo(q.x);
    expect(m[1] * p.x + m[3] * p.y + m[5]).toBeCloseTo(q.y);
    let d = replaceObjects(newDocument(), [s]);
    d = setKey(d, s, "x", 0);
    d = setKey(d, { ...s, x: 60 }, "x", 2);
    d = updateKey(d, s.id, "x", 0, { time: 0, value: 10, easing: "hold" });
    const out = animatedSvg(d, { loop: false });
    expect(out.markup).toContain("@keyframes ss-motion-0");
    expect(out.markup).toContain("matrix(");
    expect(out.markup).toContain("linear 1 forwards");
    expect(out.warnings).toHaveLength(0);
  });
  it("rebases a saved range while sampling source-time values and validates range bounds", () => {
    const s = shape("rect", 0, 0, 20, 20);
    let d = { ...replaceObjects(newDocument(), [s]), duration: 4, fps: 4 };
    d = setKey(d, s, "x", 0);
    d = setKey(d, { ...s, x: 100 }, "x", 4);
    const out = animatedSvg(d, { range: [1, 3], loop: false });
    expect(out.markup).toContain("0%{transform:matrix(1,0,0,1,25,0)");
    expect(out.markup).toContain("100%{transform:matrix(1,0,0,1,75,0)");
    expect(out.markup).toContain("2s linear 1 forwards");
    expect(() => animatedSvg(d, { range: [2, 5] })).toThrow("range");
    d = setKey(d, s, "w", 0);
    d = setKey(d, { ...s, w: 100 }, "w", 4);
    const geometry = animatedSvg(d, { range: [1, 3], loop: false });
    expect(geometry.markup).toContain('width="40"');
    expect(geometry.markup).toContain('width="80"');
    expect(geometry.markup).toContain('dur="2s"');
    expect(geometry.markup).toContain('data-frame="8"');
  });
  it("exports geometry as valid discrete frame groups including exact final frame", () => {
    const s = {
      ...shape("rect", 0, 0, 20, 20),
      fill: {
        kind: "linear" as const,
        angle: 0,
        stops: [
          { offset: 0, color: "#000000" },
          { offset: 1, color: "#ffffff" },
        ],
      },
    };
    let d = { ...replaceObjects(newDocument(), [s]), duration: 1, fps: 2 };
    d = setKey(d, s, "w", 0);
    d = setKey(d, { ...s, w: 60 }, "w", 1);
    const out = animatedSvg(d, { loop: false });
    expect(out.markup).toContain('data-frame="2"');
    expect(out.markup).toContain('width="60"');
    expect(out.markup).toContain('attributeName="display"');
    expect(out.markup).toContain('repeatCount="1"');
    expect(out.markup).toContain("url(#f2-");
    const ids = [...out.markup.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(out.warnings).toHaveLength(0);
  });
});
