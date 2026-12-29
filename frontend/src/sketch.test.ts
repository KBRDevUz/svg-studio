import { describe, it, expect } from "vitest";
import { zipSync, strToU8 } from "fflate";
import { importSketch } from "./sketch";
const json = (data: unknown) => strToU8(JSON.stringify(data));
function fixture() {
  return zipSync({
    "meta.json": json({ appVersion: "100" }),
    "document.json": json({ pages: [{ _ref: "pages/p" }] }),
    "pages/p.json": json({
      _class: "page",
      name: "Page",
      layers: [
        {
          _class: "artboard",
          name: "Board",
          frame: { width: 400, height: 300 },
          layers: [
            {
              _class: "rectangle",
              name: "Editable",
              frame: { x: 10, y: 20, width: 80, height: 60 },
              style: {
                fills: [
                  {
                    isEnabled: true,
                    fillType: 0,
                    color: { red: 1, green: 0, blue: 0 },
                  },
                ],
              },
            },
            {
              _class: "symbolInstance",
              name: "Unknown",
              frame: { width: 20, height: 20 },
            },
          ],
        },
      ],
    }),
  });
}
describe("Sketch compatibility", () => {
  it("reads editable artboards and reports unsupported layers", () => {
    const out = importSketch(fixture(), "example.sketch");
    expect(out.document.name).toBe("example");
    expect(out.document.boards[0].objects[0].name).toBe("Editable");
    expect(out.document.boards[0].objects[0].fill).toEqual({
      kind: "solid",
      color: "#ff0000",
    });
    expect(out.report.imported).toBe(1);
    expect(out.report.unsupported).toBe(1);
  });
  it("rejects ZIP traversal", () =>
    expect(() => importSketch(zipSync({ "../meta.json": json({}) }))).toThrow(
      /Unsafe/,
    ));
});

it("imports outline mask chains and preserves break-mask flags and artboard placement", () => {
  const base = (name: string, x: number, y: number, w: number, h: number) => ({
    _class: "rectangle",
    name,
    frame: { x, y, width: w, height: h },
    style: {
      fills: [
        { fillType: 0, isEnabled: true, color: { red: 1, green: 0, blue: 0 } },
      ],
    },
  });
  const bytes = zipSync({
    "meta.json": json({ version: 146 }),
    "document.json": json({ pages: [{ _ref: "pages/p" }] }),
    "pages/p.json": json({
      _class: "page",
      name: "Design",
      layers: [
        {
          _class: "artboard",
          name: "Mask",
          frame: { x: -70, y: 240, width: 300, height: 200 },
          layers: [
            {
              ...base("Mask outline", 20, 30, 50, 40),
              hasClippingMask: true,
              clippingMaskMode: 0,
            },
            base("Clipped", 0, 0, 100, 100),
            {
              ...base("Unclipped", 100, 0, 80, 80),
              shouldBreakMaskChain: true,
            },
          ],
        },
      ],
    }),
  });
  const b = importSketch(bytes).document.boards[0];
  expect(b.pageX).toBe(-70);
  expect(b.pageY).toBe(240);
  expect(b.objects[1].clipRegions?.[0][0][0]).toEqual([0.2, 0.3]);
  expect(b.objects[2].clipRegions).toBeUndefined();
});

it("retains uniform alpha independently of the target opacity", () => {
  const r = (name: string, alpha: number) => ({
    _class: "rectangle",
    name,
    frame: { x: 0, y: 0, width: 50, height: 50 },
    style: {
      fills: [
        {
          isEnabled: true,
          fillType: 0,
          color: { red: 1, green: 0, blue: 0, alpha },
        },
      ],
    },
  });
  const bytes = zipSync({
    "meta.json": json({ version: 146 }),
    "document.json": json({ pages: [{ _ref: "pages/p" }] }),
    "pages/p.json": json({
      _class: "page",
      layers: [
        {
          _class: "artboard",
          frame: { width: 200, height: 200 },
          layers: [
            { ...r("Mask", 0.4), hasClippingMask: true, clippingMaskMode: 1 },
            r("Masked", 1),
            { ...r("Free", 1), shouldBreakMaskChain: true },
          ],
        },
      ],
    }),
  });
  const { document, report } = importSketch(bytes);
  const [, masked, free] = document.boards[0].objects;
  expect(masked.opacity).toBe(1);
  expect(masked.alphaMasks?.[0].opacity).toBeCloseTo(0.4);
  expect(document.boards[0].objects[0].hidden).toBe(true);
  expect(free.opacity).toBe(1);
  expect(free.alphaMasks).toBeUndefined();
  expect(
    report.notes.some((n) => n.message.includes("Alpha mask coverage")),
  ).toBe(true);
});
