import { describe, it, expect } from "vitest";
import { unzipSync, strFromU8 } from "fflate";
import Ajv from "ajv";
import schemas from "@sketch-hq/sketch-file-format";
import { exportSketch } from "./sketchExport";
import { newDocument, shape, solid, defaultTypography } from "./model";
import { importSketch } from "./sketch";
import { clipToRegion, maskRegions } from "./clipping";
import { baseRun } from "./richText";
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
    r.sketchStyle = { id: "source-red", name: "Brand surface" };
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
    t.textRuns = [
      { ...baseRun(t, 0, 5), color: "#d12244", fontSize: 24 },
      { ...baseRun(t, 6, t.text.length), color: "#2244aa", weight: 400 },
    ];
    const duplicate = {
      ...r,
      id: shape("rect", 0, 0, 10, 10).id,
      x: 260,
      groupPath: undefined,
    };
    b.objects = [
      r,
      o,
      t,
      p,
      clipToRegion(im, maskRegions(shape("ellipse", 10, 250, 20, 20))),
      cut,
      duplicate,
      { ...im, id: shape("image", 0, 0, 1, 1).id, x: 50 },
    ];
    b.pageX = -150;
    b.pageY = 275;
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
    expect(
      JSON.parse(strFromU8(files["document.json"])).layerStyles.objects,
    ).toHaveLength(1);
    expect(
      Object.keys(files).filter((k) => k.startsWith("images/")),
    ).toHaveLength(1);
    const restored = importSketch(bytes, "roundtrip.sketch");
    expect(
      restored.document.boards[0].objects.filter(
        (s) => s.sketchStyle?.name === "Brand surface",
      ),
    ).toHaveLength(2);
    expect(restored.document.boards[0].pageX).toBe(-150);
    expect(restored.document.boards[0].pageY).toBe(275);
    const text = restored.document.boards[0].objects.find(
      (s) => s.kind === "text",
    )!;
    expect(text.textRuns?.[0]).toMatchObject({
      start: 0,
      end: 5,
      color: "#d12244",
      fontSize: 24,
    });
    expect(
      restored.document.boards[0].objects.find((s) => s.kind === "image")
        ?.clipRegions?.length,
    ).toBeGreaterThan(0);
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

it("keeps raster stack PNG assets as deduplicated metadata with a native composite", () => {
  const png =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+W9sAAAAAASUVORK5CYII=";
  const d = newDocument(),
    im = { ...shape("image", 0, 0, 32, 32), imageData: png };
  Object.assign(im, {
    rasterStack: {
      version: 1,
      width: 1,
      height: 1,
      activeLayer: "a",
      layers: [
        {
          id: "a",
          name: "Wet paint",
          visible: true,
          locked: false,
          opacity: 0.75,
          blend: "multiply",
          imageData: png,
          materialData: png,
        },
      ],
    },
  });
  d.boards[0].objects = [im];
  const { bytes } = exportSketch(d),
    files = unzipSync(bytes);
  expect(
    Object.keys(files).filter((k) => k.startsWith("images/")),
  ).toHaveLength(1);
  const page = JSON.parse(
    strFromU8(files[Object.keys(files).find((k) => k.startsWith("pages/"))!]),
  );
  const schema = ((schemas as any).default ?? schemas) as typeof schemas;
  const validate = new Ajv({
    strict: false,
    allErrors: true,
    unicodeRegExp: false,
  }).compile(schema.page);
  expect(validate(page), JSON.stringify(validate.errors)).toBe(true);
  const restored = importSketch(bytes).document.boards[0].objects[0];
  expect(restored.rasterStack).toEqual((im as any).rasterStack);
});
