import { it, expect } from "vitest";
import {
  builtinProofs,
  parseIcc,
  proofColor,
  proofPixels,
  evalCurve,
  invertCurve,
  SRGB_D50,
  matrixProfile,
} from "./icc";
function fixture() {
  const bytes = new Uint8Array(340),
    v = new DataView(bytes.buffer);
  const sig = (i: number, s: string) =>
    bytes.set(
      [...s].map((x) => x.charCodeAt(0)),
      i,
    );
  v.setUint32(0, bytes.length);
  bytes[8] = 4;
  sig(16, "RGB ");
  sig(20, "XYZ ");
  sig(36, "acsp");
  v.setUint32(128, 6);
  for (let i = 0; i < 3; i++) {
    const p = 204 + i * 20,
      at = 132 + i * 12;
    sig(at, "rgb"[i] + "XYZ");
    v.setUint32(at + 4, p);
    v.setUint32(at + 8, 20);
    sig(p, "XYZ ");
    for (let j = 0; j < 3; j++)
      v.setInt32(p + 8 + j * 4, Math.round(SRGB_D50[j][i] * 65536));
  }
  for (let i = 0; i < 3; i++) {
    const p = 264 + i * 24,
      at = 168 + i * 12;
    sig(at, "rgb"[i] + "TRC");
    v.setUint32(at + 4, p);
    v.setUint32(at + 8, 14);
    sig(p, "curv");
    v.setUint32(p + 8, 1);
    v.setUint16(p + 12, 563);
  }
  return bytes;
}
it("validates RGB matrix/TRC profiles and roundtrips in-gamut sRGB", () => {
  const p = parseIcc(fixture(), "Fixture");
  expect(p.name).toBe("Fixture");
  expect(p.curves[0]).toEqual({ kind: "gamma", gamma: 563 / 256 });
  expect(proofColor(p, "#3366cc").color).toBe("#3366cc");
  expect(proofColor(builtinProofs.srgb, "#f02c75").color).toBe("#f02c75");
  expect(proofColor(p, "#3366cc").device?.[0]).toBeGreaterThan(0);
  const curve = {
    kind: "param" as const,
    type: 4,
    values: [2.4, 1 / 1.055, 0.055 / 1.055, 1 / 12.92, 0.04045, 0, 0],
  };
  expect(invertCurve(curve, evalCurve(curve, 0.44))).toBeCloseTo(0.44, 5);
});
it("rejects malformed, non-RGB and out-of-range tag profiles", () => {
  const bad = fixture();
  new DataView(bad.buffer).setUint32(136, 900);
  expect(() => parseIcc(bad)).toThrow(/bounds/);
  const cmyk = fixture();
  cmyk.set([67, 77, 89, 75], 16);
  expect(() => parseIcc(cmyk)).toThrow(/RGB/);
  const singular = fixture();
  singular.fill(0, 212, 224);
  expect(() => parseIcc(singular)).toThrow(/Singular/);
});
it("marks out-of-gamut pixels without changing alpha or transparent pixels", () => {
  const narrow = matrixProfile("Narrow", [
    [0.37, 0.38, 0.214],
    [0.25, 0.62, 0.13],
    [0.04, 0.12, 0.665],
  ]);
  const pixels = new Uint8ClampedArray([
    255, 0, 0, 127, 20, 40, 60, 0, 128, 128, 128, 255,
  ]);
  const out = proofPixels(narrow, pixels, true);
  expect(out.visible).toBe(2);
  expect(out.outOfGamut).toBeGreaterThan(0);
  expect([...pixels.slice(0, 4)]).toEqual([255, 55, 160, 127]);
  expect([...pixels.slice(4, 8)]).toEqual([20, 40, 60, 0]);
});
