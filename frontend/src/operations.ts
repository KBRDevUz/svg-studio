import {
  activeBoard,
  Document,
  Shape,
  shape,
  solid,
  resize,
  replaceObjects,
  setKey,
  validColor,
  parseDocument,
  Kind,
  AnimatedProperty,
  animatedProperties,
  clamp,
} from "./model";
type Target = { id: string };
export type Operation =
  | {
      type: "create";
      kind: Exclude<Kind, "image" | "path">;
      x: number;
      y: number;
      w: number;
      h: number;
      fill: string;
      name?: string;
      text?: string;
    }
  | ({ type: "move"; x: number; y: number } & Target)
  | ({ type: "resize"; w: number; h: number } & Target)
  | ({ type: "rotate"; rotation: number } & Target)
  | ({ type: "fill"; color: string } & Target)
  | ({ type: "stroke"; color: string; width: number } & Target)
  | ({ type: "rename"; name: string } & Target)
  | ({ type: "delete" } & Target)
  | ({
      type: "keyframe";
      property: AnimatedProperty;
      time: number;
      value: number;
    } & Target);
const finite = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= 1e7;
export function parseOperations(text: string): Operation[] {
  if (text.length > 500000) throw Error("Operation response too large");
  const trimmed = text
    .trim()
    .replace(/^\x60\x60\x60(?:json)?\s*/i, "")
    .replace(/\s*\x60\x60\x60$/, "");
  const raw = JSON.parse(trimmed),
    ops = raw.operations;
  if (!Array.isArray(ops) || !ops.length || ops.length > 100)
    throw Error("Expected 1–100 structured operations");
  return ops.map((v: any) => {
    if (!v || typeof v !== "object" || typeof v.type !== "string")
      throw Error("Invalid operation");
    const id = () => {
      if (typeof v.id !== "string" || v.id.length > 200)
        throw Error("Invalid target ID");
      return v.id;
    };
    const n = (k: string, min = -1e7) => {
      if (!finite(v[k]) || v[k] < min) throw Error("Invalid " + k);
      return v[k] as number;
    };
    const c = (k: string) => {
      if (!validColor(v[k])) throw Error("Invalid color");
      return v[k] as string;
    };
    const st = (k: string, max = 10000) => {
      if (typeof v[k] !== "string" || v[k].length > max)
        throw Error("Invalid " + k);
      return v[k] as string;
    };
    switch (v.type) {
      case "create":
        if (
          !["rect", "ellipse", "line", "polygon", "star", "text"].includes(
            v.kind,
          )
        )
          throw Error("Unsupported create kind");
        return {
          type: "create",
          kind: v.kind,
          x: n("x"),
          y: n("y"),
          w: n("w", 1),
          h: n("h", 1),
          fill: c("fill"),
          ...(v.name !== undefined ? { name: st("name", 200) } : {}),
          ...(v.text !== undefined ? { text: st("text") } : {}),
        };
      case "move":
        return { type: "move", id: id(), x: n("x"), y: n("y") };
      case "resize":
        return { type: "resize", id: id(), w: n("w", 1), h: n("h", 1) };
      case "rotate":
        return { type: "rotate", id: id(), rotation: n("rotation") };
      case "fill":
        return { type: "fill", id: id(), color: c("color") };
      case "stroke":
        return {
          type: "stroke",
          id: id(),
          color: c("color"),
          width: n("width", 0),
        };
      case "rename":
        return { type: "rename", id: id(), name: st("name", 200) };
      case "delete":
        return { type: "delete", id: id() };
      case "keyframe":
        if (!animatedProperties.includes(v.property))
          throw Error("Invalid keyframe property");
        return {
          type: "keyframe",
          id: id(),
          property: v.property,
          time: n("time", 0),
          value: n("value"),
        };
      default:
        throw Error("Unsupported operation type " + v.type);
    }
  });
}
export function applyOperations(base: Document, ops: Operation[]): Document {
  let d = base;
  for (const op of ops) {
    const objects = activeBoard(d).objects;
    if (op.type === "create") {
      const s = shape(op.kind, op.x, op.y, op.w, op.h);
      d = replaceObjects(d, [
        ...objects,
        {
          ...s,
          fill: solid(op.fill),
          name: op.name ?? s.name,
          text: op.text ?? s.text,
          ...(op.text !== undefined && op.text !== s.text
            ? { textRuns: undefined }
            : {}),
        },
      ]);
      continue;
    }
    const target = objects.find((s) => s.id === op.id);
    if (!target || target.locked)
      throw Error("Target no longer exists or is locked: " + op.id);
    if (op.type === "delete") {
      d = replaceObjects(
        d,
        objects.filter((s) => s.id !== target.id),
      );
      continue;
    }
    if (op.type === "keyframe") {
      if (op.time > d.duration) throw Error("Keyframe out of duration");
      const value = { ...target, [op.property]: op.value };
      d = setKey(d, value, op.property, Math.round(op.time * d.fps) / d.fps);
      continue;
    }
    let next: Shape = target;
    switch (op.type) {
      case "move":
        next = { ...target, x: op.x, y: op.y };
        break;
      case "resize":
        if (target.d) throw Error("Raw path size is unsupported");
        next = resize(target, op.w, op.h);
        break;
      case "rotate":
        next = { ...target, rotation: op.rotation };
        break;
      case "fill":
        next = { ...target, fill: solid(op.color) };
        break;
      case "stroke":
        next = { ...target, stroke: op.color, strokeWidth: op.width };
        break;
      case "rename":
        next = { ...target, name: op.name };
        break;
    }
    d = replaceObjects(
      d,
      objects.map((s) => (s.id === target.id ? next : s)),
    );
  }
  return parseDocument(JSON.stringify(d));
}
export const operationInstructions = `Return JSON only as {"operations":[...]}, if editing is requested. Allowed operations: create {kind:rect|ellipse|line|polygon|star|text,x,y,w,h,fill,name?,text?}; move {id,x,y}; resize {id,w,h}; rotate {id,rotation}; fill {id,color}; stroke {id,color,width}; rename {id,name}; delete {id}; keyframe {id,property,time,value}. Include type in every operation. Use exact current IDs, finite numbers, HEX colors, 1–100 operations. Do not emit executable code or claim edits have been applied. For advice only, return plain text. Never infer assets or credentials.`;
