import { describe, it, expect } from "vitest";
import { shape, pathFromPoints, pathData } from "./model";
import {
  toEditablePath,
  insertNode,
  reversePath,
  splitPath,
  joinPaths,
  parametric,
} from "./pathEditing";
describe("node operations", () => {
  it("converts ellipses to cubic geometry preserving bounds", () => {
    const p = toEditablePath(shape("ellipse", 0, 0, 200, 100));
    expect(p.points).toHaveLength(4);
    expect(pathData(p)).toContain("C");
    const n = insertNode(p, 0);
    expect(n.points).toHaveLength(5);
    expect(n.w).toBe(200);
  });
  it("splits, reverses and joins open node paths", () => {
    const p = pathFromPoints([
      { x: 0, y: 0 },
      { x: 10, y: 10 },
      { x: 20, y: 0 },
    ]);
    const [a, b] = splitPath(p, 1);
    expect(a.points).toHaveLength(2);
    expect(b.points).toHaveLength(2);
    expect(reversePath(a).points[0]).toEqual(a.points[1]);
    expect(joinPaths(a, b).points.length).toBe(4);
  });
  it("creates parametric ring with a hole", () => {
    const r = parametric("ring", 0, 0, 100, 80);
    expect(r.regions![0]).toHaveLength(2);
    expect(pathData(r)).toContain("Z");
  });
});
