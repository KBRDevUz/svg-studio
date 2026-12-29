import { useRef, useState, useEffect, type PointerEvent as PE } from "react";
import {
  activeBoard,
  Document,
  Shape,
  Kind,
  Point,
  shape,
  pathFromPoints,
  polygonPoints,
  pathData,
  resize,
  interpolated,
  clamp,
} from "./model";
import { fillValue, gradientId } from "./format";
export type Tool =
  | "select"
  | "node"
  | "hand"
  | "rect"
  | "ellipse"
  | "line"
  | "polygon"
  | "star"
  | "pen"
  | "pencil"
  | "text";
export const toolNames: Record<Tool, string> = {
  select: "Selection",
  node: "Edit nodes",
  hand: "Hand",
  rect: "Rectangle",
  ellipse: "Ellipse",
  line: "Line",
  polygon: "Polygon",
  star: "Star",
  pen: "Pen",
  pencil: "Pencil",
  text: "Text",
};
function Artwork({ s }: { s: Shape }) {
  const f = s.fill;
  return (
    <g
      transform={`translate(${s.x} ${s.y}) rotate(${s.rotation} ${s.w / 2} ${s.h / 2})`}
      fill={fillValue(s)}
      stroke={s.stroke}
      strokeWidth={s.strokeWidth}
      opacity={s.opacity}
    >
      {f.kind !== "solid" && (
        <defs>
          {f.kind === "linear" ? (
            <linearGradient
              id={gradientId(s.id)}
              gradientTransform={`rotate(${f.angle} .5 .5)`}
            >
              {[...f.stops]
                .sort((a, b) => a.offset - b.offset)
                .map((t, i) => (
                  <stop key={i} offset={t.offset} stopColor={t.color} />
                ))}
            </linearGradient>
          ) : (
            <radialGradient id={gradientId(s.id)}>
              {[...f.stops]
                .sort((a, b) => a.offset - b.offset)
                .map((t, i) => (
                  <stop key={i} offset={t.offset} stopColor={t.color} />
                ))}
            </radialGradient>
          )}
        </defs>
      )}
      {s.kind === "rect" ? (
        <rect width={s.w} height={s.h} rx={s.radius} />
      ) : s.kind === "ellipse" ? (
        <ellipse cx={s.w / 2} cy={s.h / 2} rx={s.w / 2} ry={s.h / 2} />
      ) : s.kind === "line" ? (
        <line x2={s.w} y2={s.h} />
      ) : s.kind === "polygon" || s.kind === "star" ? (
        <polygon
          points={polygonPoints(
            s.w,
            s.h,
            s.kind === "star" ? 5 : 6,
            s.kind === "star",
          )
            .map((p) => p.x + "," + p.y)
            .join(" ")}
        />
      ) : s.kind === "path" ? (
        <path d={pathData(s)} />
      ) : (
        <text y={s.fontSize} fontSize={s.fontSize} fontFamily="sans-serif">
          {s.text}
        </text>
      )}
    </g>
  );
}
type Drag = {
  kind:
    | "move"
    | "resize"
    | "draw"
    | "pan"
    | "node"
    | "pencil"
    | "pen"
    | "handle";
  handle?: "in" | "out";
  start: Point;
  original: Shape[];
  id?: string;
  index?: number;
  points?: Point[];
  pan?: Point;
};
type Props = {
  doc: Document;
  selected: string[];
  select: (s: string[]) => void;
  apply: (objects: Shape[]) => void;
  tool: Tool;
  setTool: (t: Tool) => void;
  zoom: number;
  setZoom: (z: number) => void;
  grid: boolean;
  snap: boolean;
  time: number;
  preview: boolean;
  fitSignal: number;
};
export function Canvas({
  doc,
  selected,
  select,
  apply,
  tool,
  setTool,
  zoom,
  setZoom,
  grid,
  snap,
  time,
  preview,
  fitSignal,
}: Props) {
  const b = activeBoard(doc),
    root = useRef<SVGSVGElement>(null),
    space = useRef<HTMLDivElement>(null),
    [pan, setPan] = useState<Point>({ x: 0, y: 0 }),
    [draft, setDraft] = useState<Shape[] | null>(null),
    [pen, setPen] = useState<Point[]>([]),
    [size, setSize] = useState({ w: 800, h: 500 });
  const drag = useRef<Drag | null>(null),
    draftRef = useRef<Shape[] | null>(null);
  useEffect(() => {
    const el = space.current!;
    const observer = new ResizeObserver(() =>
      setSize({ w: el.clientWidth, h: el.clientHeight }),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    setPan({ x: 0, y: 0 });
    setZoom(
      clamp(
        Math.min((size.w - 100) / b.width, (size.h - 100) / b.height),
        0.05,
        4,
      ),
    );
  }, [fitSignal, b.id, size.w, size.h, b.width, b.height]);
  useEffect(() => {
    setPen([]);
    setDraft(null);
    draftRef.current = null;
    drag.current = null;
  }, [tool, b.id]);
  function point(e: PE | React.MouseEvent): Point {
    const r = root.current!.getBoundingClientRect();
    return {
      x: (e.clientX - r.left - size.w / 2 - pan.x) / zoom + b.width / 2,
      y: (e.clientY - r.top - size.h / 2 - pan.y) / zoom + b.height / 2,
    };
  }
  const round = (v: number) =>
    snap ? Math.round(v / 10) * 10 : Math.round(v * 10) / 10;
  const update = (objects: Shape[]) => {
    draftRef.current = objects;
    setDraft(objects);
  };
  function start(
    e: PE,
    id?: string,
    mode?: "resize" | "node" | "handle",
    index?: number,
    handle?: "in" | "out",
  ) {
    if (preview || (e.button !== 0 && e.button !== 1)) return;
    e.stopPropagation();
    const p = point(e);
    const s = b.objects.find((s) => s.id === id);
    if (s?.locked && (tool === "select" || tool === "node")) return;
    const capture = () => root.current!.setPointerCapture(e.pointerId);
    if (tool === "hand" || e.button === 1) {
      capture();
      drag.current = {
        kind: "pan",
        start: { x: e.clientX, y: e.clientY },
        original: b.objects,
        pan,
      };
      return;
    }
    if (tool === "pen") {
      capture();
      setPen((old) => [...old, { x: round(p.x), y: round(p.y) }]);
      drag.current = { kind: "pen", start: p, original: b.objects };
      return;
    }
    if (tool === "select" || tool === "node") {
      if (!s) {
        select([]);
        return;
      }
      const ids = mode
        ? selected
        : e.shiftKey
          ? selected.includes(s.id)
            ? selected.filter((i) => i !== s.id)
            : [...selected, s.id]
          : selected.includes(s.id)
            ? selected
            : [s.id];
      select(ids);
      if (!ids.includes(s.id)) return;
      capture();
      drag.current = {
        kind: mode ?? "move",
        start: p,
        original: b.objects,
        id,
        index,
        handle,
      };
      return;
    }
    capture();
    if (tool === "pencil") {
      drag.current = {
        kind: "pencil",
        start: p,
        original: b.objects,
        points: [p],
      };
      return;
    }
    const t = tool === "text" ? "text" : (tool as Kind);
    const next = shape(
      t,
      round(p.x),
      round(p.y),
      t === "text" ? 180 : 1,
      t === "text" ? 44 : 1,
    );
    select([next.id]);
    drag.current = { kind: "draw", start: p, original: b.objects, id: next.id };
    update([...b.objects, next]);
  }
  function move(e: PE) {
    const g = drag.current;
    if (!g) return;
    const p = point(e),
      dx = p.x - g.start.x,
      dy = p.y - g.start.y;
    if (g.kind === "pen") {
      if (Math.hypot(dx, dy) > 3 / zoom)
        setPen((old) =>
          old.map((a, i) =>
            i === old.length - 1
              ? { ...a, inX: -dx, inY: -dy, outX: dx, outY: dy }
              : a,
          ),
        );
      return;
    }
    if (g.kind === "handle") {
      update(
        g.original.map((s) =>
          s.id === g.id
            ? {
                ...s,
                points: s.points.map((v, i) =>
                  i === g.index
                    ? g.handle === "in"
                      ? {
                          ...v,
                          inX: round(p.x - s.x - v.x),
                          inY: round(p.y - s.y - v.y),
                        }
                      : {
                          ...v,
                          outX: round(p.x - s.x - v.x),
                          outY: round(p.y - s.y - v.y),
                        }
                    : v,
                ),
              }
            : s,
        ),
      );
      return;
    }
    if (g.kind === "pan") {
      setPan({
        x: g.pan!.x + e.clientX - g.start.x,
        y: g.pan!.y + e.clientY - g.start.y,
      });
      return;
    }
    if (g.kind === "move") {
      update(
        g.original.map((s) =>
          selected.includes(s.id) && !s.locked
            ? { ...s, x: round(s.x + dx), y: round(s.y + dy) }
            : s,
        ),
      );
      return;
    }
    if (g.kind === "resize") {
      update(
        g.original.map((s) =>
          s.id === g.id
            ? resize(
                s,
                Math.max(1, round(s.w + dx)),
                Math.max(1, round(s.h + dy)),
              )
            : s,
        ),
      );
      return;
    }
    if (g.kind === "node") {
      update(
        g.original.map((s) =>
          s.id === g.id
            ? {
                ...s,
                points: s.points.map((v, i) =>
                  i === g.index
                    ? { x: round(v.x + dx), y: round(v.y + dy) }
                    : v,
                ),
              }
            : s,
        ),
      );
      return;
    }
    if (g.kind === "pencil") {
      const pts = g.points!,
        last = pts[pts.length - 1];
      if (
        Math.hypot(p.x - last.x, p.y - last.y) > 2 / zoom &&
        pts.length < 5000
      )
        pts.push(p);
      if (pts.length > 1) update([...g.original, pathFromPoints(pts)]);
      return;
    }
    if (g.kind === "draw") {
      const s = draftRef.current?.find((s) => s.id === g.id);
      if (!s || s.kind === "text") return;
      if (tool === "line") {
        const line = pathFromPoints([g.start, p]);
        update([...g.original, { ...line, id: s.id, name: "Line" }]);
        return;
      }
      update([
        ...g.original,
        {
          ...s,
          x: round(Math.min(g.start.x, p.x)),
          y: round(Math.min(g.start.y, p.y)),
          w: Math.max(1, round(Math.abs(dx))),
          h: Math.max(1, round(Math.abs(dy))),
        },
      ]);
    }
  }
  function end() {
    const g = drag.current;
    drag.current = null;
    if (g && draftRef.current) {
      const next = draftRef.current;
      if (g.kind === "pencil") select([next[next.length - 1].id]);
      apply(next);
    }
    draftRef.current = null;
    setDraft(null);
  }
  function finishPen(closed = false) {
    if (pen.length > 1) {
      const s = pathFromPoints(pen, closed);
      apply([...b.objects, s]);
      select([s.id]);
      setPen([]);
      setTool("node");
    }
  }
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (tool === "pen" && e.key === "Enter") finishPen(e.shiftKey);
      if (e.key === "Escape") {
        setPen([]);
        setDraft(null);
        draftRef.current = null;
        drag.current = null;
      }
    };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, [pen, tool, b.objects]);
  const objects = draft ?? b.objects;
  const draw = preview
    ? objects.map((s) => interpolated(s, doc.tracks, time))
    : objects;
  return (
    <div className="canvas-area" ref={space}>
      <svg
        ref={root}
        className={"workspace-svg tool-" + tool}
        width="100%"
        height="100%"
        onPointerDown={(e) => start(e)}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={() => {
          drag.current = null;
          draftRef.current = null;
          setDraft(null);
        }}
        onDoubleClick={() => tool === "pen" && finishPen()}
        onWheel={(e) => {
          if (e.ctrlKey || e.metaKey)
            setZoom(clamp(zoom * (e.deltaY < 0 ? 1.1 : 0.9), 0.05, 8));
          else setPan((p) => ({ x: p.x - e.deltaX, y: p.y - e.deltaY }));
        }}
      >
        <defs>
          <pattern
            id="workspace-grid"
            width={20}
            height={20}
            patternUnits="userSpaceOnUse"
          >
            <circle cx="1" cy="1" r=".7" fill="var(--grid-dot)" />
          </pattern>
          <pattern
            id="board-grid"
            width="10"
            height="10"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M10 0H0V10"
              stroke="#dadbe5"
              strokeWidth=".45"
              fill="none"
            />
          </pattern>
        </defs>
        <rect
          width="100%"
          height="100%"
          fill="url(#workspace-grid)"
          pointerEvents="none"
        />
        <g
          transform={`translate(${size.w / 2 + pan.x} ${size.h / 2 + pan.y}) scale(${zoom}) translate(${-b.width / 2} ${-b.height / 2})`}
        >
          <text
            x="0"
            y={-12 / zoom}
            fill="var(--muted)"
            fontSize={12 / zoom}
            fontWeight="500"
            pointerEvents="none"
          >
            {b.name} · {b.width} × {b.height}
          </text>
          <rect
            width={b.width}
            height={b.height}
            fill="#fff"
            className="artboard-paper"
          />
          {grid && (
            <rect
              width={b.width}
              height={b.height}
              fill="url(#board-grid)"
              pointerEvents="none"
            />
          )}
          {draw
            .filter((s) => !s.hidden)
            .map((s) => (
              <g key={s.id} onPointerDown={(e) => start(e, s.id)}>
                <Artwork s={s} />
              </g>
            ))}
          {!preview &&
            objects
              .filter((s) => selected.includes(s.id) && !s.hidden && !s.locked)
              .map((s) => (
                <g
                  key={s.id}
                  transform={`translate(${s.x} ${s.y}) rotate(${s.rotation} ${s.w / 2} ${s.h / 2})`}
                >
                  <rect
                    width={s.w}
                    height={s.h}
                    fill="none"
                    stroke="#7659ff"
                    strokeWidth={1.3 / zoom}
                    pointerEvents="none"
                  />
                  {selected.length === 1 &&
                    tool === "select" &&
                    s.rotation === 0 &&
                    !s.d && (
                      <rect
                        x={s.w - 4 / zoom}
                        y={s.h - 4 / zoom}
                        width={8 / zoom}
                        height={8 / zoom}
                        fill="white"
                        stroke="#7659ff"
                        strokeWidth={1.5 / zoom}
                        className="resize-handle"
                        onPointerDown={(e) => start(e, s.id, "resize")}
                      />
                    )}
                  {tool === "node" &&
                    s.rotation === 0 &&
                    s.points.map((p, i) => (
                      <g key={i}>
                        {(["in", "out"] as const).map((side) => {
                          const dx = side === "in" ? p.inX : p.outX,
                            dy = side === "in" ? p.inY : p.outY;
                          if (dx === undefined || dy === undefined) return null;
                          return (
                            <g key={side}>
                              <line
                                x1={p.x}
                                y1={p.y}
                                x2={p.x + dx}
                                y2={p.y + dy}
                                stroke="#7659ff"
                                strokeWidth={1 / zoom}
                                pointerEvents="none"
                              />
                              <circle
                                cx={p.x + dx}
                                cy={p.y + dy}
                                r={3.5 / zoom}
                                fill="#7659ff"
                                className="node-handle"
                                onPointerDown={(e) =>
                                  start(e, s.id, "handle", i, side)
                                }
                              />
                            </g>
                          );
                        })}
                        <circle
                          cx={p.x}
                          cy={p.y}
                          r={4 / zoom}
                          fill="white"
                          stroke="#7659ff"
                          strokeWidth={1.5 / zoom}
                          className="node-handle"
                          onPointerDown={(e) => start(e, s.id, "node", i)}
                        />
                      </g>
                    ))}
                </g>
              ))}
          {pen.length > 0 && (
            <g pointerEvents="none">
              <path
                d={pathData({ ...shape("path", 0, 0, 1, 1), points: pen })}
                fill="none"
                stroke="#7659ff"
                strokeWidth={1.5 / zoom}
              />
              {pen.map((p, i) => (
                <circle
                  key={i}
                  cx={p.x}
                  cy={p.y}
                  r={4 / zoom}
                  fill="white"
                  stroke="#7659ff"
                  strokeWidth={1.5 / zoom}
                />
              ))}
            </g>
          )}
        </g>
      </svg>
      {tool === "pen" && (
        <div className="canvas-hint">
          Click nodes, drag for curves · Enter to finish · Shift + Enter to
          close{" "}
          <button onClick={() => finishPen(false)} disabled={pen.length < 2}>
            Finish
          </button>
          <button onClick={() => finishPen(true)} disabled={pen.length < 2}>
            Close
          </button>
        </div>
      )}
    </div>
  );
}
