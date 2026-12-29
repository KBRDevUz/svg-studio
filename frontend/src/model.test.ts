import { describe, it, expect } from "vitest";
import {
  activeBoard,
  newDocument,
  shape,
  parseDocument,
  replaceObjects,
  pathFromPoints,
  resize,
  interpolated,
  setKey,
  solid,
} from "./model";
import { history, commit, undo, redo } from "./history";
import { svgMarkup } from "./format";
describe("editable document", () => {
  it("round trips objects and tracks", () => {
    let d = newDocument();
    const s = shape("rect", 3, 4, 20, 30);
    d = replaceObjects(d, [s]);
    d = setKey(d, s, "x", 0);
    expect(parseDocument(JSON.stringify(d))).toEqual(d);
  });
  it("rejects external fills and malformed documents", () => {
    const d = newDocument(),
      s = shape("rect", 0, 0, 20, 20);
    expect(() =>
      parseDocument(
        JSON.stringify(
          replaceObjects(d, [
            { ...s, fill: solid("url(https://evil.example)") },
          ]),
        ),
      ),
    ).toThrow();
    expect(() => parseDocument('{"version":2}')).toThrow();
  });
  it("resizes local path nodes", () => {
    const s = pathFromPoints([
      { x: 10, y: 10 },
      { x: 20, y: 30 },
    ]);
    expect(resize(s, 20, 10).points).toEqual([
      { x: 0, y: 0 },
      { x: 20, y: 10 },
    ]);
  });
  it("undo and redo invalidates future", () => {
    const a = history(1),
      b = commit(a, 2);
    expect(undo(b).present).toBe(1);
    expect(redo(undo(b)).present).toBe(2);
    expect(commit(undo(b), 3).future).toEqual([]);
  });
  it("samples real keyframes and removes orphan tracks", () => {
    const s = shape("ellipse", 0, 0, 50, 50);
    let d = replaceObjects(newDocument(), [s]);
    d = setKey(d, s, "x", 0);
    d = setKey(d, { ...s, x: 100 }, "x", 2);
    expect(interpolated(s, d.tracks, 1).x).toBe(50);
    expect(replaceObjects(d, []).tracks).toEqual([]);
  });
  it("exports escaped text and gradient stops", () => {
    const s = {
      ...shape("text", 0, 0, 100, 40),
      text: "<script>&",
      fill: {
        kind: "linear" as const,
        angle: 45,
        stops: [
          { offset: 1, color: "#000000" },
          { offset: 0, color: "#ffffff" },
        ],
      },
    };
    const out = svgMarkup(replaceObjects(newDocument(), [s]));
    expect(out).toContain("&lt;script&gt;&amp;");
    expect(out).toContain("linearGradient");
    expect(out).not.toContain("<script>");
  });
});

import { baseRun } from "./richText";
import { clipToRegion, maskRegions } from "./clipping";
it("validates rich UTF-16 ranges and normalized outline clip geometry", () => {
  const s = shape("text", 10, 20, 100, 40);
  s.text = "Hi😀";
  s.textRuns = [{ ...baseRun(s, 2, 4), color: "#112233" }];
  const clipped = clipToRegion(s, maskRegions(shape("rect", 10, 20, 50, 40)));
  const d = replaceObjects(newDocument(), [clipped]);
  expect(parseDocument(JSON.stringify(d))).toEqual(d);
  expect(svgMarkup(d)).toContain("clip-path");
  expect(svgMarkup(d)).toContain("#112233");
  s.textRuns[0].end = 5;
  expect(() => parseDocument(JSON.stringify(replaceObjects(d, [s])))).toThrow(
    /text run/,
  );
});
