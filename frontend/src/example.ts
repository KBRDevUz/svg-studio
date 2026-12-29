import { newDocument, activeBoard, shape, solid, Shape } from "./model";
export function exampleDocument() {
  const d = newDocument();
  d.name = "Orbit — visual study";
  const b = activeBoard(d);
  b.name = "Orbit / Poster";
  b.width = 900;
  b.height = 600;
  const make = (
    kind: Shape["kind"],
    name: string,
    x: number,
    y: number,
    w: number,
    h: number,
    color: string,
    extra: Partial<Shape> = {},
  ) => ({ ...shape(kind, x, y, w, h), name, fill: solid(color), ...extra });
  b.objects = [
    make("rect", "Paper", 0, 0, 900, 600, "#f5f2e9", { locked: true }),
    make("ellipse", "Indigo orbit", 483, 65, 360, 360, "#22254c"),
    make("ellipse", "Lime satellite", 593, 231, 245, 245, "#d5f04f"),
    make("ellipse", "Coral moon", 446, 171, 190, 190, "#fa755b"),
    make("ellipse", "Center", 565, 188, 134, 134, "#f5f2e9"),
    make("text", "Collection label", 52, 48, 300, 30, "#54556c", {
      text: "STUDIO  /  FORM STUDIES",
      fontSize: 17,
    }),
    make("text", "Headline", 47, 140, 460, 142, "#22254c", {
      text: "ORBIT.",
      fontSize: 112,
    }),
    make("text", "Description line 1", 55, 300, 360, 34, "#22254c", {
      text: "Objects in motion.",
      fontSize: 31,
    }),
    make("text", "Description line 2", 55, 340, 360, 24, "#54556c", {
      text: "A study in balance and proportion.",
      fontSize: 17,
    }),
    make("rect", "Divider", 54, 492, 792, 2, "#22254c"),
    make("text", "Edition", 54, 520, 300, 22, "#54556c", {
      text: "VECTOR EDITION  ·  001",
      fontSize: 15,
    }),
    make("text", "Year", 775, 520, 80, 22, "#54556c", {
      text: "2026",
      fontSize: 15,
    }),
  ];
  return d;
}
