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

it("uses nonrectangular selection masks and contiguous magic wand, moves selected pixels with undo", () => {
  const s = new RasterSurface(32, 32);
  s.setEllipseSelection({ x: 2, y: 2 }, { x: 18, y: 18 });
  s.begin();
  s.filter("alpha-lock", [255, 0, 0, 255]);
  s.fill({ x: 10, y: 10 }, [255, 0, 0, 255], 255);
  s.commit();
  expect(s.sample(2, 2)[3]).toBe(0);
  expect(s.sample(10, 10)[3]).toBe(255);
  s.selectColor({ x: 10, y: 10 }, 0);
  s.begin();
  s.moveSelection(10, 0);
  s.commit();
  expect(s.sample(5, 10)[3]).toBe(0);
  expect(s.sample(20, 10)[0]).toBe(255);
  s.undo();
  expect(s.sample(5, 10)[3]).toBe(255);
  s.setLasso([
    { x: 0, y: 0 },
    { x: 24, y: 0 },
    { x: 0, y: 24 },
  ]);
  s.begin();
  s.filter("clear");
  s.commit();
  expect(s.sample(4, 4)[3]).toBe(0);
  expect(s.sample(15, 15)[3]).toBe(255);
});
it("renders shape fills, outlines and angular/radial gradients as actual pixels", () => {
  const s = new RasterSurface(32, 32);
  s.begin();
  s.drawShape(
    { x: 4, y: 4 },
    { x: 20, y: 20 },
    { ...brush, tool: "ellipse-fill" },
  );
  s.commit();
  expect(s.sample(12, 12)[3]).toBe(255);
  expect(s.sample(4, 4)[3]).toBe(0);
  s.begin();
  s.drawShape(
    { x: 3, y: 3 },
    { x: 29, y: 29 },
    { ...brush, tool: "rectangle", size: 2, color: [0, 0, 255, 255] },
  );
  s.commit();
  expect(s.sample(3, 12)[2]).toBe(255);
  expect(s.sample(12, 12)[0]).toBe(255);
  s.begin();
  s.gradient(
    { x: 16, y: 16 },
    { x: 24, y: 16 },
    [255, 0, 0, 255],
    [0, 0, 255, 255],
    1,
    "radial-gradient",
  );
  s.commit();
  expect(s.sample(16, 16)[0]).toBe(255);
  expect(s.sample(24, 16)[2]).toBe(255);
  s.begin();
  s.gradient(
    { x: 16, y: 16 },
    { x: 24, y: 16 },
    [255, 0, 0, 255],
    [0, 0, 255, 255],
    1,
    "angle-gradient",
  );
  s.commit();
  expect(s.sample(24, 16)[0]).toBe(255);
  expect(s.sample(8, 16)[0]).toBeCloseTo(128, 0);
});
it.each([
  "airbrush",
  "marker",
  "chalk",
  "spray",
  "pattern",
  "noise",
  "desaturate",
  "saturate",
  "sponge",
  "contrast",
  "threshold",
  "pixelate",
  "replace",
  "healing",
] as const)("applies %s and reverses all edited pixels", (tool) => {
  const s = new RasterSurface(48, 48);
  s.begin();
  s.gradient(
    { x: 0, y: 0 },
    { x: 48, y: 48 },
    [140, 30, 90, 255],
    [20, 200, 60, 255],
  );
  s.commit();
  const before = s.pixels.slice();
  s.begin(true);
  s.dab(
    { x: 24, y: 24 },
    {
      ...brush,
      tool,
      size: 24,
      cloneSource: { x: 9, y: 9 },
      cloneStart: { x: 24, y: 24 },
      targetColor: s.sample(24, 24),
      tolerance: 255,
    },
  );
  expect(s.commit()).toBe(true);
  expect(s.pixels).not.toEqual(before);
  s.undo();
  expect(s.pixels).toEqual(before);
});

it("simulates wet pigment diffusion, drying and material-aware history", () => {
  const s = new RasterSurface(32, 32);
  s.begin();
  s.dab(
    { x: 16, y: 16 },
    { ...brush, tool: "watercolor", size: 8, water: 0.95, pigmentLoad: 0.9 },
  );
  s.commit();
  const before = s.materialData()!;
  expect(before.some((v, i) => i % 2 === 0 && v > 0)).toBe(true);
  const initial = s.pixels.slice();
  s.begin();
  s.advanceWet(4, 0.1, 1);
  s.commit();
  expect(s.pixels).not.toEqual(initial);
  const wet = s.materialData()!;
  s.begin();
  s.dryPaint();
  s.commit();
  expect(s.materialData()!.every((v, i) => i % 2 === 1 || v === 0)).toBe(true);
  s.undo();
  expect(s.materialData()).toEqual(wet);
  s.undo();
  expect(s.materialData()).toEqual(before);
  s.redo();
  expect(s.materialData()).toEqual(wet);
});

it("uses conservative tilted wet transport with deterministic paper granulation and material undo", () => {
  const s = new RasterSurface(48, 32);
  s.begin();
  s.dab(
    { x: 24, y: 16 },
    { ...brush, tool: "watercolor", size: 10, water: 1, pigmentLoad: 0.9 },
  );
  s.commit();
  const before = s.materialData()!;
  const center = (m: Uint8Array) => {
    let x = 0,
      total = 0;
    for (let y = 0; y < 32; y++)
      for (let i = 0; i < 48; i++) {
        const v = m[(y * 48 + i) * 2];
        x += i * v;
        total += v;
      }
    return { x: x / total, total };
  };
  s.begin();
  s.advanceWet(8, 0, 0.65, { tiltX: 1, granulation: 0.4, paperAbsorption: 0 });
  s.commit();
  const after = s.materialData()!;
  expect(center(after).x).toBeGreaterThan(center(before).x + 0.05);
  expect(
    Math.abs(center(after).total - center(before).total) / center(before).total,
  ).toBeLessThan(0.12);
  s.undo();
  expect(s.materialData()).toEqual(before);
  s.redo();
  expect(s.materialData()).toEqual(after);
});
