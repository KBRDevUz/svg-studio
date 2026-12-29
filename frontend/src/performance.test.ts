import { it, expect } from "vitest";
import { SceneIndex } from "./renderCanvas";
import { shape } from "./model";
it("culls 10,000 shapes including explicit Bézier geometry without dropping intersecting objects", () => {
  const shapes = Array.from({ length: 10000 }, (_, i) => ({
    ...shape("rect", (i % 100) * 100, Math.floor(i / 100) * 100, 30, 30),
    id: String(i),
  }));
  shapes.push({
    ...shape("path", 3000, 3000, 100, 100),
    id: "raw",
    d: "M0 0 C-400 -60 20 20 100 100",
  });
  const start = performance.now(),
    index = new SceneIndex(shapes),
    build = performance.now() - start;
  let queried = 0;
  const t = performance.now();
  for (let i = 0; i < 100; i++) {
    const x = (i % 10) * 900,
      y = Math.floor(i / 10) * 900,
      box = { left: x, top: y, right: x + 500, bottom: y + 500 };
    const got = new Set(index.query(box).map((s) => s.id));
    queried += got.size;
    for (const s of shapes.slice(0, -1))
      if (
        s.x <= box.right &&
        s.x + s.w >= box.left &&
        s.y <= box.bottom &&
        s.y + s.h >= box.top
      )
        expect(got.has(s.id)).toBe(true);
  }
  expect(
    index
      .query({ left: 2630, top: 2940, right: 2680, bottom: 2980 })
      .some((s) => s.id === "raw"),
  ).toBe(true);
  expect(queried / 100).toBeLessThan(90);
  console.log(
    "SceneIndex 10k objects: build " +
      build.toFixed(1) +
      "ms; 100 queries + brute reference " +
      (performance.now() - t).toFixed(1) +
      "ms; avg candidates " +
      (queried / 100).toFixed(1),
  );
});
