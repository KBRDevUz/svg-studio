import { describe, it, expect } from "vitest";
import { readFileSync, writeFileSync } from "node:fs";
import { muxMp4, muxWebm, type VideoTrack } from "./videoMux";
import { videoSchedule, validateVideoOptions } from "./videoExport";
import { newDocument, parseDocument } from "./model";
const raw = JSON.parse(
  readFileSync(
    new URL("../../tests/fixtures/avc-test-pattern.json", import.meta.url),
    "utf8",
  ),
);
const decode = (s: string) => Uint8Array.from(Buffer.from(s, "base64"));
const track: VideoTrack = {
  ...raw,
  description: decode(raw.description),
  samples: raw.samples.map((s: { data: string }) => ({
    ...s,
    data: decode(s.data),
  })),
};
function boxes(data: Uint8Array) {
  const result: { type: string; start: number; size: number }[] = [];
  let p = 0;
  while (p < data.length) {
    const size = new DataView(data.buffer, data.byteOffset + p, 4).getUint32(0);
    if (size < 8 || p + size > data.length) throw Error("Invalid MP4 box");
    result.push({
      type: new TextDecoder().decode(data.slice(p + 4, p + 8)),
      start: p,
      size,
    });
    p += size;
  }
  return result;
}
describe("video containers and timeline schedules", () => {
  it("retains exact microsecond timestamps and the fractional last frame", () => {
    const s = videoSchedule(0.137, 1.176, 29.97);
    expect(s[0]).toEqual({ time: 0.137, timestamp: 0, duration: 33367 });
    expect(s.reduce((n, f) => n + f.duration, 0)).toBe(1039000);
    for (let i = 1; i < s.length; i++)
      expect(s[i].timestamp).toBe(s[i - 1].timestamp + s[i - 1].duration);
    expect(s.at(-1)!.time).toBeLessThan(1.176);
  });
  it("validates render budgets and saved work area", () => {
    const d = { ...newDocument(), workArea: [0.123, 1.23] as [number, number] };
    expect(parseDocument(JSON.stringify(d)).workArea).toEqual(d.workArea);
    expect(() =>
      parseDocument(JSON.stringify({ ...d, workArea: [2, 1] })),
    ).toThrow("work area");
    expect(() =>
      validateVideoOptions(d, {
        format: "webm",
        width: 4096,
        height: 4096,
        fps: 30,
        bitrate: 6e6,
        start: 0,
        end: 1,
        matte: "#ffffff",
      }),
    ).toThrow("dimensions");
  });
  it("muxes actual baseline AVC samples into fast-start MP4 and points stco at mdat", async () => {
    const blob = muxMp4(track),
      data = new Uint8Array(await blob.arrayBuffer()),
      top = boxes(data);
    expect(blob.type).toBe("video/mp4");
    expect(top.map((x) => x.type)).toEqual(["ftyp", "moov", "mdat"]);
    const idx = Buffer.from(data).indexOf(Buffer.from("stco"));
    expect(idx).toBeGreaterThan(0);
    const chunkOffset = new DataView(data.buffer).getUint32(idx + 12);
    expect(chunkOffset).toBe(top[2].start + 8);
    expect(
      data.slice(chunkOffset, chunkOffset + track.samples[0].data.length),
    ).toEqual(track.samples[0].data);
    if (process.env.VERIFY_VIDEO_MUX)
      writeFileSync(process.env.VERIFY_VIDEO_MUX, data);
  });
  it("refuses reordered, gapped, or non-key first samples", () => {
    expect(() =>
      muxMp4({
        ...track,
        samples: [
          { ...track.samples[0], key: false },
          ...track.samples.slice(1),
        ],
      }),
    ).toThrow();
    expect(() =>
      muxMp4({
        ...track,
        samples: [
          track.samples[0],
          { ...track.samples[1], timestamp: 5 },
          ...track.samples.slice(2),
        ],
      }),
    ).toThrow("contiguous");
  });
  it("writes a finite WebM segment with keyframe cues and exact durations", async () => {
    const blob = muxWebm({ ...track, codec: "vp8", description: undefined });
    const data = new Uint8Array(await blob.arrayBuffer());
    expect(blob.type).toBe("video/webm");
    expect([...data.slice(0, 4)]).toEqual([0x1a, 0x45, 0xdf, 0xa3]);
    expect(Buffer.from(data).includes(Buffer.from("V_VP8"))).toBe(true);
    expect(
      Buffer.from(data).includes(Buffer.from([0x1c, 0x53, 0xbb, 0x6b])),
    ).toBe(true);
  });
});
