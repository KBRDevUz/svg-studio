import { describe, it, expect } from "vitest";
import { GifEncoder, gifLzw } from "./gifEncoder";
import { gifTiming } from "./animationExport";
import { retimeTracks, cloneAnimationTracks } from "./timelineOps";
import { ease, reverseEasing } from "./easing";
import { sampleKeys } from "./timelineMath";
import {
  newDocument,
  shape,
  setKey,
  replaceObjects,
  updateKey,
  interpolated,
  parseDocument,
  type Track,
} from "./model";

// Independent GIF LZW decoder, including KwKwK, code-width changes and table resets.
function decompress(bytes: Uint8Array): Uint8Array {
  let pos = 0,
    width = 9,
    next = 258,
    previous: number[] | undefined;
  const table = new Map<number, number[]>(),
    out: number[] = [];
  const reset = () => {
    table.clear();
    for (let i = 0; i < 256; i++) table.set(i, [i]);
    width = 9;
    next = 258;
    previous = undefined;
  };
  reset();
  while (pos + width <= bytes.length * 8) {
    let code = 0;
    for (let b = 0; b < width; b++, pos++)
      code |= ((bytes[pos >> 3] >> (pos & 7)) & 1) << b;
    if (code === 256) {
      reset();
      continue;
    }
    if (code === 257) return Uint8Array.from(out);
    const entry =
      table.get(code) ??
      (code === next && previous ? [...previous, previous[0]] : undefined);
    if (!entry) throw Error("Invalid LZW code " + code + " at bit " + pos);
    out.push(...entry);
    if (previous && next < 4096) {
      table.set(next++, [...previous, entry[0]]);
      if (next === 1 << width && width < 12) width++;
    }
    previous = entry;
  }
  throw Error("Missing GIF LZW end");
}
describe("advanced motion", () => {
  it("reverses custom easing exactly, including step semantics", () => {
    const c: [number, number, number, number] = [0.3, -0.4, 0.6, 1.7];
    const reversed = reverseEasing("custom", c);
    for (const t of [0.01, 0.2, 0.5, 0.8, 0.99])
      expect(ease(t, reversed.easing, reversed.bezier)).toBeCloseTo(
        1 - ease(1 - t, "custom", c),
        5,
      );
    expect(reverseEasing("hold").easing).toBe("hold-start");
    expect(ease(0.001, "hold-start")).toBe(1);
  });
  it("re-times all tracks proportionately, reverses slopes and prevents key collisions", () => {
    const tracks: Track[] = [
      {
        objectId: "a",
        property: "x",
        keys: [
          { time: 0, value: 0, easing: "ease-in" },
          { time: 2, value: 100 },
        ],
      },
      {
        objectId: "a",
        property: "y",
        keys: [
          { time: 1, value: 10, easing: "hold" },
          { time: 2, value: 20 },
        ],
      },
    ];
    const reordered = retimeTracks(tracks, 2, 6, 30, 8, true);
    expect(reordered[0].keys.map((k) => k.time)).toEqual([2, 6]);
    expect(reordered[1].keys.map((k) => k.time)).toEqual([2, 4]);
    expect(sampleKeys(reordered[0].keys, 3)).toBeCloseTo(
      sampleKeys(tracks[0].keys, 1.5)!,
      5,
    );
    expect(sampleKeys(reordered[1].keys, 2.01)).toBe(10);
    expect(() => retimeTracks(tracks, 2, 2.001, 30, 8, false)).toThrow(
      "same frame",
    );
  });
  it("accepts overshoot curves while constraining physical properties", () => {
    const s = shape("rect", 0, 0, 10, 10);
    let d = replaceObjects(newDocument(), [s]);
    d = setKey(d, { ...s, opacity: 0 }, "opacity", 0);
    d = setKey(d, { ...s, opacity: 1 }, "opacity", 1);
    d = updateKey(d, s.id, "opacity", 0, {
      time: 0,
      value: 0,
      easing: "custom",
      bezier: [0.1, 2, 0.4, 2],
    });
    const restored = parseDocument(JSON.stringify(d));
    expect(ease(0.5, "custom", [0.1, 2, 0.4, 2])).toBeGreaterThan(1);
    expect(interpolated(s, restored.tracks, 0.5).opacity).toBe(1);
    const invalid = structuredClone(d);
    invalid.tracks[0].keys[0].bezier = [-1, 0, 1, 1];
    expect(() => parseDocument(JSON.stringify(invalid))).toThrow(
      "Invalid animation track",
    );
  });
  it("preserves exact imported sub-frame keys and translates copied position animation", () => {
    const s = shape("rect", 10, 20, 10, 10),
      copy = { ...s, id: "copy", x: 28, y: 38 };
    const track: Track = {
      objectId: s.id,
      property: "x",
      keys: [
        { time: 0.013, value: 10, easing: "custom", bezier: [0.3, 0, 0.6, 1] },
        { time: 1.007, value: 80 },
      ],
    };
    const d = { ...replaceObjects(newDocument(), [s]), tracks: [track] };
    const updated = updateKey(d, s.id, "x", 0.013, {
      ...track.keys[0],
      value: 15,
    });
    expect(updated.tracks[0].keys[0].time).toBe(0.013);
    const copied = cloneAnimationTracks(updated.tracks, [s], [copy]);
    expect(copied[0].objectId).toBe("copy");
    expect(copied[0].keys.map((k) => [k.time, k.value])).toEqual([
      [0.013, 33],
      [1.007, 98],
    ]);
    expect(copied[0].keys[0].bezier).not.toBe(track.keys[0].bezier);
  });
  it("round-trips LZW variable code widths and resets on noisy and repetitive data", () => {
    let rng = 1234567;
    const noise = Uint8Array.from({ length: 40000 }, () => {
      rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
      return rng >>> 24;
    });
    const repetitive = Uint8Array.from({ length: 20000 }, (_, i) => i % 7);
    for (const data of [new Uint8Array(), Uint8Array.of(1), noise, repetitive])
      expect(decompress(gifLzw(data))).toEqual(data);
    expect(gifLzw(repetitive).length).toBeLessThan(2000);
  });
  it("writes real GIF89a frames, transparency and loop extension", async () => {
    const enc = new GifEncoder(2, 1, true);
    enc.addFrame(Uint8ClampedArray.from([255, 0, 0, 255, 0, 0, 0, 0]), 5);
    enc.addFrame(Uint8ClampedArray.from([0, 0, 255, 255, 255, 0, 0, 255]), 7);
    const bytes = new Uint8Array(await enc.finish().arrayBuffer());
    expect(new TextDecoder().decode(bytes.slice(0, 6))).toBe("GIF89a");
    expect(new TextDecoder().decode(bytes)).toContain("NETSCAPE2.0");
    expect(bytes[bytes.length - 1]).toBe(0x3b);
    const timing = gifTiming(1, 30);
    expect(timing.total).toBe(30);
    expect(
      Array.from({ length: timing.total }, (_, i) => timing.delay(i)).reduce(
        (a, b) => a + b,
        0,
      ),
    ).toBe(100);
    expect(gifTiming(1, 120).total).toBe(50);
  });
});
