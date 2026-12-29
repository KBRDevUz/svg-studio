import { expect, it } from "vitest";
import { BitmapCache, imageDimensions, premultiply } from "./bitmapCache";
it("reuses pinned textures, evicts least recent unpinned entries and enforces bytes", () => {
  const destroyed: string[] = [];
  const c = new BitmapCache<string>(16, 2, (v) => destroyed.push(v));
  expect(c.insert("a", "A", 8)).toBe(true);
  expect(c.insert("b", "B", 8)).toBe(true);
  expect(c.pin("a")).toBe("A");
  expect(c.insert("c", "C", 8)).toBe(true);
  expect(destroyed).toEqual(["B"]);
  expect(c.pin("c")).toBe("C");
  expect(c.insert("d", "D", 8)).toBe(false);
  expect(c.stats()).toMatchObject({
    entries: 2,
    bytes: 16,
    uploads: 3,
    evictions: 1,
    hits: 2,
  });
  c.unpin("a");
  expect(c.insert("d", "D2", 8)).toBe(true);
  c.clear();
  expect(destroyed).toEqual(["B", "D", "A", "C", "D2"]);
  expect(c.bytes).toBe(0);
});
it("checks actual PNG header and premultiplies transparent texels", () => {
  expect(
    imageDimensions(
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+W9sAAAAAASUVORK5CYII=",
    ),
  ).toEqual({ w: 1, h: 1 });
  expect([
    ...premultiply(new Uint8ClampedArray([200, 100, 40, 128, 255, 20, 25, 0])),
  ]).toEqual([100, 50, 20, 128, 0, 0, 0, 0]);
});
