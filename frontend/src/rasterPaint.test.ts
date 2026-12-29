import { describe, it, expect } from "vitest";
import {
  RasterSurface,
  RasterBrush,
  pixelColor,
  surfaceSize,
} from "./rasterPaint";
const brush: RasterBrush = {
  tool: "brush",
  color: pixelColor("#ff0000"),
  size: 8,
  opacity: 1,
  hardness: 1,
  flow: 1,
  spacing: 0.1,
  pressure: false,
};
describe("Raster paint engine", () => {
  it("paints interpolated RGBA pixels, erases alpha and restores tile transactions", () => {
    const s = new RasterSurface(128, 96);
    s.begin();
    s.dab({ x: 10, y: 20 }, brush);
    s.stroke({ x: 10, y: 20 }, { x: 100, y: 20 }, brush);
    expect(s.commit()).toBe(true);
    expect(s.sample(65, 20)).toEqual([255, 0, 0, 255]);
    expect(s.sample(65, 40)[3]).toBe(0);
    s.begin();
    s.dab({ x: 65, y: 20 }, { ...brush, tool: "eraser" });
    s.commit();
    expect(s.sample(65, 20)[3]).toBe(0);
    s.undo();
    expect(s.sample(65, 20)).toEqual([255, 0, 0, 255]);
    s.redo();
    expect(s.sample(65, 20)[3]).toBe(0);
    s.undo();
    s.undo();
    expect(s.sample(65, 20)[3]).toBe(0);
  });
  it("flood fills only a contiguous color region and respects selection", () => {
    const s = new RasterSurface(16, 16);
    s.setSelection({ x: 1, y: 1 }, { x: 8, y: 8 });
    s.begin();
    s.fill({ x: 2, y: 2 }, pixelColor("#00ff00"), 0);
    s.commit();
    expect(s.sample(7, 7)).toEqual([0, 255, 0, 255]);
    expect(s.sample(8, 7)[3]).toBe(0);
    s.selection = null;
    s.begin();
    s.fill({ x: 15, y: 15 }, pixelColor("#0000ff"), 0);
    s.commit();
    expect(s.sample(7, 7)).toEqual([0, 255, 0, 255]);
    expect(s.sample(15, 15)).toEqual([0, 0, 255, 255]);
  });
  it("supports clone, gradient, adjustments and cancelling an unfinished stroke", () => {
    const s = new RasterSurface(32, 32);
    s.begin();
    s.gradient(
      { x: 0, y: 0 },
      { x: 31, y: 0 },
      [255, 0, 0, 255],
      [0, 0, 255, 255],
    );
    s.commit();
    expect(s.sample(0, 0)).toEqual([255, 0, 0, 255]);
    expect(s.sample(31, 0)).toEqual([0, 0, 255, 255]);
    s.begin(true);
    s.dab(
      { x: 20, y: 10 },
      {
        ...brush,
        tool: "clone",
        cloneSource: { x: 4, y: 10 },
        cloneStart: { x: 20, y: 10 },
      },
    );
    s.commit();
    expect(s.sample(20, 10)).toEqual(s.sample(4, 10));
    s.begin();
    s.filter("grayscale");
    s.commit();
    const p = s.sample(4, 10);
    expect(p[0]).toBe(p[1]);
    expect(p[1]).toBe(p[2]);
    s.begin();
    s.filter("clear");
    s.cancel();
    expect(s.sample(4, 10)).toEqual(p);
  });
  it("caps working resolution and refuses oversized buffers", () => {
    expect(surfaceSize(4096, 2048)).toEqual({ w: 1536, h: 768 });
    expect(() => new RasterSurface(1600, 100)).toThrow();
  });
});
