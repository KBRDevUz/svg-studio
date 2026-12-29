import { studioPrompt } from "./studioDialogs";
import { useRef, useState } from "react";
import { reorderLayers } from "./layerDrag";
import {
  ChevronDown,
  ChevronRight,
  Folder,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Square,
  Circle,
  Slash,
  Hexagon,
  Star,
  PenTool,
  Type,
  Image,
} from "lucide-react";
import { Shape } from "./model";
import { groupMembers } from "./geometry";
type Node = { id: string; name: string; children: Node[]; shape?: Shape };
function tree(objects: Shape[]): Node[] {
  const root: Node[] = [];
  for (const s of [...objects].reverse()) {
    let list = root;
    for (const g of s.groupPath ?? []) {
      let n = list.find((v) => v.id === g.id && !v.shape);
      if (!n) {
        n = { id: g.id, name: g.name, children: [] };
        list.push(n);
      }
      list = n.children;
    }
    list.push({ id: s.id, name: s.name, children: [], shape: s });
  }
  return root;
}
const descendants = (n: Node): Shape[] =>
  n.shape ? [n.shape] : n.children.flatMap(descendants);
const icons = {
  rect: Square,
  ellipse: Circle,
  line: Slash,
  polygon: Hexagon,
  star: Star,
  path: PenTool,
  text: Type,
  image: Image,
};
export function LayerTree({
  objects,
  selected,
  select,
  apply,
  query,
}: {
  objects: Shape[];
  selected: string[];
  select: (ids: string[]) => void;
  apply: (s: Shape[]) => void;
  query: string;
}) {
  const dragging = useRef<string[]>([]);
  const [drop, setDrop] = useState<{ id: string; above: boolean } | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  function choose(ids: string[], shift: boolean) {
    if (!shift) select(ids);
    else
      select(
        ids.every((id) => selected.includes(id))
          ? selected.filter((id) => !ids.includes(id))
          : [...new Set([...selected, ...ids])],
      );
  }
  function row(n: Node, depth: number): React.ReactNode {
    const shapes = descendants(n),
      ids = shapes.map((s) => s.id),
      matches =
        !query ||
        n.name.toLowerCase().includes(query.toLowerCase()) ||
        shapes.some((s) => s.name.toLowerCase().includes(query.toLowerCase()));
    if (!matches) return null;
    if (n.shape) {
      const s = n.shape,
        Icon = icons[s.kind];
      return (
        <div
          key={s.id}
          className={
            "layer-row " +
            (selected.includes(s.id) ? "selected" : "") +
            (s.hidden ? " hidden-layer" : "") +
            (drop?.id === s.id
              ? drop.above
                ? " layer-drop-above"
                : " layer-drop-below"
              : "")
          }
          style={{ paddingLeft: 10 + depth * 12 }}
          draggable={!s.locked && !s.component && !query}
          onDragStart={(e) => {
            if (s.locked || s.component || query) {
              e.preventDefault();
              return;
            }
            dragging.current = selected.includes(s.id) ? selected : [s.id];
            e.dataTransfer.setData(
              "application/x-svgstudio-layer",
              JSON.stringify(dragging.current),
            );
            e.dataTransfer.effectAllowed = "move";
          }}
          onDragOver={(e) => {
            if (!dragging.current.length || dragging.current.includes(s.id))
              return;
            e.preventDefault();
            e.stopPropagation();
            e.dataTransfer.dropEffect = "move";
            const r = e.currentTarget.getBoundingClientRect();
            setDrop({ id: s.id, above: e.clientY < r.top + r.height / 2 });
          }}
          onDragLeave={() => setDrop(null)}
          onDragEnd={() => {
            dragging.current = [];
            setDrop(null);
          }}
          onDrop={(e) => {
            if (!dragging.current.length) return;
            e.preventDefault();
            e.stopPropagation();
            const r = e.currentTarget.getBoundingClientRect(),
              next = reorderLayers(
                objects,
                dragging.current,
                s.id,
                e.clientY < r.top + r.height / 2,
              );
            dragging.current = [];
            setDrop(null);
            if (next !== objects) apply(next);
          }}
        >
          <button
            className="layer-name"
            onClick={(e) => choose([s.id], e.shiftKey)}
          >
            <Icon size={15} />
            <span>{s.name}</span>
          </button>
          <button
            title={s.hidden ? "Show layer" : "Hide layer"}
            onClick={() =>
              apply(
                objects.map((o) =>
                  o.id === s.id ? { ...o, hidden: !o.hidden } : o,
                ),
              )
            }
          >
            {s.hidden ? <EyeOff size={13} /> : <Eye size={13} />}
          </button>
          <button
            title={s.locked ? "Unlock" : "Lock"}
            onClick={() =>
              apply(
                objects.map((o) =>
                  o.id === s.id ? { ...o, locked: !o.locked } : o,
                ),
              )
            }
          >
            {s.locked ? <Lock size={13} /> : <Unlock size={13} />}
          </button>
        </div>
      );
    }
    const allHidden = shapes.every((s) => s.hidden),
      allLocked = shapes.every((s) => s.locked),
      open = !collapsed.has(n.id) || !!query;
    async function rename() {
      const name = (await studioPrompt("Group name", n.name))?.trim();
      if (name)
        apply(
          objects.map((s) => ({
            ...s,
            groupPath: s.groupPath?.map((g) =>
              g.id === n.id ? { ...g, name: name.slice(0, 200) } : g,
            ),
          })),
        );
    }
    return (
      <div key={n.id}>
        <div
          className={
            "layer-row group-row " +
            (ids.every((id) => selected.includes(id)) ? "selected" : "")
          }
          style={{ paddingLeft: 4 + depth * 12 }}
        >
          <button
            title={open ? "Collapse group" : "Expand group"}
            onClick={() =>
              setCollapsed((old) => {
                const next = new Set(old);
                next.has(n.id) ? next.delete(n.id) : next.add(n.id);
                return next;
              })
            }
          >
            {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          </button>
          <button
            className="group-name"
            onClick={(e) => choose(ids, e.shiftKey)}
            onDoubleClick={rename}
          >
            <Folder size={14} />
            <span>{n.name}</span>
          </button>
          <button
            title={allHidden ? "Show group" : "Hide group"}
            onClick={() =>
              apply(
                objects.map((s) =>
                  ids.includes(s.id) ? { ...s, hidden: !allHidden } : s,
                ),
              )
            }
          >
            {allHidden ? <EyeOff size={13} /> : <Eye size={13} />}
          </button>
          <button
            title={allLocked ? "Unlock group" : "Lock group"}
            onClick={() =>
              apply(
                objects.map((s) =>
                  ids.includes(s.id) ? { ...s, locked: !allLocked } : s,
                ),
              )
            }
          >
            {allLocked ? <Lock size={13} /> : <Unlock size={13} />}
          </button>
        </div>
        {open && n.children.map((c) => row(c, depth + 1))}
      </div>
    );
  }
  return <>{tree(objects).map((n) => row(n, 0))}</>;
}
