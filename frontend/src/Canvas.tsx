import {
  useRef,
  useState,
  useEffect,
  useMemo,
  type PointerEvent as PE,
} from "react";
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
import { Artwork } from "./Artwork";
import { shapeTransform } from "./renderStyle";
import { SceneIndex, hitShape, renderViewport } from "./renderCanvas";
import { GpuRenderer, type RendererStatus } from "./renderGpu";
import { WebGpuRenderer } from "./renderWebGpu";
import { localPoint } from "./curveMath";
import { groupMembers } from "./geometry";
import { makeBrushStroke } from "./brush";
import {
  parametric,
  type ParametricKind,
  insertNode,
  removeNode,
  smoothNodes,
  cornerNode,
  splitPath,
} from "./pathEditing";
import type { BrushConfig, BrushSample } from "./brushTypes";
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
  | "brush"
  | "eyedropper"
  | "bucket"
  | ParametricKind
  | "measure"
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
  brush: "Brush",
  eyedropper: "Eyedropper",
  bucket: "Fill bucket",
  rounded: "Rounded rectangle",
  circle: "Circle",
  triangle: "Triangle",
  spiral: "Spiral",
  arc: "Arc",
  ring: "Ring",
  measure: "Measure",
  text: "Text",
};
type Drag = {
  kind:
    | "move"
    | "resize"
    | "draw"
    | "pan"
    | "node"
    | "pencil"
    | "brush"
    | "pen"
    | "handle"
    | "measure";
  handle?: "in" | "out";
  start: Point;
  original: Shape[];
  id?: string;
  ids?: string[];
  index?: number;
  points?: Point[];
  samples?: BrushSample[];
  seed?: number;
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
  brush: BrushConfig;
  brushColor: string;
  onSample: (color: string) => void;
  renderer?: "svg" | "canvas" | "gpu" | "webgpu";
  onRendererStatus?: (value: string) => void;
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
  brush,
  brushColor,
  onSample,
  renderer = "svg",
  onRendererStatus,
}: Props) {
  const b = activeBoard(doc),
    root = useRef<SVGSVGElement>(null),
    raster = useRef<HTMLCanvasElement>(null),
    gpuCanvas = useRef<HTMLCanvasElement>(null),
    gpu = useRef<GpuRenderer | null>(null),
    webGpuCanvas = useRef<HTMLCanvasElement>(null),
    webGpu = useRef<WebGpuRenderer | null>(null),
    [webGpuReady, setWebGpuReady] = useState(false),
    [gpuStatus, setGpuStatus] = useState<RendererStatus | null>(null),
    [gpuError, setGpuError] = useState(""),
    [gpuRetry, setGpuRetry] = useState(0),
    space = useRef<HTMLDivElement>(null),
    [pan, setPan] = useState<Point>({ x: 0, y: 0 }),
    [draft, setDraft] = useState<Shape[] | null>(null),
    [pen, setPen] = useState<Point[]>([]),
    [size, setSize] = useState({ w: 800, h: 500 }),
    [anchor, setAnchor] = useState<{ id: string; index: number } | null>(null),
    [measurement, setMeasurement] = useState<{ a: Point; b: Point } | null>(
      null,
    ),
    [nodeMessage, setNodeMessage] = useState(""),
    [imageRevision, setImageRevision] = useState(0);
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
    setAnchor(null);
    setMeasurement(null);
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
    if (
      !id &&
      renderer !== "svg" &&
      ["select", "node", "eyedropper", "bucket"].includes(tool)
    )
      id = hitShape(sceneIndex, p, 4 / zoom)?.id;
    const s = b.objects.find((s) => s.id === id);
    if (s?.locked && (tool === "select" || tool === "node")) return;
    const capture = () => root.current!.setPointerCapture(e.pointerId);
    if (tool === "eyedropper") {
      if (s) {
        const color =
          s.fill.kind === "solid" ? s.fill.color : s.fill.stops[0].color;
        if (color !== "none") onSample(color);
        else if (s.stroke !== "none") onSample(s.stroke);
      }
      return;
    }
    if (tool === "bucket") {
      if (s && !s.locked) {
        apply(
          b.objects.map((o) =>
            o.id === s.id
              ? { ...o, fill: { kind: "solid", color: brushColor } }
              : o,
          ),
        );
        select([s.id]);
      }
      return;
    }

    if (tool === "measure") {
      capture();
      setMeasurement({ a: p, b: p });
      drag.current = { kind: "measure", start: p, original: b.objects };
      return;
    }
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
            : tool === "select"
              ? groupMembers(b.objects, s)
              : [s.id];
      select(ids);
      if (mode === "node" || mode === "handle")
        setAnchor({ id: s.id, index: index! });
      else setAnchor(null);
      if (!ids.includes(s.id)) return;
      capture();
      drag.current = {
        kind: mode ?? "move",
        start: p,
        original: b.objects,
        id,
        ids,
        index,
        handle,
      };
      return;
    }
    capture();
    if (tool === "brush") {
      const sample = {
        ...p,
        pressure: e.pointerType === "pen" ? e.pressure : 1,
        tilt: e.tiltX ?? 0,
      };
      const seed = Math.floor(Math.random() * 0xffffffff);
      const next = makeBrushStroke([sample], brush, brushColor, seed);
      drag.current = {
        kind: "brush",
        start: p,
        original: b.objects,
        samples: [sample],
        seed,
        id: next.id,
      };
      update([...b.objects, next]);
      return;
    }
    if (tool === "pencil") {
      drag.current = {
        kind: "pencil",
        start: p,
        original: b.objects,
        points: [p],
      };
      return;
    }
    const parametricTool = [
      "rounded",
      "circle",
      "triangle",
      "spiral",
      "arc",
      "ring",
    ].includes(tool);
    const t = parametricTool
      ? "path"
      : tool === "text"
        ? "text"
        : (tool as Kind);
    const next = parametricTool
      ? parametric(tool as ParametricKind, round(p.x), round(p.y), 1, 1)
      : shape(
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
    if (g.kind === "measure") {
      setMeasurement({ a: g.start, b: p });
      return;
    }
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
                          inX: round(localPoint(s, p).x - v.x),
                          inY: round(localPoint(s, p).y - v.y),
                        }
                      : {
                          ...v,
                          outX: round(localPoint(s, p).x - v.x),
                          outY: round(localPoint(s, p).y - v.y),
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
          (g.ids ?? selected).includes(s.id) && !s.locked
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
                Math.max(
                  1,
                  round(s.w + localPoint(s, p).x - localPoint(s, g.start).x),
                ),
                Math.max(
                  1,
                  round(s.h + localPoint(s, p).y - localPoint(s, g.start).y),
                ),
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
                    ? {
                        ...v,
                        x: round(
                          v.x + localPoint(s, p).x - localPoint(s, g.start).x,
                        ),
                        y: round(
                          v.y + localPoint(s, p).y - localPoint(s, g.start).y,
                        ),
                      }
                    : v,
                ),
              }
            : s,
        ),
      );
      return;
    }
    if (g.kind === "brush") {
      const samples = g.samples!,
        last = samples[samples.length - 1];
      if (
        samples.length < 5000 &&
        Math.hypot(p.x - last.x, p.y - last.y) > 1 / zoom
      ) {
        samples.push({
          ...p,
          pressure: e.pointerType === "pen" ? e.pressure : 1,
          tilt: e.tiltX ?? 0,
        });
        const next = makeBrushStroke(samples, brush, brushColor, g.seed);
        update([...g.original, { ...next, id: g.id! }]);
      }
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
      if (
        ["rounded", "circle", "triangle", "spiral", "arc", "ring"].includes(
          tool,
        )
      ) {
        const next = parametric(
          tool as ParametricKind,
          round(Math.min(g.start.x, p.x)),
          round(Math.min(g.start.y, p.y)),
          Math.max(1, round(Math.abs(dx))),
          Math.max(1, round(Math.abs(dy))),
        );
        update([...g.original, { ...next, id: s.id }]);
        return;
      }
      if (tool === "line") {
        const line = pathFromPoints([g.start, p]);
        update([...g.original, { ...line, id: s.id, name: "Line" }]);
        return;
      }
      const w = e.shiftKey
          ? Math.max(Math.abs(dx), Math.abs(dy))
          : Math.abs(dx),
        h = e.shiftKey ? w : Math.abs(dy);
      update([
        ...g.original,
        {
          ...s,
          x: round(
            e.altKey ? g.start.x - w : dx < 0 ? g.start.x - w : g.start.x,
          ),
          y: round(
            e.altKey ? g.start.y - h : dy < 0 ? g.start.y - h : g.start.y,
          ),
          w: Math.max(1, round(w * (e.altKey ? 2 : 1))),
          h: Math.max(1, round(h * (e.altKey ? 2 : 1))),
        },
      ]);
    }
  }
  function end() {
    const g = drag.current;
    drag.current = null;
    if (g && draftRef.current) {
      const next = draftRef.current;
      if (g.kind === "pencil" || g.kind === "brush")
        select([next[next.length - 1].id]);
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
      if (
        document.querySelector('[role="dialog"]') ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      )
        return;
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
  const draw = useMemo(
    () =>
      preview ? objects.map((s) => interpolated(s, doc.tracks, time)) : objects,
    [preview, objects, doc.tracks, time],
  );
  const sceneIndex = useMemo(() => new SceneIndex(draw), [draw]);
  useEffect(() => {
    setGpuError("");
    setGpuStatus(null);
    if (renderer !== "gpu" || !gpuCanvas.current) return;
    const element = gpuCanvas.current;
    const restored = () => setGpuRetry((v) => v + 1);
    element.addEventListener("webglcontextrestored", restored);
    try {
      gpu.current = new GpuRenderer(element, () =>
        setImageRevision((v) => v + 1),
      );
    } catch (err) {
      setGpuError(String(err));
    }
    return () => {
      element.removeEventListener("webglcontextrestored", restored);
      gpu.current?.dispose();
      gpu.current = null;
    };
  }, [renderer, gpuRetry]);
  useEffect(() => {
    setWebGpuReady(false);
    if (renderer !== "webgpu" || !webGpuCanvas.current) return;
    let active = true;
    void WebGpuRenderer.create(
      webGpuCanvas.current,
      () => {
        if (active) setImageRevision((v) => v + 1);
      },
      (reason) => {
        if (active) setGpuError(reason);
      },
    )
      .then((r) => {
        if (!active) {
          r.dispose();
          return;
        }
        webGpu.current = r;
        setWebGpuReady(true);
      })
      .catch((e) => {
        if (active) setGpuError(String(e));
      });
    return () => {
      active = false;
      webGpu.current?.dispose();
      webGpu.current = null;
    };
  }, [renderer, gpuRetry]);
  useEffect(() => {
    if (renderer === "svg") {
      onRendererStatus?.("SVG");
      return;
    }
    const id = requestAnimationFrame(() => {
      const view = { width: size.w, height: size.h, zoom, pan, grid };
      const ready = () => setImageRevision((v) => v + 1);
      if (renderer === "webgpu" && webGpu.current && webGpuReady && !gpuError) {
        try {
          const st = webGpu.current.render(b, sceneIndex, view, ready);
          setGpuStatus(st);
          onRendererStatus?.(
            st.backend + " · " + st.direct + " GPU / " + st.raster + " raster",
          );
          return;
        } catch (e) {
          setGpuError(String(e));
        }
      }
      if (renderer === "gpu" && gpu.current && !gpuError) {
        try {
          const st = gpu.current.render(b, sceneIndex, view, ready);
          setGpuStatus(st);
          onRendererStatus?.(
            st.backend + " · " + st.direct + " GPU / " + st.raster + " raster",
          );
          return;
        } catch (err) {
          setGpuError(String(err));
        }
      }
      if (raster.current)
        renderViewport(raster.current, b, sceneIndex, view, ready);
      onRendererStatus?.(
        renderer === "gpu" || renderer === "webgpu"
          ? "Canvas2D fallback"
          : "Canvas2D",
      );
    });
    return () => cancelAnimationFrame(id);
  }, [
    renderer,
    b,
    sceneIndex,
    size,
    zoom,
    pan,
    grid,
    imageRevision,
    gpuError,
    gpuRetry,
    webGpuReady,
  ]);

  return (
    <div
      className={"canvas-area " + (renderer !== "svg" ? "canvas2d-mode" : "")}
      ref={space}
    >
      {renderer === "gpu" && (
        <canvas
          aria-label="WebGL2 artwork renderer"
          className="raster-viewport"
          ref={gpuCanvas}
          style={{ visibility: gpuError ? "hidden" : "visible" }}
          data-direct={gpuStatus?.direct ?? 0}
          data-raster={gpuStatus?.raster ?? 0}
        />
      )}
      {renderer === "webgpu" && (
        <canvas
          aria-label="WebGPU artwork renderer"
          className="raster-viewport"
          ref={webGpuCanvas}
          style={{
            visibility:
              webGpuReady && !gpuError && gpuStatus?.backend === "WebGPU"
                ? "visible"
                : "hidden",
          }}
          data-direct={gpuStatus?.backend === "WebGPU" ? gpuStatus.direct : 0}
          data-raster={gpuStatus?.backend === "WebGPU" ? gpuStatus.raster : 0}
          data-bitmap-direct={gpuStatus?.textureCache?.directBitmaps ?? 0}
          data-texture-entries={gpuStatus?.textureCache?.entries ?? 0}
          data-texture-uploads={gpuStatus?.textureCache?.uploads ?? 0}
          data-texture-hits={gpuStatus?.textureCache?.hits ?? 0}
          data-texture-bytes={gpuStatus?.textureCache?.bytes ?? 0}
          title={
            gpuStatus?.textureCache
              ? `WebGPU bitmap cache · ${gpuStatus.textureCache.entries} textures · ${(gpuStatus.textureCache.bytes / 1048576).toFixed(1)} MiB · ${gpuStatus.textureCache.hits} hits`
              : undefined
          }
        />
      )}
      {renderer !== "svg" && (
        <canvas
          aria-label="Canvas2D artwork renderer"
          className="raster-viewport"
          ref={raster}
          style={{
            visibility:
              (renderer === "gpu" ||
                (renderer === "webgpu" &&
                  webGpuReady &&
                  gpuStatus?.backend === "WebGPU")) &&
              !gpuError
                ? "hidden"
                : "visible",
          }}
        />
      )}
      {(renderer === "gpu" || renderer === "webgpu") &&
        (gpuError ||
          gpuStatus?.reason ||
          (renderer === "webgpu" && !webGpuReady)) && (
          <div
            className="gpu-notice"
            role="status"
            title={gpuError || gpuStatus?.reason}
          >
            {gpuError
              ? "GPU unavailable; Canvas2D fallback"
              : (gpuStatus?.reason ?? "Initializing WebGPU…")}
            {gpuError && renderer === "webgpu" && (
              <button onClick={() => setGpuRetry((v) => v + 1)}>
                Retry GPU
              </button>
            )}
          </div>
        )}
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
          fill={renderer !== "svg" ? "none" : "url(#workspace-grid)"}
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
            fill={renderer !== "svg" ? "transparent" : (b.background ?? "#fff")}
            opacity={b.backgroundOpacity ?? 1}
            className="artboard-paper"
          />
          {renderer === "svg" && grid && (
            <rect
              width={b.width}
              height={b.height}
              fill="url(#board-grid)"
              pointerEvents="none"
            />
          )}
          {renderer === "svg" &&
            draw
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
                <g key={s.id} transform={shapeTransform(s)}>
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
          {measurement && (
            <g pointerEvents="none">
              <line
                x1={measurement.a.x}
                y1={measurement.a.y}
                x2={measurement.b.x}
                y2={measurement.b.y}
                stroke="#7659ff"
                strokeWidth={1.5 / zoom}
                strokeDasharray={`${5 / zoom} ${3 / zoom}`}
              />
              <circle
                cx={measurement.a.x}
                cy={measurement.a.y}
                r={3 / zoom}
                fill="#7659ff"
              />
              <circle
                cx={measurement.b.x}
                cy={measurement.b.y}
                r={3 / zoom}
                fill="#7659ff"
              />
            </g>
          )}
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
      {measurement && tool === "measure" && (
        <div className="canvas-hint">
          Distance{" "}
          {Math.hypot(
            measurement.b.x - measurement.a.x,
            measurement.b.y - measurement.a.y,
          ).toFixed(2)}{" "}
          px · X {(measurement.b.x - measurement.a.x).toFixed(1)} · Y{" "}
          {(measurement.b.y - measurement.a.y).toFixed(1)} · Angle{" "}
          {(
            (Math.atan2(
              measurement.b.y - measurement.a.y,
              measurement.b.x - measurement.a.x,
            ) *
              180) /
            Math.PI
          ).toFixed(1)}
          °
        </div>
      )}
      {tool === "node" && anchor && (
        <div className="canvas-hint node-toolbar">
          {(["Insert", "Remove", "Smooth", "Corner", "Split"] as const).map(
            (name) => (
              <button
                key={name}
                onClick={() => {
                  try {
                    const s = b.objects.find((s) => s.id === anchor.id);
                    if (!s || s.locked || s.d || s.regions) return;
                    const next =
                      name === "Insert"
                        ? [insertNode(s, anchor.index)]
                        : name === "Remove"
                          ? [removeNode(s, anchor.index)]
                          : name === "Smooth"
                            ? [smoothNodes(s, anchor.index)]
                            : name === "Corner"
                              ? [cornerNode(s, anchor.index)]
                              : splitPath(s, anchor.index);
                    apply(
                      b.objects.flatMap((o) => (o.id === s.id ? next : [o])),
                    );
                    setNodeMessage("");
                    setAnchor(null);
                  } catch (e) {
                    setNodeMessage(String(e));
                  }
                }}
              >
                {name}
              </button>
            ),
          )}
          {nodeMessage && <span>{nodeMessage}</span>}
        </div>
      )}
    </div>
  );
}
