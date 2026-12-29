import { describe, it, expect } from "vitest";
import { shape } from "./model";
import {
  outlineBounds,
  outlineMetrics,
  resizeAnchored,
} from "./geometryMetrics";
import { worldPoint } from "./geometry";
describe("world-space geometry", () => {
  it("keeps the opposite corner fixed for rotated reflected resizing", () => {
    const s = {
      ...shape("rect", 20, 30, 100, 80),
      rotation: 37,
      appearance: { flipX: true, flipY: true },
    };
    const before = worldPoint(s, { x: 0, y: 0 }),
      next = resizeAnchored(s, 150, 120),
      after = worldPoint(next, { x: 0, y: 0 });
    expect(after.x).toBeCloseTo(before.x, 8);
    expect(after.y).toBeCloseTo(before.y, 8);
    expect(next.w).toBe(150);
    expect(next.h).toBe(120);
  });
  it("calculates analytic rotated ellipse bounds and rounded rect area", () => {
    const e = { ...shape("ellipse", 0, 0, 100, 20), rotation: 45 },
      b = outlineBounds(e);
    expect(b.right - b.left).toBeCloseTo(
      2 * Math.hypot(50 / Math.sqrt(2), 10 / Math.sqrt(2)),
      6,
    );
    const r = outlineMetrics({ ...shape("rect", 0, 0, 100, 60), radius: 10 });
    expect(r.area).toBeCloseTo(6000 - (4 - Math.PI) * 100);
    expect(r.length).toBeCloseTo(240 + 20 * Math.PI);
  });
  it("finds cubic extrema outside the stored rectangle, measures compound holes", () => {
    const p = {
      ...shape("path", 0, 0, 100, 10),
      points: [
        { x: 0, y: 0, outX: 0, outY: 100 },
        { x: 100, y: 0, inX: 0, inY: 100 },
      ],
    };
    expect(outlineBounds(p).bottom).toBeCloseTo(75);
    const m = outlineMetrics({
      ...shape("path", 0, 0, 100, 100),
      regions: [
        [
          [
            [0, 0],
            [100, 0],
            [100, 100],
            [0, 100],
          ],
          [
            [25, 25],
            [75, 25],
            [75, 75],
            [25, 75],
          ],
        ],
      ],
    });
    expect(m.area).toBe(7500);
    expect(m.length).toBe(600);
  });
});
