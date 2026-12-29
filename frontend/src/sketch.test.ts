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
