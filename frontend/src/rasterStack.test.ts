import { it, expect } from "vitest";
import { RasterLayerStack, validateRasterStack } from "./rasterStack";
it("composites, reorders, hides, merges and chronologically undoes across layers", () => {
  const s = new RasterLayerStack(8, 8);
  const base = s.activeLayer;
  s.active.surface.begin();
  s.active.surface.fill({ x: 0, y: 0 }, [255, 0, 0, 255], 0);
  expect(s.commitStroke()).toBe(true);
  s.add("Blue");
  const top = s.activeLayer;
  s.active.surface.begin();
  s.active.surface.fill({ x: 0, y: 0 }, [0, 0, 255, 255], 0);
  s.commitStroke();
  s.patch(top, { opacity: 0.5 });
  s.refresh();
  expect([...s.pixels.slice(0, 4)]).toEqual([128, 0, 128, 255]);
  s.patch(top, { blend: "multiply" });
  s.refresh();
  expect([...s.pixels.slice(0, 4)]).toEqual([128, 0, 0, 255]);
  s.undo();
  s.undo();
  s.refresh();
  expect([...s.pixels.slice(0, 4)]).toEqual([0, 0, 255, 255]);
  s.patch(top, { visible: false });
  s.refresh();
  expect([...s.pixels.slice(0, 4)]).toEqual([255, 0, 0, 255]);
  s.undo();
  s.reorder(-1);
  s.refresh();
  expect([...s.pixels.slice(0, 4)]).toEqual([255, 0, 0, 255]);
  s.undo();
  s.mergeDown();
  s.refresh();
  expect(s.layers).toHaveLength(1);
  expect(s.activeLayer).toBe(base);
  s.undo();
  expect(s.activeLayer).toBe(top);
  expect(s.layers).toHaveLength(2);
  s.redo();
  expect(s.layers).toHaveLength(1);
});
it("enforces layer and metadata budgets", () => {
  const s = new RasterLayerStack(1536, 1536);
  while (s.canAdd) s.add();
  expect(s.layers.length).toBe(5);
  expect(() => s.add()).toThrow();
  expect(
    validateRasterStack({
      version: 1,
      width: 2,
      height: 2,
      activeLayer: "x",
      layers: [],
    }),
  ).toBe(false);
});
