import { studioConfirm } from "./studioDialogs";
import { StudioSelect, StudioColor } from "./StudioControls";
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
  Plus,
  Trash2,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  ArrowUp,
  ArrowDown,
  Layers,
  Upload,
  Merge,
  Flame,
  Paintbrush2,
  Waves,
  Wind,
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
import { bytesDataUrl } from "./images";
import {
  RasterLayerStack,
  rasterBlendModes,
  encodePixels,
  decodePixels,
} from "./rasterStack";
import { imageDimensions } from "./bitmapCache";
import { uid } from "./model";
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
  ["watercolor", "Watercolor", Droplets],
  ["oil", "Oil paint", Paintbrush2],
  ["gouache", "Gouache", Brush],
  ["wet-blend", "Wet pigment blend", Blend],
  ["dry-brush", "Dry bristle", Wind],
  ["water-wash", "Water wash", Waves],
  ["pigment-lift", "Pigment lift", Eraser],
] as const;
const physicalTools = [
  "watercolor",
  "oil",
  "gouache",
  "wet-blend",
  "dry-brush",
  "water-wash",
  "pigment-lift",
];
const categories = [
  [
    "Physical media",
    [
      "watercolor",
      "oil",
      "gouache",
      "wet-blend",
      "dry-brush",
      "water-wash",
      "pigment-lift",
    ],
  ],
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
    stackRef = useRef<RasterLayerStack | null>(null),
    layerFile = useRef<HTMLInputElement>(null),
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
    [water, setWater] = useState(0.65),
    [viscosity, setViscosity] = useState(0.55),
    [pigmentLoad, setPigmentLoad] = useState(0.8),
    [grain, setGrain] = useState(0.35),
    [dryRate, setDryRate] = useState(0.12),
    [diffusion, setDiffusion] = useState(0.65),
    [paperAbsorption, setPaperAbsorption] = useState(0.35),
    [granulation, setGranulation] = useState(0.4),
    [tiltX, setTiltX] = useState(0),
    [tiltY, setTiltY] = useState(0),
    [autoWet, setAutoWet] = useState(true),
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
    const stack = stackRef.current,
      c = canvas.current;
    if (!stack || !c) return;
    engine.current = stack.active.surface;
    const resize = c.width !== stack.width || c.height !== stack.height;
    if (c.width !== stack.width) c.width = stack.width;
    if (c.height !== stack.height) c.height = stack.height;
    const ctx = c.getContext("2d")!,
      dirty = stack.refresh();
    if (dirty || resize) {
      const d = dirty ?? { x: 0, y: 0, w: stack.width, h: stack.height };
      ctx.putImageData(
        new ImageData(stack.pixels, stack.width, stack.height),
        0,
        0,
        d.x,
        d.y,
        d.w,
        d.h,
      );
    }
    setRevision((v) => v + 1);
  };
  useEffect(() => {
    let live = true;
    async function load() {
      try {
        let stack: RasterLayerStack;
        if (layer?.rasterStack)
          stack = await RasterLayerStack.decode(layer.rasterStack);
        else {
          let w = board.width,
            h = board.height;
          if (layer?.imageData) {
            const d = imageDimensions(layer.imageData);
            if (!d) throw Error("Invalid raster image header");
            w = d.w;
            h = d.h;
          }
          const dim = surfaceSize(w, h),
            initial = layer?.imageData
              ? await decodePixels(layer.imageData, dim.w, dim.h)
              : undefined;
          const initialLayer = {
            id: uid(),
            name: layer?.name.slice(0, 200) ?? "Paint 1",
            visible: true,
            locked: false,
            opacity: 1,
            blend: "normal" as const,
            surface: new RasterSurface(dim.w, dim.h, initial),
          };
          stack = new RasterLayerStack(
            dim.w,
            dim.h,
            [initialLayer],
            initialLayer.id,
          );
          if (dim.w !== Math.round(w) || dim.h !== Math.round(h))
            setError(
              "Working surface scaled to " +
                dim.w +
                " × " +
                dim.h +
                " px. Original unchanged until Apply.",
            );
        }
        if (!live) return;
        stackRef.current = stack;
        engine.current = stack.active.surface;
        setReady(true);
        requestAnimationFrame(() => {
          if (live) refresh();
        });
      } catch (e) {
        if (live) setError(String(e));
      }
    }
    void load();
    return () => {
      live = false;
      engine.current = null;
      stackRef.current = null;
    };
  }, []);
  useEffect(() => {
    if (ready) refresh();
  }, [ready]);
  const commitStroke = () => {
    dirtyRef.current = !!stackRef.current?.commitStroke() || dirtyRef.current;
  };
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
      if (
        autoWet &&
        physicalTools.includes(tool) &&
        tool !== "dry-brush" &&
        tool !== "pigment-lift"
      )
        s.advanceWet(1, dryRate, diffusion, {
          paperAbsorption,
          granulation,
          tiltX,
          tiltY,
        });
      commitStroke();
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
      const stack = stackRef.current!;
      stack.refresh();
      setColor(colorHex(s.sample(p.x, p.y, stack.pixels)));
      return;
    }
    if (!stackRef.current?.active.visible || stackRef.current.active.locked) {
      if (!selections.includes(tool) && tool !== "wand") {
        setError("Select a visible, unlocked paint layer.");
        return;
      }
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
      water,
      viscosity,
      pigmentLoad,
      grain,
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
      commitStroke();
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
    if (
      !s ||
      !stackRef.current?.active.visible ||
      stackRef.current.active.locked
    )
      return;
    s.begin();
    s.filter(mode, pixelColor(color));
    commitStroke();
    refresh();
  };
  const undo = () => {
    if (drag.current) cancel();
    stackRef.current?.undo();
    setCloneSource(undefined);
    refresh();
  };
  const redo = () => {
    if (drag.current) cancel();
    stackRef.current?.redo();
    setCloneSource(undefined);
    refresh();
  };
  const layerAction = (
    fn: (stack: RasterLayerStack) => void,
    modified = true,
  ) => {
    try {
      finish();
      const stack = stackRef.current;
      if (!stack) return;
      fn(stack);
      setCloneSource(undefined);
      if (modified) dirtyRef.current = true;
      setError("");
      refresh();
    } catch (e) {
      setError(String(e));
    }
  };
  const wetAction = (dry: boolean) => {
    const stack = stackRef.current;
    if (!stack || stack.active.locked || !stack.active.visible) return;
    finish();
    const s = stack.active.surface;
    s.begin();
    try {
      if (dry) s.dryPaint();
      else
        s.advanceWet(2, dryRate, diffusion, {
          paperAbsorption,
          granulation,
          tiltX,
          tiltY,
        });
      commitStroke();
      refresh();
    } catch (e) {
      s.cancel();
      setError(String(e));
      refresh();
    }
  };
  async function importLayer(f: File) {
    try {
      if (!stackRef.current?.canAdd) throw Error("Raster layer limit reached");
      if (f.size > 4_000_000) throw Error("Image exceeds 4 MB");
      const data = bytesDataUrl(new Uint8Array(await f.arrayBuffer())),
        stack = stackRef.current;
      if (!stack) return;
      const pixels = await decodePixels(data, stack.width, stack.height, true);
      if (stackRef.current !== stack) return;
      layerAction((s) =>
        s.add(f.name, new RasterSurface(s.width, s.height, pixels)),
      );
    } catch (e) {
      setError(String(e));
    }
  }
  function save() {
    try {
      const stack = stackRef.current;
      if (!stack) throw Error("Paint stack unavailable");
      finish();
      stack.refresh();
      const data = encodePixels(stack.pixels, stack.width, stack.height),
        rasterStack = stack.encode();
      const s = layer
        ? { ...layer, imageData: data, rasterStack }
        : {
            ...shape("image", 0, 0, board.width, board.height),
            name: "Raster paint",
            fill: solid("none"),
            stroke: "none",
            imageData: data,
            rasterStack,
          };
      apply(s);
    } catch (e) {
      setError(String(e));
    }
  }
  const stack = stackRef.current,
    active = stack?.active;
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
      close={async () => {
        if (
          !dirtyRef.current ||
          (await studioConfirm("Discard unapplied raster changes?"))
        )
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
              ? s.width +
                " × " +
                s.height +
                " px · RGBA8 · " +
                stack?.layers.length +
                " layer(s)"
              : "Loading surface…"}
          </span>
          <button
            title="Undo raster edit"
            disabled={!stack?.canUndo}
            onClick={undo}
          >
            <Undo2 size={16} />
          </button>
          <button
            title="Redo raster edit"
            disabled={!stack?.canRedo}
            onClick={redo}
          >
            <Redo2 size={16} />
          </button>
          <label>
            Zoom{" "}
            <StudioSelect
              aria-label="Paint zoom"
              value={zoom}
              onChange={(e) => setZoom(+e.target.value)}
            >
              {[0.5, 0.75, 1, 1.5, 2, 4].map((v) => (
                <option value={v} key={v}>
                  {Math.round(v * 100)}%
                </option>
              ))}
            </StudioSelect>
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
            <StudioSelect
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
            </StudioSelect>
            <label>
              Foreground{" "}
              <StudioColor
                type="color"
                aria-label="Paint color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
              />
            </label>
            {(gradients.includes(tool) || tool === "pattern") && (
              <label>
                End color{" "}
                <StudioColor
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
            {physicalTools.includes(tool) && (
              <>
                <h3>Physical paint</h3>
                {(
                  [
                    ["Water", water, setWater],
                    ["Viscosity", viscosity, setViscosity],
                    ["Pigment load", pigmentLoad, setPigmentLoad],
                    ["Paper grain", grain, setGrain],
                    ["Diffusion", diffusion, setDiffusion],
                    ["Drying", dryRate, setDryRate],
                    ["Paper absorption", paperAbsorption, setPaperAbsorption],
                    ["Pigment granulation", granulation, setGranulation],
                  ] as const
                ).map(([label, value, set]) => (
                  <label key={label} className="paint-slider">
                    <span>
                      {label}
                      <b>{Math.round(value * 100)}%</b>
                    </span>
                    <input
                      aria-label={label}
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={value}
                      onChange={(e) => set(+e.target.value)}
                    />
                  </label>
                ))}
                {(
                  [
                    ["Horizontal tilt", tiltX, setTiltX],
                    ["Vertical tilt", tiltY, setTiltY],
                  ] as const
                ).map(([label, value, set]) => (
                  <label key={label} className="paint-slider">
                    <span>
                      {label}
                      <b>{Math.round(value * 100)}%</b>
                    </span>
                    <input
                      aria-label={label}
                      type="range"
                      min={-1}
                      max={1}
                      step={0.01}
                      value={value}
                      onChange={(e) => set(+e.target.value)}
                    />
                  </label>
                ))}
                <label>
                  <input
                    type="checkbox"
                    checked={autoWet}
                    onChange={(e) => setAutoWet(e.target.checked)}
                  />{" "}
                  Simulate after stroke
                </label>
              </>
            )}
            {s?.hasMaterial && (
              <>
                <div className="paint-adjustments">
                  <button
                    disabled={active?.locked || !active?.visible}
                    onClick={() => wetAction(false)}
                  >
                    <Waves size={14} /> Simulate wet paint
                  </button>
                  <button
                    disabled={active?.locked || !active?.visible}
                    onClick={() => wetAction(true)}
                  >
                    <Flame size={14} /> Dry paint
                  </button>
                </div>
                <small>
                  Water and pigment thickness are stored with the layer.
                </small>
              </>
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
          <aside className="paint-layers" aria-label="Raster layer stack">
            <div className="paint-layer-header">
              <h3>
                <Layers size={16} /> Layers
              </h3>
              <button
                title="Add raster layer"
                aria-label="Add raster layer"
                disabled={!stack?.canAdd}
                onClick={() => layerAction((s) => s.add())}
              >
                <Plus size={16} />
              </button>
              <button
                title="Import raster layer"
                aria-label="Import raster layer"
                disabled={!stack?.canAdd}
                onClick={() => layerFile.current?.click()}
              >
                <Upload size={15} />
              </button>
              <input
                type="file"
                ref={layerFile}
                accept=".png,.jpg,.jpeg,.webp,.gif"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void importLayer(f);
                  e.target.value = "";
                }}
              />
            </div>
            <div className="paint-layer-list">
              {stack?.layers
                .slice()
                .reverse()
                .map((l) => (
                  <div
                    key={l.id}
                    className={
                      "paint-layer-row " + (l.id === active?.id ? "active" : "")
                    }
                  >
                    <button
                      aria-label={(l.visible ? "Hide " : "Show ") + l.name}
                      title={l.visible ? "Hide layer" : "Show layer"}
                      onClick={() =>
                        layerAction((s) =>
                          s.patch(l.id, { visible: !l.visible }),
                        )
                      }
                    >
                      {l.visible ? <Eye size={16} /> : <EyeOff size={16} />}
                    </button>
                    <button
                      className="paint-layer-name"
                      aria-label={"Select raster layer " + l.name}
                      aria-pressed={l.id === active?.id}
                      onClick={() => layerAction((s) => s.select(l.id), false)}
                    >
                      <span>{l.name}</span>
                      <small>
                        {l.blend} · {Math.round(l.opacity * 100)}%
                      </small>
                    </button>
                    <button
                      aria-label={(l.locked ? "Unlock " : "Lock ") + l.name}
                      title={l.locked ? "Unlock layer" : "Lock layer"}
                      onClick={() =>
                        layerAction((s) => s.patch(l.id, { locked: !l.locked }))
                      }
                    >
                      {l.locked ? <Lock size={15} /> : <Unlock size={15} />}
                    </button>
                  </div>
                ))}
            </div>
            {active && stack && (
              <>
                <label>
                  Layer name
                  <input
                    key={active.id + active.name}
                    aria-label="Raster layer name"
                    defaultValue={active.name}
                    maxLength={200}
                    onBlur={(e) =>
                      layerAction((s) =>
                        s.patch(active.id, { name: e.target.value }),
                      )
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                    }}
                  />
                </label>
                <label>
                  Blend mode
                  <StudioSelect
                    aria-label="Raster layer blend"
                    value={active.blend}
                    onChange={(e) =>
                      layerAction((s) =>
                        s.patch(active.id, {
                          blend: e.target.value as typeof active.blend,
                        }),
                      )
                    }
                  >
                    {rasterBlendModes.map((mode) => (
                      <option key={mode} value={mode}>
                        {mode}
                      </option>
                    ))}
                  </StudioSelect>
                </label>
                <label>
                  Layer opacity <b>{Math.round(active.opacity * 100)}%</b>
                  <input
                    aria-label="Raster layer opacity"
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={active.opacity}
                    onChange={(e) =>
                      layerAction((s) =>
                        s.patch(active.id, { opacity: +e.target.value }),
                      )
                    }
                  />
                </label>
                <div className="paint-layer-actions">
                  <button
                    title="Move layer up"
                    aria-label="Move layer up"
                    disabled={stack.layers.at(-1)?.id === active.id}
                    onClick={() => layerAction((s) => s.reorder(1))}
                  >
                    <ArrowUp size={16} />
                  </button>
                  <button
                    title="Move layer down"
                    aria-label="Move layer down"
                    disabled={stack.layers[0]?.id === active.id}
                    onClick={() => layerAction((s) => s.reorder(-1))}
                  >
                    <ArrowDown size={16} />
                  </button>
                  <button
                    title="Duplicate raster layer"
                    aria-label="Duplicate raster layer"
                    disabled={!stack.canAdd}
                    onClick={() => layerAction((s) => s.duplicate())}
                  >
                    <Copy size={16} />
                  </button>
                  <button
                    title="Merge down (bakes pigment)"
                    aria-label="Merge raster layer down"
                    disabled={
                      stack.layers[0]?.id === active.id || active.locked
                    }
                    onClick={() => layerAction((s) => s.mergeDown())}
                  >
                    <Merge size={16} />
                  </button>
                  <button
                    title="Delete raster layer"
                    aria-label="Delete raster layer"
                    disabled={stack.layers.length < 2 || active.locked}
                    onClick={() => layerAction((s) => s.remove())}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
                <small>
                  {(stack.memoryBytes / 1048576).toFixed(1)} MiB pixel and
                  pigment data ·{" "}
                  {stack.canAdd
                    ? "Layer budget available"
                    : "Layer budget reached"}
                </small>
              </>
            )}
          </aside>
        </div>
        <div className="paint-bottom" role="status">
          {error ||
            "Layered pixel editing · changes and pigment maps are stored on Apply layer"}
        </div>
      </div>
    </DialogShell>
  );
}
