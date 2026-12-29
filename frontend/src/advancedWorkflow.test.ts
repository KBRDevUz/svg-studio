import { describe, expect, it } from "vitest";
import {
  adjustPixels,
  defaults,
  tracePixels,
  vectorShapes,
  type Pixels,
} from "./rasterImport";
import { GifEncoder, gifLzw } from "./gifEncoder";
import { decodeGif, decodeGifLzw } from "./gifDecoder";
import { gifProject } from "./RasterImportStudio";
import {
  newDocument,
  shape,
  replaceObjects,
  parseDocument,
  activeBoard,
  type Track,
} from "./model";
import { animatedSvg, frameDocument } from "./animationExport";
import { svgMarkup } from "./format";
import { findSvgSpans, replaceSvgSpan, withSvgScript } from "./sourceTools";
import { reorderLayers } from "./layerDrag";
import { editKeyGroup } from "./timelineOps";
import { effectPresets } from "./effects";
import { effectsMarkup } from "./renderStyle";

const pixels = (width: number, height: number, rgba: number[]): Pixels => ({
  width,
  height,
  data: Uint8ClampedArray.from(rgba),
});
describe("Image import, crop and vector trace", () => {
  it("crops to valid dimensions and removes a chosen color without touching nearby source pixels", () => {
    const p = pixels(
      3,
      2,
      [
        255, 0, 0, 255, 250, 4, 0, 255, 0, 255, 0, 255, 255, 255, 255, 255, 1,
        2, 3, 128, 0, 0, 255, 255,
      ],
    );
    const out = adjustPixels(p, {
      ...defaults(p),
      crop: { x: 1, y: 0, w: 20, h: 2 },
      removeColor: "#ff0000",
      tolerance: 7,
    });
    expect([out.width, out.height]).toEqual([2, 2]);
    expect([...out.data]).toEqual([
      250, 4, 0, 0, 0, 255, 0, 255, 1, 2, 3, 128, 0, 0, 255, 255,
    ]);
    expect(p.data[7]).toBe(255);
  });
  it("applies invert/grayscale/contrast and retains alpha", () => {
    const p = pixels(1, 1, [200, 50, 0, 123]);
    expect([
      ...adjustPixels(p, { ...defaults(p), effect: "invert" }).data,
    ]).toEqual([55, 205, 255, 123]);
    const g = adjustPixels(p, { ...defaults(p), effect: "grayscale" }).data;
    expect(g[0]).toBe(g[1]);
    expect(g[1]).toBe(g[2]);
    expect(g[3]).toBe(123);
  });
  it("merges adjacent runs, omits transparent pixels, and outputs valid editable vector paths", () => {
    const p = pixels(
      2,
      2,
      [255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255],
    );
    expect([...tracePixels(p).colors.values()]).toEqual([["M0 0h2v2h-2Z"]]);
    const layers = vectorShapes(p, "red", 100, 100, 128, 4);
    expect(layers).toHaveLength(1);
    expect(layers[0].kind).toBe("path");
    expect(layers[0].imageData).toBeUndefined();
    expect(
      parseDocument(JSON.stringify(replaceObjects(newDocument(), layers)))
        .boards[0].objects[0].fill,
    ).toEqual({ kind: "solid", color: "#ff0000" });
    expect(tracePixels(pixels(1, 1, [1, 2, 3, 0])).colors.size).toBe(0);
  });
});
describe("GIF decoding and editable animation", () => {
  it("round-trips a full expanding/resetting dictionary", () => {
    const data = Uint8Array.from(
      { length: 30000 },
      (_, i) => (Math.imul(i + 7, 2654435761) >>> 16) & 255,
    );
    expect(decodeGifLzw(gifLzw(data), 8, data.length)).toEqual(data);
    expect(() =>
      decodeGifLzw(gifLzw(data).slice(0, 4), 8, data.length),
    ).toThrow();
  });
  it("reads frames, local color tables, variable delays, transparency and disposal", async () => {
    const enc = new GifEncoder(2, 1, true);
    enc.addFrame(Uint8ClampedArray.from([255, 0, 0, 255, 0, 0, 0, 0]), 7);
    enc.addFrame(Uint8ClampedArray.from([0, 0, 0, 0, 0, 255, 0, 255]), 13);
    const bytes = new Uint8Array(await enc.finish().arrayBuffer());
    const g = decodeGif(bytes);
    expect(g.loop).toBe(0);
    expect(g.frames.map((f) => f.delay)).toEqual([0.07, 0.13]);
    expect([...g.frames[0].data]).toEqual([255, 0, 0, 255, 0, 0, 0, 0]);
    expect([...g.frames[1].data]).toEqual([0, 0, 0, 0, 0, 255, 0, 255]);
    expect(() => decodeGif(bytes.slice(0, -1))).toThrow();
    const doc = gifProject(g, "demo.gif", true, 16, 2);
    expect(doc.duration).toBe(0.2);
    expect(doc.fps).toBe(100);
    expect(
      activeBoard(frameDocument(doc, 0.069)).objects.map((s) => s.opacity),
    ).toEqual([1, 0]);
    expect(
      activeBoard(frameDocument(doc, 0.07)).objects.map((s) => s.opacity),
    ).toEqual([0, 1]);
    const out = animatedSvg(doc, { loop: false });
    expect(out.markup).toContain('calcMode="discrete"');
    expect(out.markup).toContain('keyTimes="0;0.35;1"');
    expect(out.markup).not.toContain("@keyframes");
    expect(out.markup).not.toContain("data:image");
  });
});
it("decodes GIF interlace and restore-previous partial frames", () => {
  const bytes: number[] = [
    ...new TextEncoder().encode("GIF89a"),
    2,
    0,
    4,
    0,
    0x81,
    0,
    0,
    0,
    0,
    0,
    255,
    0,
    0,
    0,
    255,
    0,
    0,
    0,
    255,
  ];
  function frame(
    x: number,
    y: number,
    w: number,
    h: number,
    disposal: number,
    interlaced: boolean,
    pixels: number[],
  ) {
    bytes.push(
      0x21,
      0xf9,
      4,
      disposal << 2,
      5,
      0,
      0,
      0,
      0x2c,
      x,
      0,
      y,
      0,
      w,
      0,
      h,
      0,
      interlaced ? 64 : 0,
      2,
    );
    const codes = pixels.flatMap((p) => [4, p]);
    codes.push(5);
    let word = 0,
      n = 0;
    const raw: number[] = [];
    for (const c of codes) {
      word |= c << n;
      n += 3;
      while (n >= 8) {
        raw.push(word & 255);
        word >>= 8;
        n -= 8;
      }
    }
    if (n) raw.push(word);
    bytes.push(raw.length, ...raw, 0);
  }
  // Interlaced row order 0,2,1,3; start all red except green row 2.
  frame(0, 0, 2, 4, 1, true, [1, 1, 2, 2, 1, 1, 1, 1]);
  frame(0, 0, 1, 1, 3, false, [3]);
  frame(1, 0, 1, 1, 1, false, [2]);
  bytes.push(0x3b);
  const decoded = decodeGif(Uint8Array.from(bytes));
  expect([...decoded.frames[0].data.slice(16, 20)]).toEqual([0, 255, 0, 255]);
  expect([...decoded.frames[1].data.slice(0, 4)]).toEqual([0, 0, 255, 255]);
  expect([...decoded.frames[2].data.slice(0, 8)]).toEqual([
    255, 0, 0, 255, 0, 255, 0, 255,
  ]);
});
describe("Source plugin and safe export", () => {
  it("finds exact inline SVG ranges while ignoring comments and JS/CSS strings", () => {
    const raw =
      '<!-- <svg/> --><script>const v="<svg/>"</script><div><svg data-x="a>b"><svg/><rect/></svg></div><svg/>';
    const spans = findSvgSpans(raw);
    expect(spans.map((s) => s.markup)).toEqual([
      '<svg data-x="a>b"><svg/><rect/></svg>',
      "<svg/>",
    ]);
    const replaced = replaceSvgSpan(raw, spans[0], "<svg><circle/></svg>");
    expect(replaced).toBe(
      '<!-- <svg/> --><script>const v="<svg/>"</script><div><svg><circle/></svg></div><svg/>',
    );
    expect(() => replaceSvgSpan("x" + raw, spans[0], "<svg/>")).toThrow(
      /changed/i,
    );
  });
  it("keeps stored JavaScript inert in ordinary SVG exports and splits XML CDATA", () => {
    const doc = { ...newDocument(), svgScript: 'const s="]]>";' };
    expect(parseDocument(JSON.stringify(doc)).svgScript).toBe(doc.svgScript);
    expect(svgMarkup(doc)).not.toContain("<script");
    expect(withSvgScript(svgMarkup(doc), doc.svgScript)).toContain(
      "]]]]><![CDATA[>",
    );
    expect(() => withSvgScript("<svg/>", "alert(1)")).toThrow();
    expect(() =>
      parseDocument(JSON.stringify({ ...doc, svgScript: "x".repeat(64001) })),
    ).toThrow(/JavaScript/);
  });
});
describe("Layer and timeline transactions", () => {
  it("reorders siblings with lock and group constraints", () => {
    const a = shape("rect", 0, 0, 10, 10),
      b = shape("rect", 0, 0, 10, 10),
      c = shape("rect", 0, 0, 10, 10);
    expect(reorderLayers([a, b, c], [a.id], c.id, true)).toEqual([b, c, a]);
    const group = { ...b, groupPath: [{ id: "g", name: "Group" }] };
    const items = [a, group, c];
    expect(reorderLayers(items, [a.id], b.id, true)).toBe(items);
    const locked = [{ ...a, locked: true }, b, c];
    expect(reorderLayers(locked, [a.id], b.id, true)).toBe(locked);
  });
  it("batch shifts, duplicates, edits easing, deletes and refuses collisions atomically", () => {
    const t: Track = {
      objectId: "a",
      property: "x",
      keys: [
        { time: 0, value: 1 },
        { time: 1, value: 9 },
      ],
    };
    const pick = [{ objectId: "a", property: "x" as const, time: 0 }];
    expect(editKeyGroup([t], pick, "shift", 0.5, 10, 2)[0].keys[0].time).toBe(
      0.5,
    );
    expect(
      editKeyGroup([t], pick, "duplicate", 0.5, 10, 2)[0].keys.map(
        (k) => k.time,
      ),
    ).toEqual([0, 0.5, 1]);
    expect(editKeyGroup([t], pick, "hold", 0, 10, 2)[0].keys[0].easing).toBe(
      "hold",
    );
    expect(editKeyGroup([t], pick, "delete", 0, 10, 2)[0].keys).toEqual([
      t.keys[1],
    ]);
    expect(() => editKeyGroup([t], pick, "shift", 1, 10, 2)).toThrow(
      /collision/i,
    );
    expect(() => editKeyGroup([t], pick, "shift", -1, 10, 2)).toThrow(/leave/i);
    expect(t.keys[0].time).toBe(0);
  });
  it("validates and exports native vector effects without scripts", () => {
    const s = {
      ...shape("rect", 0, 0, 20, 20),
      appearance: {
        ...effectPresets["Violet glow"],
        colorEffect: "sepia" as const,
      },
    };
    expect(effectsMarkup(s)).toContain("<feColorMatrix");
    expect(effectsMarkup(s)).toContain("<feDropShadow");
    const doc = replaceObjects(newDocument(), [s]);
    expect(parseDocument(JSON.stringify(doc))).toEqual(doc);
    expect(() =>
      parseDocument(
        JSON.stringify(
          replaceObjects(doc, [
            { ...s, appearance: { colorEffect: "unknown" } } as any,
          ]),
        ),
      ),
    ).toThrow(/appearance/i);
  });
});
