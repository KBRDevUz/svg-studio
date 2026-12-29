import { describe, it, expect } from "vitest";
import { shape, replaceObjects, newDocument, parseDocument } from "./model";
import {
  booleanShapes,
  arrange,
  groupSelection,
  ungroupSelection,
  groupMembers,
  toRegions,
  bounds,
} from "./geometry";
describe("geometry operations", () => {
  it("intersects rectangles with actual geometry", () => {
    const a = shape("rect", 0, 0, 100, 100),
      b = shape("rect", 50, 25, 100, 100),
      s = booleanShapes([a, b], "intersect")!;
    expect(s.x).toBeCloseTo(50);
    expect(s.y).toBeCloseTo(25);
    expect(s.w).toBeCloseTo(50);
    expect(s.h).toBeCloseTo(75);
  });
  it("creates hole with compound path and survives save round trip", () => {
    const a = shape("rect", 0, 0, 100, 100),
      b = shape("rect", 25, 25, 50, 50),
      s = booleanShapes([a, b], "subtract")!;
    expect(s.regions![0]).toHaveLength(2);
    expect(
      parseDocument(JSON.stringify(replaceObjects(newDocument(), [s])))
        .boards[0].objects[0].regions,
    ).toEqual(s.regions);
  });
  it("handles chained operations and disjoint regions", () => {
    const a = shape("rect", 0, 0, 20, 20),
      b = shape("rect", 50, 0, 20, 20),
      s = booleanShapes([a, b], "union")!;
    expect(s.regions).toHaveLength(2);
    expect(
      booleanShapes([s, shape("rect", 0, 0, 10, 10)], "intersect")?.w,
    ).toBeCloseTo(10);
  });
  it("aligns rotated bounds, groups and ungroups", () => {
    const a = { ...shape("rect", 10, 20, 40, 60), rotation: 30 },
      b = shape("rect", 100, 80, 20, 30);
    const ids = [a.id, b.id];
    const aligned = arrange([a, b], ids, "left");
    expect(bounds(aligned[0]).left).toBeCloseTo(bounds(aligned[1]).left);
    const group = groupSelection(aligned, ids);
    expect(groupMembers(group, group[0])).toEqual(ids);
    expect(ungroupSelection(group, ids)[0].groupPath).toEqual([]);
  });
});
