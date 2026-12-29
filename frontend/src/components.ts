import { parseSvgPath } from "./svgPath";
import { pathData } from "./model";
// Materialized live instances remain ordinary editable shapes and portable SVG content.
// Canonical masters live in the document, and each linked leaf records local overrides.
import {
  activeBoard,
  componentOverrideKeys,
  ComponentDefinition,
  ComponentConstraint,
  ConstraintMode,
  ComponentLink,
  ComponentOverride,
  ComponentVariant,
  Document,
  replaceObjects,
  resize,
  Shape,
  uid,
} from "./model";
const equal = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
export function unlink(s: Shape): Shape {
  const { component, ...rest } = s;
  return rest;
}
function bounds(shapes: Shape[]) {
  if (!shapes.length || shapes.length > 512)
    throw Error("Select 1–512 unlocked layers");
  const x = Math.min(...shapes.map((s) => s.x)),
    y = Math.min(...shapes.map((s) => s.y));
  return {
    x,
    y,
    w: Math.max(1, ...shapes.map((s) => s.x + s.w - x)),
    h: Math.max(1, ...shapes.map((s) => s.y + s.h - y)),
  };
}
function frame(shapes: Shape[]) {
  const b = bounds(shapes);
  if (b.w > 16384 || b.h > 16384) throw Error("Component frame too large");
  return b;
}
export function createVariant(
  name: string,
  shapes: Shape[],
  variantId: string = uid(),
): ComponentVariant {
  const f = frame(shapes);
  return {
    id: variantId,
    name: name.trim().slice(0, 200) || "Default",
    width: f.w,
    height: f.h,
    objects: shapes.map((s) => ({
      ...unlink(s),
      id: s.component?.nodeId ?? uid(),
      x: s.x - f.x,
      y: s.y - f.y,
      groupPath: undefined,
    })),
  };
}
function axis(
  position: number,
  size: number,
  original: number,
  target: number,
  mode: ConstraintMode = "scale",
): [number, number] {
  const delta = target - original;
  switch (mode) {
    case "start":
      return [position, size];
    case "end":
      return [position + delta, size];
    case "center":
      return [position + delta / 2, size];
    case "stretch":
      return [position, Math.max(1, size + delta)];
    default:
      return [
        (position * target) / original,
        Math.max(1, (size * target) / original),
      ];
  }
}
export function materializeComponent(
  c: ComponentDefinition,
  v: ComponentVariant,
  x: number,
  y: number,
  w = v.width,
  h = v.height,
  instanceId: string = uid(),
  previous: Shape[] = [],
): Shape[] {
  const old = new Map(previous.map((s) => [s.component?.nodeId, s]));
  return v.objects.map((node) => {
    const prior = old.get(node.id),
      link: ComponentLink = {
        componentId: c.id,
        variantId: v.id,
        instanceId,
        nodeId: node.id,
        x,
        y,
        w,
        h,
        overrides: prior?.component?.overrides ?? [],
      };
    const constraint = v.constraints?.[node.id],
      [localX, localW] = axis(
        node.x,
        node.w,
        v.width,
        w,
        constraint?.horizontal,
      ),
      [localY, localH] = axis(
        node.y,
        node.h,
        v.height,
        h,
        constraint?.vertical,
      );
    const sx = localW / node.w,
      sy = localH / node.h;
    // Resize editable points, explicit path commands and uniform text sizing.
    const n = resize(node, localW, localH);
    if (node.d && (sx !== 1 || sy !== 1)) {
      n.d = parseSvgPath(node.d)
        .map((p) =>
          pathData(
            resize(
              {
                ...node,
                d: "",
                points: p.points,
                closed: p.closed,
                regions: undefined,
              },
              n.w,
              n.h,
            ),
          ),
        )
        .join(" ");
    }
    if (sx === sy && sx !== 1) {
      n.radius *= sx;
      n.strokeWidth *= sx;
      if (n.kind === "text") {
        n.fontSize = Math.max(1, n.fontSize * sx);
        n.textRuns = n.textRuns?.map((r) => ({
          ...r,
          fontSize: Math.max(1, r.fontSize * sx),
          letterSpacing: r.letterSpacing * sx,
        }));
      }
    }
    let s: Shape = {
      ...n,
      id: prior?.id ?? uid(),
      x: x + localX,
      y: y + localY,
      groupPath: [{ id: instanceId, name: c.name + " / " + v.name }],
      component: link,
    };
    for (const key of link.overrides)
      if (prior) Object.assign(s, { [key]: prior[key] });
    if (prior && link.overrides.includes("text") && prior.text !== node.text)
      s.textRuns = prior.textRuns;
    return s;
  });
}
export function createComponent(doc: Document, ids: string[], name: string) {
  if ((doc.components?.length ?? 0) >= 128)
    throw Error("Component library limit reached");
  const board = activeBoard(doc),
    selected = board.objects.filter((s) => ids.includes(s.id) && !s.locked);
  const positions = selected.map((s) => board.objects.indexOf(s));
  if (
    positions.length &&
    positions.at(-1)! - positions[0] + 1 !== positions.length
  )
    throw Error("Select contiguous layers to preserve stacking order");
  if (selected.some((s) => s.component))
    throw Error("Detach existing instances before creating a master");
  const v = createVariant("Default", selected),
    c: ComponentDefinition = {
      id: uid(),
      name: name.trim().slice(0, 200) || "Component",
      variants: [v],
    },
    f = frame(selected);
  const instance = materializeComponent(c, v, f.x, f.y).map((s, i) => ({
    ...s,
    id: selected[i].id,
  }));
  const selectedSet = new Set(selected.map((s) => s.id));
  let inserted = false;
  const next = board.objects.flatMap((s) =>
    !selectedSet.has(s.id)
      ? [s]
      : inserted
        ? []
        : ((inserted = true), instance),
  );
  return {
    doc: {
      ...replaceObjects(doc, next),
      components: [...(doc.components ?? []), c],
    },
    ids: instance.map((s) => s.id),
    component: c.id,
  };
}
export function insertComponent(
  doc: Document,
  componentId: string,
  variantId: string,
  x: number,
  y: number,
) {
  const c = doc.components?.find((c) => c.id === componentId),
    v = c?.variants.find((v) => v.id === variantId);
  if (!c || !v) throw Error("Missing component or variant");
  const b = activeBoard(doc),
    leaves = materializeComponent(c, v, x, y);
  if (b.objects.length + leaves.length > 10000)
    throw Error("Artboard layer limit reached");
  return {
    doc: replaceObjects(doc, [...b.objects, ...leaves]),
    ids: leaves.map((s) => s.id),
  };
}
export function instanceOf(doc: Document, ids: string[]) {
  const b = activeBoard(doc),
    selected = b.objects.find((s) => ids.includes(s.id) && s.component);
  return selected?.component
    ? b.objects.filter(
        (s) => s.component?.instanceId === selected.component!.instanceId,
      )
    : [];
}
function replaceInstance(doc: Document, id: string, leaves: Shape[]) {
  const b = activeBoard(doc);
  let inserted = false;
  return replaceObjects(
    doc,
    b.objects.flatMap((s) =>
      s.component?.instanceId !== id
        ? [s]
        : inserted
          ? []
          : ((inserted = true), leaves),
    ),
  );
}
export function reviseInstance(
  doc: Document,
  ids: string[],
  mode: "reset" | "detach" | "variant" | "resize",
  variantId?: string,
  dimensions?: { w: number; h: number },
) {
  const old = instanceOf(doc, ids),
    m = old[0]?.component;
  if (!m) throw Error("Select a live component instance");
  if (old.some((s) => s.locked)) throw Error("Unlock instance layers first");
  if (mode === "detach")
    return {
      doc: replaceInstance(doc, m.instanceId, old.map(unlink)),
      ids: old.map((s) => s.id),
    };
  const c = doc.components?.find((c) => c.id === m.componentId),
    v = c?.variants.find((v) => v.id === (variantId ?? m.variantId));
  if (!c || !v) throw Error("Missing master");
  const w = dimensions?.w ?? m.w,
    h = dimensions?.h ?? m.h;
  if (
    !Number.isFinite(w) ||
    !Number.isFinite(h) ||
    w < 1 ||
    h < 1 ||
    w > 16384 ||
    h > 16384
  )
    throw Error("Invalid instance dimensions");
  const source =
    mode === "reset"
      ? old.map((s) => ({
          ...s,
          component: { ...s.component!, overrides: [] },
        }))
      : old;
  const leaves = materializeComponent(
    c,
    v,
    m.x,
    m.y,
    w,
    h,
    m.instanceId,
    source,
  );
  return {
    doc: replaceInstance(doc, m.instanceId, leaves),
    ids: leaves.map((s) => s.id),
  };
}
export function updateMaster(doc: Document, ids: string[], name?: string) {
  const old = instanceOf(doc, ids),
    m = old[0]?.component;
  if (!m || old.some((s) => s.locked))
    throw Error("Select an unlocked live instance");
  const c = doc.components?.find((c) => c.id === m.componentId),
    v = c?.variants.find((v) => v.id === m.variantId);
  if (!c || !v) throw Error("Missing master");
  if (name && c.variants.length >= 32) throw Error("Variant limit reached");
  const next = createVariant(name ?? v.name, old, name ? uid() : v.id);
  const sourceFrame = frame(old);
  next.constraints = v.constraints
    ? Object.fromEntries(
        Object.entries(v.constraints).filter(([id]) =>
          next.objects.some((s) => s.id === id),
        ),
      )
    : undefined;
  // Updating a master from a resized instance makes its current design the canonical size.
  const updated = {
    ...c,
    variants: name
      ? [...c.variants, next]
      : c.variants.map((v) => (v.id === next.id ? next : v)),
  };
  if (name)
    return {
      doc: {
        ...doc,
        components: doc.components!.map((c) =>
          c.id === updated.id ? updated : c,
        ),
      },
      variant: next.id,
    };
  const boards = doc.boards.map((b) => {
    const instances = new Map<string, Shape[]>();
    for (const s of b.objects)
      if (s.component?.componentId === c.id && s.component.variantId === v.id) {
        const key = s.component.instanceId;
        instances.set(key, [...(instances.get(key) ?? []), s]);
      }
    const result = new Map<string, Shape[]>();
    for (const [id, leaves] of instances) {
      const link = leaves[0].component!;
      const source =
        id === m.instanceId
          ? leaves.map((s) => ({
              ...s,
              component: { ...s.component!, overrides: [] },
            }))
          : leaves;
      result.set(
        id,
        materializeComponent(
          updated,
          next,
          id === m.instanceId ? sourceFrame.x : link.x,
          id === m.instanceId ? sourceFrame.y : link.y,
          id === m.instanceId ? sourceFrame.w : link.w,
          id === m.instanceId ? sourceFrame.h : link.h,
          id,
          source,
        ),
      );
    }
    return {
      ...b,
      objects: b.objects.flatMap((s) => {
        const id = s.component?.instanceId;
        if (!id || !instances.has(id)) return [s];
        if (!result.has(id)) return [];
        const leaves = result.get(id)!;
        result.delete(id);
        return leaves;
      }),
    };
  });
  const existing = new Set(boards.flatMap((b) => b.objects.map((s) => s.id)));
  return {
    doc: {
      ...doc,
      boards,
      tracks: doc.tracks.filter((t) => existing.has(t.objectId)),
      components: doc.components!.map((c) =>
        c.id === updated.id ? updated : c,
      ),
    },
    variant: next.id,
  };
}
// Normal editor commands preserve link identity. Full-instance translations move its
// reference frame, while per-layer edits record explicit override fields.
export function reconcileComponents(
  previous: Document,
  next: Document,
): Document {
  if (previous.components !== next.components || !next.components?.length)
    return next;
  const prior = new Map(
    previous.boards.flatMap((b) => b.objects.map((s) => [s.id, s] as const)),
  );
  const counts = new Map<string, number>();
  for (const p of prior.values())
    if (p.component)
      counts.set(
        p.component.instanceId,
        (counts.get(p.component.instanceId) ?? 0) + 1,
      );
  const boards = next.boards.map((b) => {
    const groups = new Map<string, Shape[]>();
    for (const s of b.objects)
      if (
        s.component &&
        prior.get(s.id)?.component?.instanceId === s.component.instanceId
      ) {
        const id = s.component.instanceId;
        groups.set(id, [...(groups.get(id) ?? []), s]);
      }
    const moves = new Map<string, { dx: number; dy: number }>();
    for (const [id, list] of groups) {
      const p = prior.get(list[0].id)!,
        dx = list[0].x - p.x,
        dy = list[0].y - p.y;
      const oldCount = counts.get(id);
      if (
        list.length === oldCount &&
        list.every((s) => {
          const old = prior.get(s.id)!;
          return (
            Math.abs(s.x - old.x - dx) < 1e-7 &&
            Math.abs(s.y - old.y - dy) < 1e-7 &&
            s.w === old.w &&
            s.h === old.h
          );
        })
      )
        moves.set(id, { dx, dy });
    }
    return {
      ...b,
      objects: b.objects.map((s) => {
        const old = prior.get(s.id),
          m = s.component;
        if (!m) return s;
        // Clipboard, generic duplicate, asset imports are detached rather than aliasing an existing instance.
        if (!old || !old.component || old.component.instanceId !== m.instanceId)
          return unlink(s);
        if (!equal(old.component, m)) return s;
        if (s.kind !== old.kind) return unlink(s);
        const move = moves.get(m.instanceId);
        const changed = componentOverrideKeys.filter(
          (key) =>
            !(move && (key === "x" || key === "y")) && !equal(old[key], s[key]),
        );
        return {
          ...s,
          component: {
            ...m,
            x: m.x + (move?.dx ?? 0),
            y: m.y + (move?.dy ?? 0),
            overrides: [
              ...new Set<ComponentOverride>([...m.overrides, ...changed]),
            ],
          },
        };
      }),
    };
  });
  return { ...next, boards };
}
export function linkImportedInstance(
  c: ComponentDefinition,
  v: ComponentVariant,
  leaves: Shape[],
  x: number,
  y: number,
  w: number,
  h: number,
  instanceId: string = uid(),
): Shape[] | null {
  if (
    leaves.length !== v.objects.length ||
    leaves.some((s, i) => s.kind !== v.objects[i].kind)
  )
    return null;
  const expected = materializeComponent(c, v, x, y, w, h, instanceId);
  return leaves.map((s, i) => ({
    ...s,
    component: {
      ...expected[i].component!,
      overrides: componentOverrideKeys.filter(
        (k) => !equal(s[k], expected[i][k]),
      ),
    },
  }));
}

