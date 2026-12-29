import { describe, it, expect } from "vitest";
import {
  adaptiveGrid,
  contourComponents,
  ringArea,
  roundedRing,
  traceArtwork,
  defaultTrace,
  simplifyRing,
} from "./vectorTrace";
import { traceInWorker } from "./traceClient";
import { type Pixels } from "./rasterImport";
import {
  activeBoard,
  newDocument,
  replaceObjects,
  parseDocument,
  resize,
  shape,
  interpolated,
  pathData,
  type Track,
} from "./model";
import { parseSvgPath } from "./svgPath";
import { toRegions } from "./geometry";
import { animatedSvg } from "./animationExport";
import { GifEncoder } from "./gifEncoder";
import { decodeGif } from "./gifDecoder";
import { gifProject } from "./RasterImportStudio";
import { effectiveRepeats, playbackSample } from "./timelineMath";
import { copyKeyGroup, pasteKeyGroup } from "./timelineOps";
import {
  findSvgSpans,
  rebaseSvgSpan,
  replaceSvgSpan,
  relativeSourcePath,
} from "./sourceTools";
import { rememberDraft, restoreDraft } from "./sourceDrafts";
function raster(
  rows: string[],
  colors: Record<string, number[]> = {
    x: [181, 61, 43, 255],
    ".": [0, 0, 0, 0],
  },
): Pixels {
  return {
    width: rows[0].length,
    height: rows.length,
    data: Uint8ClampedArray.from(
      rows.flatMap((row) => [...row].flatMap((c) => colors[c])),
    ),
  };
}
describe("Adaptive trace topology", () => {
  it("retains an exact outside boundary and a transparent hole", () => {
    const p = raster(["xxxxx", "x...x", "x...x", "x...x", "xxxxx"]);
    const grid = adaptiveGrid(p, {
      ...defaultTrace,
      colors: 4,
      resolution: 64,
    });
    expect(grid.palette).toEqual(["#b53d2b"]);
    const components = contourComponents(grid);
    expect(components).toHaveLength(1);
    expect(components[0].pixels).toBe(16);
    expect(
      components[0].rings.map((r) => ringArea(r)).sort((a, b) => a - b),
    ).toEqual([-9, 25]);
    const shapes = traceArtwork(p, "ring", 100, 100, {
      ...defaultTrace,
      mode: "contour",
    });
    expect(shapes).toHaveLength(1);
    expect(shapes[0].evenOdd).toBe(true);
    expect(parseSvgPath(shapes[0].d)).toHaveLength(2);
    expect(toRegions(shapes[0])[0]).toHaveLength(2);
  });
  it("does not stitch diagonal pixels into a single self-intersecting ring", () => {
    const p = raster(["x.", ".x"]);
    const components = contourComponents(adaptiveGrid(p, defaultTrace));
    expect(components).toHaveLength(2);
    expect(components.map((c) => ringArea(c.rings[0]))).toEqual([1, 1]);
  });
  it("conserves filled pixel area across deterministic mixed masks and pinched boundaries", () => {
    let seed = 1729;
    for (let trial = 0; trial < 100; trial++) {
      const rows = Array.from({ length: 12 }, () =>
        Array.from({ length: 12 }, () => {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          return seed & 0x80000000 ? "x" : ".";
        }).join(""),
      );
      const count = rows.join("").split("x").length - 1;
      const components = contourComponents(
        adaptiveGrid(raster(rows), defaultTrace),
      );
      expect(components.reduce((n, c) => n + c.pixels, 0)).toBe(count);
      expect(
        components.reduce(
          (n, c) => n + c.rings.reduce((area, r) => area + ringArea(r), 0),
          0,
        ),
      ).toBe(count);
    }
  });
  it("preserves source colors via adaptive averages and handles alpha/speckles", () => {
    const p = raster(["xx.", "..q"], {
      x: [123, 45, 67, 255],
      q: [2, 240, 3, 255],
      ".": [0, 0, 0, 0],
    });
    const result = traceArtwork(p, "art", 20, 20, {
      ...defaultTrace,
      colors: 2,
      speckle: 2,
    });
    expect(result).toHaveLength(1);
    expect(result[0].fill).toEqual({ kind: "solid", color: "#7b2d43" });
    expect(
      traceArtwork(p, "art", 20, 20, {
        ...defaultTrace,
        alpha: 255,
        speckle: 10,
      }),
    ).toEqual([]);
  });
  it("produces local Bézier handles and keeps resizing geometry rather than only the frame", () => {
    const p = raster(["xxxx", "xxxx", "xxxx", "xxxx"]);
    const [s] = traceArtwork(p, "shape", 100, 100, {
      ...defaultTrace,
      mode: "smooth",
      smoothness: 0.8,
    });
    expect(
      s.points.some((v) => v.inX !== undefined || v.outX !== undefined),
    ).toBe(true);
    expect(pathData(s)).toContain("C");
    const n = resize(s, s.w * 3, s.h * 2);
    expect(n.points[0].x).toBeCloseTo(s.points[0].x * 3);
    const donut = traceArtwork(
      raster(["xxxxx", "x...x", "x...x", "x...x", "xxxxx"]),
      "donut",
      100,
      100,
      defaultTrace,
    )[0];
    const bigger = resize(donut, donut.w * 2, donut.h * 3);
    const original = parseSvgPath(donut.d),
      updated = parseSvgPath(bigger.d);
    expect(updated[0].points[0].x).toBeCloseTo(original[0].points[0].x * 2);
    expect(updated[1].points[0].y).toBeCloseTo(original[1].points[0].y * 3);
    expect(
      parseDocument(JSON.stringify(replaceObjects(newDocument(), [bigger])))
        .boards[0].objects[0].d,
    ).toBe(bigger.d);
  });
  it("keeps ring orientation and bounded curves", () => {
    const ring = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 3, y: 0 },
      { x: 3, y: 3 },
      { x: 0, y: 3 },
    ];
    const out = simplifyRing(ring, 0.6);
    expect(ringArea(out)).toBe(9);
    expect(out.length).toBe(4);
    expect(
      roundedRing(out, 0.8).every(
        (p) => p.x >= 0 && p.y >= 0 && p.x <= 3 && p.y <= 3,
      ),
    ).toBe(true);
  });
  it("cancellation rejects before starting a trace; workerless test route returns a valid result", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      traceInWorker(
        raster(["x"]),
        "test",
        10,
        10,
        defaultTrace,
        controller.signal,
      ),
    ).rejects.toThrow(/cancel/i);
    const result = await traceInWorker(
      raster(["xx"]),
      "test",
      10,
      10,
      defaultTrace,
    );
    expect(result).toHaveLength(1);
  });
});
describe("Motion repeat and key clipboard", () => {
  it("preserves finite GIF repeat metadata through decode, editable project and SVG export", async () => {
    const g = new GifEncoder(2, 1, 4);
    g.addFrame(Uint8ClampedArray.from([255, 0, 0, 255, 0, 0, 0, 0]), 10);
    g.addFrame(Uint8ClampedArray.from([0, 0, 0, 0, 0, 255, 0, 255]), 10);
    const decoded = decodeGif(new Uint8Array(await g.finish().arrayBuffer()));
    expect(decoded.loop).toBe(3);
    const doc = gifProject(decoded, "finite.gif", true);
    expect(doc.repeatCount).toBe(4);
    expect(parseDocument(JSON.stringify(doc)).repeatCount).toBe(4);
    expect(animatedSvg(doc).markup).toContain('repeatCount="4"');
    expect(animatedSvg(doc, { loop: false }).markup).toContain(
      'repeatCount="1"',
    );
    expect(() =>
      parseDocument(JSON.stringify({ ...doc, repeatCount: -1 })),
    ).toThrow(/repeat/i);
    expect(effectiveRepeats(1, true)).toBe(0);
  });
  it("uses exact endpoints, finite cycles and ping-pong without accumulating timer drift", () => {
    expect(playbackSample(0, 2.25, 0, 2, 20, "forward", 2)).toEqual({
      time: 0.25,
      done: false,
      cycle: 2,
    });
    expect(playbackSample(0, 4, 0, 2, 20, "forward", 2)).toEqual({
      time: 2,
      done: true,
      cycle: 2,
    });
    expect(playbackSample(2, 2, 0, 2, 20, "reverse", 2)).toEqual({
      time: 2,
      done: false,
      cycle: 2,
    });
    expect(playbackSample(0, 2.5, 0, 2, 20, "pingpong", 1)).toEqual({
      time: 1.5,
      done: false,
      cycle: 1,
    });
    expect(playbackSample(0, 4, 0, 2, 20, "pingpong", 1)).toEqual({
      time: 0,
      done: true,
      cycle: 1,
    });
  });
  it("copies relative timing and pastes to selected targets atomically", () => {
    const a = shape("rect", 0, 0, 30, 30),
      b = shape("rect", 0, 0, 30, 30);
    const track: Track = {
      objectId: a.id,
      property: "x",
      keys: [
        { time: 1, value: 20, easing: "hold" },
        { time: 1.5, value: 40 },
      ],
    };
    const clip = copyKeyGroup(
      [track],
      track.keys.map((k) => ({ objectId: a.id, property: "x", time: k.time })),
    );
    expect(clip[0].keys.map((k) => k.time)).toEqual([0, 0.5]);
    const result = pasteKeyGroup([track], clip, [a, b], 2, 20, 5, [b.id]);
    expect(result.tracks[1].keys.map((k) => k.time)).toEqual([2, 2.5]);
    expect(result.addresses.length).toBe(2);
    expect(() => pasteKeyGroup([track], clip, [a, b], 1, 20, 5)).toThrow(
      /collision/i,
    );
    expect(() =>
      pasteKeyGroup([track], clip, [a, { ...b, locked: true }], 2, 20, 5, [
        b.id,
      ]),
    ).toThrow(/locked/i);
    expect(track.keys.length).toBe(2);
  });
});
describe("Source workspace", () => {
  it("rebases only uniquely unchanged SVG spans", () => {
    const raw = "prefix<svg><rect/></svg>suffix",
      span = findSvgSpans(raw)[0];
    const moved = "new " + raw;
    expect(replaceSvgSpan(moved, rebaseSvgSpan(moved, span), "<svg/>")).toBe(
      "new prefix<svg/>suffix",
    );
    expect(() => rebaseSvgSpan("changed " + raw + raw, span)).toThrow(
      /ambiguous/i,
    );
    expect(() => rebaseSvgSpan(raw.replace("rect", "circle"), span)).toThrow(
      /changed/i,
    );
  });
  it("retains unsaved source draft and original conflict baseline", () => {
    const drafts = rememberDraft([], {
      key: "a",
      name: "index.html",
      source: "new",
      original: "old",
    });
    expect(restoreDraft(drafts, "a", "old")).toEqual({
      source: "new",
      original: "old",
      conflict: false,
    });
    expect(restoreDraft(drafts, "a", "different")).toEqual({
      source: "new",
      original: "old",
      conflict: true,
    });
    expect(
      rememberDraft(drafts, {
        key: "a",
        name: "index.html",
        source: "old",
        original: "old",
      }),
    ).toEqual([]);
  });
  it("resolves local stylesheet paths only within folder-relative inventory", () => {
    expect(relativeSourcePath("pages/index.html", "../css/main.css?v=1")).toBe(
      "css/main.css",
    );
    expect(
      relativeSourcePath("index.html", "https://example.com/style.css"),
    ).toBeNull();
    expect(relativeSourcePath("index.html", "../outside.css")).toBeNull();
    expect(relativeSourcePath("index.html", "%2Fetc/style.css")).toBeNull();
    expect(relativeSourcePath("pages/index.html", "./style.css")).toBe(
      "pages/style.css",
    );
  });
});
