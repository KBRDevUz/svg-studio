import { it, expect } from "vitest";
import { applyAlphaMask, localMaskMatrix, maskSourceShape } from "./alphaMask";
import { newDocument, shape, solid, parseDocument, resize } from "./model";
import { exportSketch } from "./sketchExport";
import { importSketch } from "./sketch";
import { unzipSync, strFromU8 } from "fflate";
import Ajv from "ajv";
import schemas from "@sketch-hq/sketch-file-format";
const bitmap =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+W9sAAAAAASUVORK5CYII=";
it("maps mask coordinates through a rotated target and supports persistent normalized resize", () => {
  let target = shape("rect", 20, 30, 200, 100);
  target.rotation = 25;
  const src = {
    ...shape("ellipse", 60, 55, 90, 30),
    rotation: 45,
    stroke: "none",
    fill: solid("#ffffff"),
  };
  target = applyAlphaMask(target, src);
  const m = target.alphaMasks![0];
  const recovered = maskSourceShape(target, m)!;
  expect(recovered.x).toBeCloseTo(src.x);
  expect(recovered.y).toBeCloseTo(src.y);
  expect(recovered.rotation).toBeCloseTo(src.rotation);
  expect(localMaskMatrix(resize(target, 400, 200), m)[4]).toBeCloseTo(
    localMaskMatrix(target, m)[4] * 2,
  );
  expect(maskSourceShape(resize(target, 400, 100), m)).toBeNull();
  const d = newDocument();
  d.boards[0].objects = [target];
  expect(
    parseDocument(JSON.stringify(d)).boards[0].objects[0].alphaMasks,
  ).toEqual(target.alphaMasks);
  const bad = { ...target, alphaMasks: [{ ...m, matrix: [0, 0, 0, 0, 0, 0] }] };
  d.boards[0].objects = [bad as any];
  expect(() => parseDocument(JSON.stringify(d))).toThrow(/alpha mask/i);
});
it("writes native Sketch gradient and bitmap alpha mask layers and imports their independent alpha", () => {
  const d = newDocument(),
    target = {
      ...shape("rect", 10, 10, 100, 100),
      stroke: "none",
      fill: solid("#ff0000"),
    };
  const grad = {
    ...shape("rect", 10, 10, 100, 100),
    stroke: "none",
    fill: {
      kind: "linear" as const,
      angle: 0,
      geometry: {
        from: [0, 0] as [number, number],
        to: [1, 0] as [number, number],
      },
      stops: [
        { color: "#ffffff", offset: 0, opacity: 0 },
        { color: "#ffffff", offset: 1, opacity: 1 },
      ],
    },
  };
  const image = {
    ...shape("image", 15, 15, 50, 50),
    imageData: bitmap,
    stroke: "none",
  };
  d.boards[0].objects = [
    applyAlphaMask(target, grad),
    applyAlphaMask({ ...target, id: "bitmap-test", x: 120 }, image),
  ];
  const { bytes, report } = exportSketch(d);
  expect(report.unsupported).toBe(0);
  const files = unzipSync(bytes),
    schema = ((schemas as any).default ?? schemas) as typeof schemas;
  const validate = new Ajv({
    strict: false,
    allErrors: true,
    unicodeRegExp: false,
  }).compile(schema.page);
  for (const p of Object.keys(files).filter((k) => k.startsWith("pages/"))) {
    const value = JSON.parse(strFromU8(files[p]));
    expect(validate(value), JSON.stringify(validate.errors)).toBe(true);
  }
  const restored = importSketch(bytes).document.boards[0].objects.filter(
    (s) => !s.hidden,
  );
  expect(restored).toHaveLength(2);
  expect(restored[0].alphaMasks?.[0]).toMatchObject({
    kind: "path",
    fill: {
      kind: "linear",
      stops: [
        { offset: 0, opacity: 0 },
        { offset: 1, opacity: 1 },
      ],
    },
  });
  expect(restored[1].alphaMasks?.[0]).toMatchObject({
    kind: "image",
    imageData: bitmap,
  });
});
