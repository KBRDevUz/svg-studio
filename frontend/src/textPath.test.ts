import { it, expect } from "vitest";
import {
  attachTextPath,
  pathLayout,
  sampleTextPath,
  scaledTextPath,
} from "./textPath";
import { shape, solid, newDocument, resize, parseDocument } from "./model";
it("attaches a text layer to a rotated curve, keeps normalized path on resize and supports reverse", () => {
  const text = {
    ...shape("text", 0, 0, 100, 40),
    text: "Live curve",
    fill: solid("#000000"),
  };
  const path = {
    ...shape("path", 30, 40, 100, 80),
    d: "M0 0 C30 60 70 60 100 0",
    rotation: 20,
  };
  const s = attachTextPath(text, path),
    layout = pathLayout(s);
  expect(layout.total).toBeGreaterThan(100);
  const a = sampleTextPath(layout, 0)!;
  const b = sampleTextPath(layout, layout.total)!;
  expect(a.x).toBeLessThan(b.x);
  const reversed = { ...s, textPath: { ...s.textPath!, reverse: true } };
  expect(sampleTextPath(pathLayout(reversed), 0)!.x).toBeCloseTo(b.x);
  expect(pathLayout(resize(s, s.w * 2, s.h * 2)).total).toBeCloseTo(
    layout.total * 2,
    0,
  );
  const doc = newDocument();
  doc.boards[0].objects = [s];
  expect(
    parseDocument(JSON.stringify(doc)).boards[0].objects[0].textPath,
  ).toEqual(s.textPath);
  doc.boards[0].objects = [{ ...s, textPath: { ...s.textPath!, d: "M" } }];
  expect(() => parseDocument(JSON.stringify(doc))).toThrow(/text path/i);
  expect(scaledTextPath(s)).toContain("C");
});