export function setComponentConstraint(
  doc: Document,
  ids: string[],
  constraint: ComponentConstraint,
): Document {
  const s = activeBoard(doc).objects.find(
      (s) => ids.includes(s.id) && s.component,
    ),
    link = s?.component;
  if (!link) throw Error("Select a linked layer");
  const c = doc.components?.find((c) => c.id === link.componentId),
    v = c?.variants.find((v) => v.id === link.variantId);
  if (!c || !v) throw Error("Missing master");
  const next = {
      ...v,
      constraints: { ...v.constraints, [link.nodeId]: constraint },
    },
    master = {
      ...c,
      variants: c.variants.map((v) => (v.id === next.id ? next : v)),
    };
  const boards = doc.boards.map((b) => {
    const groups = new Map<string, Shape[]>();
    for (const s of b.objects)
      if (s.component?.componentId === c.id && s.component.variantId === v.id) {
        const id = s.component.instanceId;
        groups.set(id, [...(groups.get(id) ?? []), s]);
      }
    const patches = new Map<string, Shape>();
    for (const [id, leaves] of groups) {
      const l = leaves[0].component!;
      for (const s of materializeComponent(
        master,
        next,
        l.x,
        l.y,
        l.w,
        l.h,
        id,
        leaves,
      ))
        patches.set(s.id, s);
    }
    return { ...b, objects: b.objects.map((s) => patches.get(s.id) ?? s) };
  });
  return {
    ...doc,
    boards,
    components: doc.components!.map((c) => (c.id === master.id ? master : c)),
  };
}
