import { describe, it, expect } from "vitest";
import { brushPresets, makeBrushStroke, regenerateBrush } from "./brush";
import { isBrushConfig, isBrushStroke } from "./brushTypes";
import { newDocument, replaceObjects, parseDocument } from "./model";
const samples = [
  { x: 20, y: 30, pressure: 0.3, tilt: 10 },
  { x: 60, y: 44, pressure: 1, tilt: 30 },
  { x: 100, y: 20, pressure: 0.7, tilt: -5 },
];
describe("brush engine", () => {
  it("ships 48 distinct valid parameterized presets", () => {
    expect(brushPresets).toHaveLength(48);
    expect(brushPresets.every(isBrushConfig)).toBe(true);
    const geometry = brushPresets.map(
      (p) => makeBrushStroke(samples, p, "#123456", 42).d,
    );
    expect(new Set(geometry).size).toBeGreaterThan(40);
  });
  it("makes deterministic pressure-aware vector geometry and retains metadata", () => {
    const s = makeBrushStroke(samples, brushPresets[5], "#abcdef", 12);
    expect(s.d).toBe(
      makeBrushStroke(samples, brushPresets[5], "#abcdef", 12).d,
    );
    expect(isBrushStroke(s.brush)).toBe(true);
    const d = parseDocument(JSON.stringify(replaceObjects(newDocument(), [s])));
    expect(d.boards[0].objects[0].brush).toEqual(s.brush);
    const next = regenerateBrush(s, { ...s.brush!.config, size: 40 });
    expect(next.id).toBe(s.id);
    expect(next.d).not.toBe(s.d);
  });
});
