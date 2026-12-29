import { useEffect, useRef, useState, type PointerEvent } from "react";
import {
  Brush,
  Undo2,
  Redo2,
  PaintBucket,
  Pipette,
  Eraser,
  Pencil,
  Droplets,
  Focus,
  Sun,
  Moon,
  Copy,
  SquareDashed,
  Blend,
  ScanLine,
  X,
  Check,
  Circle,
  Square,
  Move,
  Wand2,
  Lasso,
  SprayCan,
  CircleDot,
  Grid2X2,
  Palette,
  SlidersHorizontal,
  Highlighter,
  Minus,
  Aperture,
  Sparkles,
  Contrast,
} from "lucide-react";
import { Board, Shape, shape, solid } from "./model";
import { DialogShell } from "./WorkspaceDialogs";
import {
  RasterSurface,
  RasterTool,
  RasterBrush,
  PixelPoint,
  pixelColor,
  colorHex,
  surfaceSize,
} from "./rasterPaint";
import { validateImageData } from "./images";
const tools = [
  ["brush", "Brush", Brush],
  ["pencil", "Pixel pencil", Pencil],
  ["eraser", "Eraser", Eraser],
  ["smudge", "Smudge", Droplets],
  ["blur", "Blur", Blend],
  ["sharpen", "Sharpen", Focus],
  ["dodge", "Dodge", Sun],
  ["burn", "Burn", Moon],
  ["clone", "Clone stamp", Copy],
  ["fill", "Flood fill", PaintBucket],
  ["sample", "Eyedropper", Pipette],
  ["select", "Rectangular selection", SquareDashed],
  ["gradient", "Linear gradient", ScanLine],
  ["airbrush", "Airbrush", SprayCan],
  ["marker", "Marker", Highlighter],
  ["chalk", "Chalk", Pencil],
  ["spray", "Spray", Sparkles],
  ["sponge", "Sponge", Droplets],
  ["desaturate", "Desaturate", Palette],
  ["saturate", "Saturate", Palette],
  ["healing", "Healing brush", Wand2],
  ["pixelate", "Pixelate", Grid2X2],
  ["replace", "Color replacement", Palette],
  ["line", "Line", Minus],
  ["rectangle", "Rectangle outline", Square],
  ["ellipse", "Ellipse outline", Circle],
  ["rect-fill", "Filled rectangle", Square],
  ["ellipse-fill", "Filled ellipse", CircleDot],
  ["radial-gradient", "Radial gradient", Aperture],
  ["angle-gradient", "Angle gradient", Aperture],
  ["lasso", "Lasso selection", Lasso],
  ["ellipse-select", "Elliptical selection", Circle],
  ["wand", "Magic wand", Wand2],
  ["move-selection", "Move selected pixels", Move],
  ["pattern", "Pattern brush", Grid2X2],
  ["noise", "Noise brush", Sparkles],
  ["contrast", "Contrast brush", Contrast],
  ["threshold", "Threshold brush", SlidersHorizontal],
] as const;
const categories = [
  [
    "Painting",
    [
      "brush",
      "pencil",
      "airbrush",
      "marker",
      "chalk",
      "spray",
      "pattern",
      "eraser",
    ],
  ],
  [
    "Retouching",
    [
      "smudge",
      "blur",
      "sharpen",
      "dodge",
      "burn",
      "sponge",
      "desaturate",
      "saturate",
      "clone",
      "healing",
      "pixelate",
      "replace",
      "noise",
      "contrast",
      "threshold",
    ],
  ],
  [
    "Fill & geometry",
    [
      "fill",
      "gradient",
      "radial-gradient",
      "angle-gradient",
      "line",
      "rectangle",
      "ellipse",
      "rect-fill",
      "ellipse-fill",
    ],
  ],
  [
    "Selection & sampling",
    ["sample", "select", "lasso", "ellipse-select", "wand", "move-selection"],
  ],
] as const;
const selections = ["select", "ellipse-select", "lasso"];
const gradients = ["gradient", "radial-gradient", "angle-gradient"];
const shapes = ["line", "rectangle", "ellipse", "rect-fill", "ellipse-fill"];
const deferred = [...selections, ...gradients, ...shapes, "move-selection"];
type Props = {
  board: Board;
  layer?: Shape;
  initialColor: string;
  close: () => void;
  apply: (s: Shape) => void;
};
export function RasterPaintStudio({
  board,
  layer,
  initialColor,
  close,
  apply,
}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null),
    engine = useRef<RasterSurface | null>(null),
    drag = useRef<{
      start: PixelPoint;
      last: PixelPoint;
      brush: RasterBrush;
      points: PixelPoint[];
    } | null>(null);
  const [tool, setTool] = useState<RasterTool>("brush"),
    [color, setColor] = useState(
      initialColor.length === 7 ? initialColor : "#8470ef",
    ),
    [secondary, setSecondary] = useState("#ffffff"),
    [size, setSize] = useState(36),
    [opacity, setOpacity] = useState(1),
    [hardness, setHardness] = useState(0.65),
    [flow, setFlow] = useState(0.7),
    [spacing, setSpacing] = useState(0.13),
    [pressure, setPressure] = useState(true),
    [tolerance, setTolerance] = useState(28),
    [zoom, setZoom] = useState(1),
    [ready, setReady] = useState(false),
    [error, setError] = useState(""),
    [revision, setRevision] = useState(0),
    [cloneSource, setCloneSource] = useState<PixelPoint>(),
    [selectionDraft, setSelectionDraft] = useState<{
      a: PixelPoint;
      b: PixelPoint;
    } | null>(null);
  const dirtyRef = useRef(false);
  const refresh = () => {
    const e = engine.current,
      c = canvas.current;
    if (!e || !c) return;
    if (c.width !== e.width) c.width = e.width;
    if (c.height !== e.height) c.height = e.height;
    const ctx = c.getContext("2d")!;
    const d = e.takeDirty();
    if (d)
      ctx.putImageData(
        new ImageData(e.pixels, e.width, e.height),
        0,
        0,
        d.x,
        d.y,
        d.w,
        d.h,
      );
    setRevision((v) => v + 1);
  };
  useEffect(() => {
    let live = true;
    async function load() {
      try {
        let width = board.width,
          height = board.height,
          source: ImageBitmap | undefined;
        if (layer?.imageData) {
          const match =
            /^data:(image\/(?:png|jpeg|webp|gif));base64,(.*)$/.exec(
              layer.imageData,
            );
          if (!match) throw Error("Invalid image layer");
          const blob = new Blob(
            [Uint8Array.from(atob(match[2]), (v) => v.charCodeAt(0))],
            { type: match[1] },
          );
          source = await createImageBitmap(blob);
          width = source.width;
          height = source.height;
        }
        const dim = surfaceSize(width, height);
        if (!live) {
          source?.close();
          return;
        }
        let initial: Uint8ClampedArray | undefined;
        if (source) {
          const c = document.createElement("canvas");
          c.width = dim.w;
          c.height = dim.h;
          const ctx = c.getContext("2d")!;
          ctx.drawImage(source, 0, 0, dim.w, dim.h);
          initial = ctx.getImageData(0, 0, dim.w, dim.h).data;
          source.close();
        }
        engine.current = new RasterSurface(dim.w, dim.h, initial);
        setReady(true);
        requestAnimationFrame(() => live && refresh());
        if (dim.w !== Math.round(width) || dim.h !== Math.round(height))
          setError(
            "Working surface scaled to " +
              dim.w +
              " × " +
              dim.h +
              " px. Original layer is unchanged until Apply.",
          );
      } catch (e) {
        if (live) setError(String(e));
      }
    }
    void load();
    return () => {
      live = false;
      engine.current = null;
    };
  }, []);
  useEffect(() => {
    if (ready) refresh();
  }, [ready]);
  const point = (e: PointerEvent<HTMLCanvasElement>): PixelPoint => {
    const r = e.currentTarget.getBoundingClientRect(),
      s = engine.current!;
    return {
      x: Math.max(
        0,
        Math.min(s.width - 0.001, ((e.clientX - r.left) * s.width) / r.width),
      ),
      y: Math.max(
        0,
        Math.min(s.height - 0.001, ((e.clientY - r.top) * s.height) / r.height),
      ),
      pressure: e.pointerType === "pen" ? e.pressure : 1,
    };
  };
  const finish = () => {
    const s = engine.current;
    if (!s || !drag.current) return;
    const d = drag.current;
    drag.current = null;
    const tool = d.brush.tool;
    if (tool === "select") s.setSelection(d.start, d.last);
    else if (tool === "ellipse-select") s.setEllipseSelection(d.start, d.last);
    else if (tool === "lasso") s.setLasso(d.points);
    else {
      if (gradients.includes(tool))
        s.gradient(
          d.start,
          d.last,
          d.brush.color,
          pixelColor(secondary),
          opacity,
          tool as "gradient" | "radial-gradient" | "angle-gradient",
        );
      else if (shapes.includes(tool)) s.drawShape(d.start, d.last, d.brush);
      else if (tool === "move-selection")
        s.moveSelection(d.last.x - d.start.x, d.last.y - d.start.y);
      dirtyRef.current = s.commit() || dirtyRef.current;
    }
    setSelectionDraft(null);
    refresh();
  };
  const start = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 || !engine.current) return;
    const s = engine.current,
      p = point(e);
    e.preventDefault();
    if (tool === "sample") {
      setColor(colorHex(s.sample(p.x, p.y)));
      return;
    }
    if (["clone", "healing"].includes(tool) && (e.altKey || !cloneSource)) {
      setCloneSource(p);
      setError(
        "Clone source set. Paint to copy pixels; Alt-click to choose another source.",
      );
      return;
    }
    const brush: RasterBrush = {
      tool,
      color: pixelColor(color),
      size: tool === "pencil" ? Math.max(1, Math.round(size)) : size,
      opacity,
      hardness,
      flow,
      spacing,
      pressure,
      cloneSource,
      cloneStart: p,
      secondary: pixelColor(secondary),
      targetColor: s.sample(p.x, p.y),
      tolerance,
    };
    if (tool === "wand") {
      s.selectColor(p, tolerance);
      refresh();
      return;
    }
    if (tool === "move-selection" && !s.selection) {
      setError("Select pixels first.");
      return;
    }
    if (tool === "fill") {
      s.begin();
      s.fill(p, brush.color, tolerance, opacity);
      dirtyRef.current = s.commit() || dirtyRef.current;
      refresh();
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { start: p, last: p, brush, points: [p] };
    if (selections.includes(tool)) {
      setSelectionDraft({ a: p, b: p });
      return;
    }
    s.begin(
      ["clone", "healing", "blur", "sharpen", "pixelate", "replace"].includes(
        tool,
      ),
    );
    if (!deferred.includes(tool)) {
      s.dab(p, brush);
      refresh();
    }
  };
  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current,
      s = engine.current;
    if (!d || !s) return;
    const p = point(e);
    if (d.brush.tool === "lasso" && d.points.length < 2048) d.points.push(p);
    if (selections.includes(d.brush.tool) || shapes.includes(d.brush.tool))
      setSelectionDraft({ a: d.start, b: p });
    else if (!deferred.includes(d.brush.tool)) {
      s.stroke(d.last, p, d.brush);
      refresh();
    }
    d.last = p;
  };
  const cancel = () => {
    engine.current?.cancel();
    drag.current = null;
    setSelectionDraft(null);
    refresh();
  };
  const edit = (mode: Parameters<RasterSurface["filter"]>[0]) => {
    const s = engine.current;
    if (!s) return;
    s.begin();
    s.filter(mode, pixelColor(color));
    dirtyRef.current = s.commit() || dirtyRef.current;
    refresh();
  };
  const undo = () => {
    engine.current?.undo();
    refresh();
  };
  const redo = () => {
    engine.current?.redo();
    refresh();
  };
  function save() {
    try {
      const c = canvas.current;
      if (!c || !engine.current) throw Error("Paint layer unavailable");
      finish();
      const data = c.toDataURL("image/png");
      if (!validateImageData(data))
        throw Error(
          "PNG exceeds embedded image budget; reduce the surface or simplify pixels.",
        );
      const s = layer
        ? { ...layer, imageData: data }
        : {
            ...shape("image", 0, 0, board.width, board.height),
            name: "Raster paint",
            fill: solid("none"),
            stroke: "none",
            imageData: data,
          };
      apply(s);
    } catch (e) {
      setError(String(e));
    }
  }
  const s = engine.current,
    outline = selectionDraft ? null : s?.selectionOutline(),
    sel = selectionDraft
      ? {
          x: Math.min(selectionDraft.a.x, selectionDraft.b.x),
          y: Math.min(selectionDraft.a.y, selectionDraft.b.y),
          w: Math.abs(selectionDraft.a.x - selectionDraft.b.x),
          h: Math.abs(selectionDraft.a.y - selectionDraft.b.y),
        }
      : s?.selection;
  return (
    <DialogShell
      title={layer ? "Edit raster layer" : "Raster Paint Studio"}
      icon={<Brush size={18} />}
      close={() => {
        if (!dirtyRef.current || confirm("Discard unapplied raster changes?"))
          close();
      }}
      wide
    >
      <div
        className="paint-studio"
        data-revision={revision}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
            e.preventDefault();
            e.stopPropagation();
            e.shiftKey ? redo() : undo();
          }
        }}
      >
        <div className="paint-top">
          <span>
            {s
              ? s.width + " × " + s.height + " px · RGBA8"
              : "Loading surface…"}
          </span>
          <button
            title="Undo raster edit"
            disabled={!s?.canUndo}
            onClick={undo}
          >
            <Undo2 size={16} />
          </button>
          <button
            title="Redo raster edit"
            disabled={!s?.canRedo}
            onClick={redo}
          >
            <Redo2 size={16} />
          </button>
          <label>
            Zoom{" "}
            <select
              aria-label="Paint zoom"
              value={zoom}
              onChange={(e) => setZoom(+e.target.value)}
            >
              {[0.5, 0.75, 1, 1.5, 2, 4].map((v) => (
                <option value={v} key={v}>
                  {Math.round(v * 100)}%
                </option>
              ))}
            </select>
          </label>
          <div className="spacer" />
          <button
            disabled={!s}
            onClick={() => {
              if (s) s.deselect();
              refresh();
            }}
          >
            Deselect
          </button>
          <button className="primary" disabled={!ready} onClick={save}>
            <Check size={15} /> Apply layer
          </button>
        </div>
        <div className="paint-body">
          <nav aria-label="Raster tools" className="paint-tools">
            {tools.map(([id, label, Icon]) => (
              <button
                key={id}
                title={label}
                aria-label={label}
                className={tool === id ? "active" : ""}
                onClick={() => {
                  setTool(id);
                  setError("");
                }}
              >
                <Icon size={19} />
              </button>
            ))}
          </nav>
          <div className="paint-stage">
            <div
              className="paint-surface"
              style={{
                width: s ? Math.min(s.width, 720) * zoom : 500,
                aspectRatio: s ? s.width + "/" + s.height : "3/2",
              }}
            >
              <canvas
                ref={canvas}
                aria-label="Editable raster canvas"
                onPointerDown={start}
                onPointerMove={move}
                onPointerUp={finish}
                onPointerCancel={cancel}
              />
              {outline && s && (
                <svg
                  className="paint-mask-outline"
                  viewBox={`0 0 ${s.width} ${s.height}`}
                  aria-hidden="true"
                >
                  <path
                    d={outline}
                    stroke="#222"
                    strokeWidth="2.5"
                    fill="none"
                    vectorEffect="non-scaling-stroke"
                  />
                  <path
                    d={outline}
                    stroke="#fff"
                    strokeWidth="1.2"
                    strokeDasharray="4 4"
                    fill="none"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
              )}
              {sel && s && !outline && (
                <div
                  className={
                    "paint-selection " +
                    (selectionDraft &&
                    ["ellipse", "ellipse-fill", "ellipse-select"].includes(tool)
                      ? "round"
                      : "")
                  }
                  style={{
                    left: (sel.x / s.width) * 100 + "%",
                    top: (sel.y / s.height) * 100 + "%",
                    width: (sel.w / s.width) * 100 + "%",
                    height: (sel.h / s.height) * 100 + "%",
                  }}
                />
              )}
              {cloneSource && s && ["clone", "healing"].includes(tool) && (
                <div
                  className="clone-source"
                  style={{
                    left: (cloneSource.x / s.width) * 100 + "%",
                    top: (cloneSource.y / s.height) * 100 + "%",
                  }}
                />
              )}
            </div>
          </div>
          <aside className="paint-properties">
            <h3>Tool · {tools.length} available</h3>
            <select
              aria-label="Raster tool"
              value={tool}
              onChange={(e) => {
                setTool(e.target.value as RasterTool);
                setError("");
              }}
            >
              {categories.map(([category, ids]) => (
                <optgroup key={category} label={category}>
                  {ids.map((id) => (
                    <option key={id} value={id}>
                      {tools.find((t) => t[0] === id)?.[1]}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <label>
              Foreground{" "}
              <input
                type="color"
                aria-label="Paint color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
              />
            </label>
            {(gradients.includes(tool) || tool === "pattern") && (
              <label>
                End color{" "}
                <input
                  type="color"
                  aria-label="Gradient end color"
                  value={secondary}
                  onChange={(e) => setSecondary(e.target.value)}
                />
              </label>
            )}
            {(
              [
                ["Size", size, setSize, 1, 256, 1],
                ["Opacity", opacity, setOpacity, 0, 1, 0.01],
                ["Hardness", hardness, setHardness, 0, 1, 0.01],
                ["Flow", flow, setFlow, 0.01, 1, 0.01],
                ["Spacing", spacing, setSpacing, 0.05, 1, 0.01],
              ] as const
            ).map(([label, value, set, min, max, step]) => (
              <label key={label} className="paint-slider">
                <span>
                  {label}
                  <b>
                    {label === "Size"
                      ? value + " px"
                      : Math.round(value * 100) + "%"}
                  </b>
                </span>
                <input
                  aria-label={"Paint " + label.toLowerCase()}
                  type="range"
                  min={min}
                  max={max}
                  step={step}
                  value={value}
                  onChange={(e) => set(+e.target.value)}
                />
              </label>
            ))}
            <label>
              <input
                type="checkbox"
                checked={pressure}
                onChange={(e) => setPressure(e.target.checked)}
              />{" "}
              Stylus pressure
            </label>
            {["fill", "wand", "replace"].includes(tool) && (
              <label>
                Tolerance{" "}
                <input
                  type="range"
                  aria-label="Fill tolerance"
                  min={0}
                  max={255}
                  value={tolerance}
                  onChange={(e) => setTolerance(+e.target.value)}
                />
                <b>{tolerance}</b>
              </label>
            )}
            {["clone", "healing"].includes(tool) && (
              <small>Click to set source. Alt-click to change it.</small>
            )}
            {tool === "select" && (
              <small>Drag a rectangle to limit subsequent pixel edits.</small>
            )}
            <h3>Image adjustments</h3>
            <div className="paint-adjustments">
              {(
                [
                  ["grayscale", "Grayscale"],
                  ["invert", "Invert"],
                  ["flip-x", "Flip H"],
                  ["flip-y", "Flip V"],
                  ["alpha-lock", "Recolor pixels"],
                  ["clear", "Clear pixels"],
                ] as const
              ).map(([id, label]) => (
                <button key={id} disabled={!ready} onClick={() => edit(id)}>
                  {label}
                </button>
              ))}
            </div>
          </aside>
        </div>
        <div className="paint-bottom" role="status">
          {error ||
            "Local pixel editing · changes are committed to the document only on Apply layer"}
        </div>
      </div>
    </DialogShell>
  );
}
