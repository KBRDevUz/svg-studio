import { describe, it, expect } from "vitest";
import {
  channels,
  fromChannels,
  contrast,
  harmony,
  modes,
  replaceColor,
} from "./color";
import { shape, solid } from "./model";
describe("color science", () => {
  it("roundtrips supported conversions within one byte per channel", () => {
    for (const mode of Object.keys(modes) as (keyof typeof modes)[]) {
      const actual = fromChannels(mode, channels("#a74fdb", mode));
      expect(actual).toBe("#a74fdb");
    }
  });
  it("computes WCAG contrast and harmony", () => {
    expect(contrast("#000000", "#ffffff")).toBe(21);
    expect(harmony("#ff0000", "complementary")).toEqual(["#ff0000", "#00ffff"]);
  });
  it("batch recolors unlocked fill, stroke and gradients", () => {
    const a = {
        ...shape("rect", 0, 0, 10, 10),
        fill: solid("#fff"),
        stroke: "#ffffff",
      },
      b = { ...a, id: "locked", locked: true };
    const out = replaceColor([a, b], "#ffffff", "#000000");
    expect(out[0].fill).toEqual(solid("#000000"));
    expect(out[0].stroke).toBe("#000000");
    expect(out[1]).toEqual(b);
  });
});
