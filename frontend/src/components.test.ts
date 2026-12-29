import { it, expect } from "vitest";
import {
  activeBoard,
  newDocument,
  shape,
  solid,
  parseDocument,
  replaceObjects,
} from "./model";
import {
  createComponent,
  insertComponent,
  reconcileComponents,
  updateMaster,
  reviseInstance,
} from "./components";
import { exportSketch } from "./sketchExport";
import { importSketch } from "./sketch";
import { unzipSync, strFromU8 } from "fflate";
import Ajv from "ajv";
import schemas from "@sketch-hq/sketch-file-format";
function fixture() {
  const d = newDocument();
  const b = activeBoard(d);
  const r = shape("rect", 10, 20, 100, 50),
    t = shape("text", 20, 25, 80, 40);
  t.text = "Button";
  b.objects = [r, t];
  return createComponent(d, [r.id, t.id], "Button");
}
it("creates linked variants, propagates masters with per-instance overrides, moves and persists", () => {
  const c = fixture(),
    v = c.doc.components![0].variants[0],
    r = insertComponent(c.doc, c.component, v.id, 200, 100);
  let d = r.doc;
  const other = activeBoard(d).objects.find((s) => s.id === r.ids[1])!;
  d = reconcileComponents(
    d,
    replaceObjects(
      d,
      activeBoard(d).objects.map((s) =>
        s.id === other.id ? { ...s, text: "Custom" } : s,
      ),
    ),
  );
  expect(
    activeBoard(d).objects.find((s) => s.id === other.id)!.component!.overrides,
  ).toContain("text");
  d = reconcileComponents(
    d,
    replaceObjects(
      d,
      activeBoard(d).objects.map((s) =>
        s.id === c.ids[0] ? { ...s, fill: solid("#ff0000") } : s,
      ),
    ),
  );
  d = updateMaster(d, c.ids).doc;
  expect(activeBoard(d).objects.find((s) => s.id === r.ids[0])!.fill).toEqual(
    solid("#ff0000"),
  );
  expect(activeBoard(d).objects.find((s) => s.id === other.id)!.text).toBe(
    "Custom",
  );
  d = reconcileComponents(
    d,
    replaceObjects(
      d,
      activeBoard(d).objects.map((s) =>
        r.ids.includes(s.id) ? { ...s, x: s.x + 30, y: s.y + 40 } : s,
      ),
    ),
  );
  const moved = activeBoard(d).objects.find((s) => s.id === r.ids[0])!;
  expect([moved.component!.x, moved.component!.y]).toEqual([230, 140]);
  const variant = updateMaster(d, r.ids, "Alternate");
  d = reviseInstance(variant.doc, r.ids, "variant", variant.variant).doc;
  expect(
    activeBoard(d).objects.find((s) => s.id === r.ids[0])!.component!.variantId,
  ).toBe(variant.variant);
  d = reviseInstance(d, r.ids, "reset").doc;
  expect(
    activeBoard(d).objects.find((s) => s.id === other.id)!.component!.overrides,
  ).toEqual([]);
  expect(parseDocument(JSON.stringify(d))).toEqual(
    JSON.parse(JSON.stringify(d)),
  );
  d = reviseInstance(d, r.ids, "detach").doc;
  expect(
    activeBoard(d).objects.find((s) => s.id === other.id)!.component,
  ).toBeUndefined();
});
it("rejects dangling component nodes and duplicated instance identities", () => {
  const c = fixture();
  const a = JSON.parse(JSON.stringify(c.doc));
  a.boards[0].objects[0].component.nodeId = "missing";
  expect(() => parseDocument(JSON.stringify(a))).toThrow(/component instance/i);
  const b = JSON.parse(JSON.stringify(c.doc));
  b.boards[0].objects[1].component.nodeId =
    b.boards[0].objects[0].component.nodeId;
  expect(() => parseDocument(JSON.stringify(b))).toThrow(/component instance/i);
});
it("native Sketch symbol masters and instances pass schema and roundtrip a text override", () => {
  const c = fixture(),
    v = c.doc.components![0].variants[0],
    r = insertComponent(c.doc, c.component, v.id, 200, 100);
  const d = reconcileComponents(
    r.doc,
    replaceObjects(
      r.doc,
      activeBoard(r.doc).objects.map((s) =>
        s.id === r.ids[1] ? { ...s, text: "Custom" } : s,
      ),
    ),
  );
  const { bytes } = exportSketch(d),
    files = unzipSync(bytes);
  const schema = ((schemas as any).default ?? schemas) as typeof schemas;
  const pages = Object.keys(files)
    .filter((f) => f.startsWith("pages/"))
    .map((f) => JSON.parse(strFromU8(files[f])));
  const ajv = new Ajv({ strict: false, allErrors: true, unicodeRegExp: false }),
    validate = ajv.compile(schema.page);
  for (const page of pages)
    expect(
      validate(page),
      JSON.stringify(validate.errors)?.slice(0, 5000),
    ).toBe(true);
  expect(
    pages.flatMap((p) => p.layers).filter((l) => l._class === "symbolMaster"),
  ).toHaveLength(1);
  expect(
    pages[0].layers[0].layers.filter((l: any) => l._class === "symbolInstance"),
  ).toHaveLength(2);
  const reopened = importSketch(bytes).document;
  expect(reopened.components).toHaveLength(1);
  expect(reopened.boards[0].objects.filter((s) => s.component)).toHaveLength(4);
  expect(
    reopened.boards[0].objects.some(
      (s) => s.text === "Custom" && s.component?.overrides.includes("text"),
    ),
  ).toBe(true);
});

it("supports responsive node constraints and persists them through native document JSON", async () => {
  const { setComponentConstraint } = await import("./components");
  const c = fixture(),
    v = c.doc.components![0].variants[0],
    r = insertComponent(c.doc, c.component, v.id, 200, 100);
  let d = setComponentConstraint(r.doc, [c.ids[1]], {
    horizontal: "end",
    vertical: "center",
  });
  d = reviseInstance(d, r.ids, "resize", undefined, { w: 200, h: 100 }).doc;
  const text = activeBoard(d).objects.find((s) => s.id === r.ids[1])!;
  expect([text.x, text.y, text.w, text.h]).toEqual([310, 130, 80, 40]);
  expect(
    parseDocument(JSON.stringify(d)).components![0].variants[0].constraints,
  ).toEqual(d.components![0].variants[0].constraints);
});

it("roundtrips variant families and application-specific constraints in Sketch userInfo", async () => {
  const { setComponentConstraint } = await import("./components");
  const c = fixture(),
    d = setComponentConstraint(c.doc, [c.ids[0]], {
      horizontal: "stretch",
      vertical: "start",
    });
  const updated = updateMaster(d, c.ids, "Hover");
  const reopened = importSketch(exportSketch(updated.doc).bytes).document;
  expect(reopened.components).toHaveLength(1);
  expect(reopened.components![0].variants.map((v) => v.name)).toEqual([
    "Default",
    "Hover",
  ]);
  const variant = reopened.components![0].variants[0];
  expect(Object.values(variant.constraints ?? {})).toEqual([
    { horizontal: "stretch", vertical: "start" },
  ]);
});
