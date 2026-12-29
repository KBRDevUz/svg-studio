import { describe, it, expect } from "vitest";
import { unzipSync, strFromU8 } from "fflate";
import Ajv from "ajv";
import schemas from "@sketch-hq/sketch-file-format";
import { exportSketch } from "./sketchExport";
import { newDocument, shape, solid, defaultTypography } from "./model";
import { importSketch } from "./sketch";
import { booleanShapes } from "./geometry";
describe("Sketch writer", () => {
  it("generates page, document, meta and user JSON accepted by pinned public schema", () => {
    const d = newDocument(),
      b = d.boards[0];
    const r = shape("rect", 10, 20, 90, 60),
      o = shape("ellipse", 100, 40, 100, 100),
      t = shape("text", 10, 100, 220, 70),
      p = shape("path", 200, 200, 100, 100),
      im = shape("image", 10, 250, 20, 20);
    r.radius = 12;
    r.appearance = {
      shadow: { x: 2, y: 4, opacity: 0.25, blur: 8, color: "#000000" },
      dash: [4, 2],
      fillOpacity: 0.6,
      cap: "round",
    };
    o.fill = {
      kind: "linear",
      angle: 30,
      stops: [
        { offset: 0, color: "#eeeeee", opacity: 0.8 },
        { offset: 1, color: "#ff0022" },
      ],
    };
    t.text = "Hello\nStudio";
    t.typography = {
      ...defaultTypography,
      weight: 700,
      align: "center",
      underline: true,
    };
    p.d = "M0 0 C10 20 30 50 100 100 Z";
    p.fill = solid("#ffffff");
    im.imageData =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+W9sAAAAAASUVORK5CYII=";
    const cut = booleanShapes(
      [shape("rect", 0, 0, 100, 100), shape("rect", 30, 30, 30, 30)],
      "subtract",
    )!;
    b.objects = [r, o, t, p, im, cut];
    b.background = "#f1f1f1";
    r.groupPath = o.groupPath = [{ id: "group", name: "Editable group" }];
    const { bytes, report } = exportSketch(d);
    const files = unzipSync(bytes);
    const schema = ((schemas as any).default ?? schemas) as typeof schemas;
    for (const [path, validator] of [
      ["document.json", schema.document],
      ["meta.json", schema.meta],
      ["user.json", schema.user],
      ...Object.keys(files)
        .filter((f) => f.startsWith("pages/"))
        .map((f) => [f, schema.page]),
    ] as [string, object][]) {
      const ajv = new Ajv({
        strict: false,
        allErrors: true,
        unicodeRegExp: false,
      });
      const validate = ajv.compile(validator);
      const value = JSON.parse(strFromU8(files[path]));
      expect(
        validate(value),
        path + " " + JSON.stringify(validate.errors, null, 2)?.slice(0, 6000),
      ).toBe(true);
    }
    expect(report.unsupported).toBe(0);
    const restored = importSketch(bytes, "roundtrip.sketch");
    expect(
      restored.document.boards[0].objects.some(
        (s) => s.name === "Editable group",
      ),
    ).toBe(false);
    expect(
      restored.document.boards[0].objects.find((s) => s.name === "Rect")?.w,
    ).toBe(90);
  });
});
