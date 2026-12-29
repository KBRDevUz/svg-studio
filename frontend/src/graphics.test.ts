import { describe, it, expect } from "vitest";
import { parseSvgPath } from "./svgPath";
import { flattenPath, localPoint } from "./curveMath";
import { shape } from "./model";

describe("graphics engine", () => {
  it("normalizes relative commands, smooth controls, quadratics and arcs", () => {
    const path = parseSvgPath(
      "M10 20 l20 0 q10 30 20 0 t20 0 a10 10 0 0 1 20 0 z",
    )[0];
    expect(path.closed).toBe(true);
    expect(path.points[0]).toMatchObject({ x: 10, y: 20 });
    expect(path.points.at(-1)).toMatchObject({ x: 90, y: 20 });
    expect(path.points.some((p) => p.inY || p.outY)).toBe(true);
    expect(flattenPath(path.points, true).length).toBeGreaterThan(
      path.points.length,
    );
  });
  it("subdivides curved segments more finely at narrow tolerance", () => {
    const points = [
      { x: 0, y: 0, outX: 0, outY: 100 },
      { x: 100, y: 0, inX: 0, inY: 100 },
    ];
    const fine = flattenPath(points, false, 0.1);
    const coarse = flattenPath(points, false, 4);
    expect(fine.length).toBeGreaterThan(coarse.length);
    expect(Math.max(...fine.map((p) => p.y))).toBeCloseTo(75);
    expect(fine.at(-1)).toEqual({ x: 100, y: 0 });
  });
  it("inverts rotated and flipped coordinates", () => {
    const s = shape("rect", 20, 30, 100, 60);
    s.rotation = 90;
    s.appearance = { flipX: true };
    const q = localPoint(s, { x: 100, y: 110 });
    expect(q.x).toBeCloseTo(0);
    expect(q.y).toBeCloseTo(0);
  });
  it("rejects malformed path tokens and invalid tolerance", () => {
    expect(() => parseSvgPath("M0 0 X")).toThrow();
    expect(() => flattenPath([{ x: 0, y: 0 }], false, 0)).toThrow();
  });
});

import { triangulate, gpuMesh } from "./renderGpu";
describe("GPU geometry", () => {
  it("triangulates a concave star and rejects a self-intersecting path", () => {
    const star = shape("star", 0, 0, 100, 100);
    const vertices = gpuMesh(star)!;
    expect(vertices.length).toBe(48);
    expect(
      triangulate([
        { x: 0, y: 0 },
        { x: 10, y: 10 },
        { x: 0, y: 10 },
        { x: 10, y: 0 },
      ]),
    ).toBeNull();
  });
});
