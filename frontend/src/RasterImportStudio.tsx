import { defaultTrace, type TraceOptions } from "./vectorTrace";
import { traceInWorker } from "./traceClient";
import { pathData } from "./model";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Image,
  Crop as CropIcon,
  Pipette,
  ScanLine,
  RefreshCw,
  Film,
  Upload,
} from "lucide-react";
import { DialogShell } from "./WorkspaceDialogs";
import { StudioColor, StudioSelect } from "./StudioControls";
import {
  activeBoard,
  newDocument,
  parseDocument,
  resize,
  shape,
  solid,
  uid,
  type Document,
  type Shape,
  type Track,
} from "./model";
import {
  adjustPixels,
  decodeRaster,
  defaults,
  imageShape,
  vectorShapes,
  pixelCanvas,
  type RasterAdjust,
  type Pixels,
} from "./rasterImport";
import { decodeGif, type DecodedGif } from "./gifDecoder";
export function gifProject(
  gif: DecodedGif,
  name: string,
  vector = false,
  resolution = 64,
  levels = 3,
  prepared?: Shape[][],
): Document {
  const doc = newDocument(),
    board = activeBoard(doc);
  doc.name = name.replace(/\.[^.]+$/, "");
  board.width = gif.width;
  board.height = gif.height;
  doc.fps = 100;
  doc.repeatCount = gif.loop === null ? 1 : gif.loop === 0 ? 0 : gif.loop + 1;
  const frames: Shape[] = [];
  const tracks: Track[] = [];
  let t = 0,
    estimatedBytes = 0;
  for (let i = 0; i < gif.frames.length; i++) {
    const frame = gif.frames[i],
      start = t;
    t = Math.round((t + frame.delay) * 100) / 100;
    const layers =
      prepared?.[i] ??
      (vector
        ? vectorShapes(
            frame,
            "Frame " + (i + 1),
            board.width,
            board.height,
            resolution,
            levels,
          )
        : [imageShape(frame, "Frame " + (i + 1), board.width, board.height)]);
    for (const s of layers) {
      estimatedBytes += JSON.stringify(s).length;
      if (estimatedBytes > 16_000_000)
        throw Error(
          "GIF project exceeds the editable size budget; use a smaller GIF or lower trace resolution.",
        );
      const values = [
        { time: 0, value: i === 0 ? 1 : 0, easing: "hold" as const },
      ];
      if (start > 0) values.push({ time: start, value: 1, easing: "hold" });
      if (i < gif.frames.length - 1)
        values.push({ time: t, value: 0, easing: "hold" });
      frames.push({ ...s, opacity: i === 0 ? 1 : 0 });
      tracks.push({ objectId: s.id, property: "opacity", keys: values });
    }
    if (frames.length > 4000)
      throw Error(
        "Animated vector trace exceeds layer budget; lower trace resolution/colors.",
      );
  }
  if (!frames.length)
    frames.push({
      ...shape("rect", 0, 0, board.width, board.height),
      fill: solid("none"),
      stroke: "none",
      name: "Transparent GIF",
    });
  doc.duration = t;
  board.objects = frames;
  doc.tracks = tracks;
  return parseDocument(JSON.stringify(doc));
}
export function RasterImportStudio({
  file,
  layer,
  width,
  height,
  close,
  add,
  openAnimation,
}: {
  file?: File;
  layer?: Shape;
  width: number;
  height: number;
  close: () => void;
  add: (layers: Shape[]) => void;
  openAnimation: (doc: Document, loop: boolean) => void;
}) {
  const [source, setSource] = useState<Pixels | null>(null),
    [adjust, setAdjust] = useState<RasterAdjust | null>(null),
    [gif, setGif] = useState<DecodedGif | null>(null);
  const [name, setName] = useState(file?.name ?? layer?.name ?? "Image"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [pick, setPick] = useState(false);
  const [trace, setTrace] = useState<TraceOptions>(defaultTrace);
  const [frame, setFrame] = useState(0);
  const [tracePreview, setTracePreview] = useState<Shape[] | null>(null);
  const [progress, setProgress] = useState("");
  const task = useRef<AbortController | null>(null);
  const setTraceOption = (p: Partial<TraceOptions>) =>
    setTrace((v) => ({ ...v, ...p }));
  const [cropping, setCropping] = useState(false),
    [cropDraft, setCropDraft] = useState<{
      x: number;
      y: number;
      w: number;
      h: number;
    } | null>(null);
  const cropStart = useRef<{ x: number; y: number } | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null),
    fileInput = useRef<HTMLInputElement>(null),
    generation = useRef(0);
  async function load(f: File) {
    task.current?.abort();
    setTracePreview(null);
    const id = ++generation.current;
    setBusy(true);
    setError("");
    setSource(null);
    setGif(null);
    setAdjust(null);
    try {
      let p: Pixels;
      if (/\.gif$/i.test(f.name) || f.type === "image/gif") {
        const g = decodeGif(new Uint8Array(await f.arrayBuffer()));
        if (id !== generation.current) return;
        setGif(g);
        setFrame(0);
        p = g.frames[0];
      } else p = await decodeRaster(f);
      if (id !== generation.current) return;
      setName(f.name);
      setSource(p);
      setAdjust(defaults(p));
    } catch (e) {
      if (id === generation.current) setError(String(e));
    } finally {
      if (id === generation.current) setBusy(false);
    }
  }
  useEffect(() => {
    if (file) void load(file);
    else if (layer?.imageData) {
      const data = layer.imageData;
      const id = ++generation.current;
      try {
        const comma = data.indexOf(","),
          mime = data.slice(5, data.indexOf(";")),
          raw = atob(data.slice(comma + 1)),
          bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
        if (id === generation.current)
          void load(
            new File(
              [bytes],
              layer.name + (mime === "image/gif" ? ".gif" : ".png"),
              { type: mime },
            ),
          );
      } catch (e) {
        setError(String(e));
      }
    }
    return () => {
      generation.current++;
      task.current?.abort();
    };
  }, [file, layer]);
  const current = useMemo(
    () => (source && adjust ? adjustPixels(source, adjust) : null),
    [source, adjust],
  );
  useEffect(() => {
    setTracePreview(null);
  }, [source, adjust, trace]);
  useEffect(() => {
    const display = cropping ? source : current;
    if (!canvas.current || !display) return;
    const c = canvas.current;
    c.width = display.width;
    c.height = display.height;
    const ctx = c.getContext("2d")!;
    if (tracePreview && !cropping) {
      for (const s of tracePreview) {
        ctx.save();
        ctx.translate(s.x, s.y);
        if (s.fill.kind === "solid") {
          ctx.fillStyle = s.fill.color;
          ctx.fill(new Path2D(pathData(s)), s.evenOdd ? "evenodd" : "nonzero");
        }
        ctx.restore();
      }
    } else ctx.drawImage(pixelCanvas(display), 0, 0);
    const r = cropDraft ?? adjust?.crop;
    if (cropping && r) {
      ctx.fillStyle = "#0008";
      ctx.fillRect(0, 0, c.width, r.y);
      ctx.fillRect(0, r.y + r.h, c.width, c.height - r.y - r.h);
      ctx.fillRect(0, r.y, r.x, r.h);
      ctx.fillRect(r.x + r.w, r.y, c.width - r.x - r.w, r.h);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = Math.max(1, c.width / 400);
      ctx.strokeRect(r.x, r.y, r.w, r.h);
    }
  }, [current, source, cropping, cropDraft, adjust, tracePreview]);
  function cropPoint(e: React.PointerEvent<HTMLCanvasElement>) {
    const bounds = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(
        0,
        Math.min(
          source!.width,
          Math.round(
            ((e.clientX - bounds.left) * source!.width) / bounds.width,
          ),
        ),
      ),
      y: Math.max(
        0,
        Math.min(
          source!.height,
          Math.round(
            ((e.clientY - bounds.top) * source!.height) / bounds.height,
          ),
        ),
      ),
    };
  }
  const patch = (p: Partial<RasterAdjust>) =>
    setAdjust((a) => (a ? { ...a, ...p } : a));
  async function previewTrace() {
    if (!current || busy) return;
    const controller = new AbortController();
    task.current = controller;
    setBusy(true);
    setProgress("Tracing preview…");
    setError("");
    try {
      const layers = await traceInWorker(
        current,
        name,
        current.width,
        current.height,
        trace,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setTracePreview(layers);
    } catch (e) {
      if (!controller.signal.aborted) setError(String(e));
    } finally {
      if (task.current === controller) {
        task.current = null;
        setBusy(false);
        setProgress("");
      }
    }
  }
  async function insert(vector: boolean) {
    if (!current || busy) return;
    const controller = new AbortController();
    task.current = controller;
    setBusy(true);
    setError("");
    setProgress(vector ? "Tracing vector contours…" : "Encoding image…");
    try {
      let layers = vector
        ? await traceInWorker(
            current,
            name,
            width,
            height,
            trace,
            controller.signal,
          )
        : [imageShape(current, name, width, height)];
      if (controller.signal.aborted) return;
      if (!layers.length) throw Error("No opaque pixels to trace");
      if (layer && source && adjust) {
        // Place the crop in the original image coordinate system; preserve its aspect ratio.
        const fit = Math.min(1, width / current.width, height / current.height),
          refW = Math.max(1, current.width * fit),
          refH = Math.max(1, current.height * fit);
        const originX = (width - refW) / 2,
          originY = (height - refH) / 2;
        const sx = layer.w / source.width / fit,
          sy = layer.h / source.height / fit;
        const group = uid(),
          angle = (layer.rotation * Math.PI) / 180,
          cos = Math.cos(angle),
          sin = Math.sin(angle);
        layers = layers.map((s) => {
          const w = Math.max(1, s.w * sx),
            h = Math.max(1, s.h * sy);
          const dx =
            (Math.max(0, Math.min(source.width - 1, adjust.crop.x)) * layer.w) /
              source.width +
            (s.x - originX) * sx +
            w / 2 -
            layer.w / 2;
          const dy =
            (Math.max(0, Math.min(source.height - 1, adjust.crop.y)) *
              layer.h) /
              source.height +
            (s.y - originY) * sy +
            h / 2 -
            layer.h / 2;
          return {
            ...resize(s, w, h),
            x: layer.x + layer.w / 2 + dx * cos - dy * sin - w / 2,
            y: layer.y + layer.h / 2 + dx * sin + dy * cos - h / 2,
            rotation: layer.rotation,
            opacity: layer.opacity,
            ...(vector
              ? {
                  groupPath: [
                    ...(layer.groupPath ?? []),
                    { id: group, name: layer.name + " trace" },
                  ],
                }
              : {
                  id: layer.id,
                  appearance: layer.appearance,
                  groupPath: layer.groupPath,
                }),
          };
        });
      }
      add(layers);
    } catch (e) {
      if (!controller.signal.aborted) setError(String(e));
    } finally {
      if (task.current === controller) {
        task.current = null;
        setBusy(false);
        setProgress("");
      }
    }
  }
  async function animate(vector: boolean) {
    if (!gif || !adjust || busy) return;
    const controller = new AbortController();
    task.current = controller;
    setBusy(true);
    setError("");
    setProgress("Preparing GIF frames…");
    try {
      const frames: DecodedGif["frames"] = [],
        prepared: Shape[][] = [];
      let size = 0,
        layersCount = 0;
      for (let i = 0; i < gif.frames.length; i++) {
        if (controller.signal.aborted) return;
        setProgress(`Converting frame ${i + 1} / ${gif.frames.length}`);
        await new Promise<void>((r) => setTimeout(r, 0));
        if (controller.signal.aborted) return;
        const f = {
          ...adjustPixels(gif.frames[i], adjust),
          delay: gif.frames[i].delay,
        };
        const prev = frames.at(-1);
        // Exact decoded equality; merge adjacent identical adjusted frames, keeping their full duration.
        if (
          prev &&
          prev.width === f.width &&
          prev.height === f.height &&
          prev.data.every((v, j) => v === f.data[j])
        ) {
          prev.delay = Math.round((prev.delay + f.delay) * 100) / 100;
          continue;
        }
        frames.push(f);
        const layers = vector
          ? await traceInWorker(
              f,
              "Frame " + (i + 1),
              f.width,
              f.height,
              trace,
              controller.signal,
            )
          : [imageShape(f, "Frame " + (i + 1), f.width, f.height)];
        layersCount += layers.length;
        for (const s of layers) size += JSON.stringify(s).length;
        if (layersCount > 4000 || size > 16_000_000)
          throw Error(
            "GIF project exceeds size/layer budget; choose lower detail or resolution",
          );
        prepared.push(layers);
      }
      if (controller.signal.aborted || !frames.length) return;
      const g = {
        ...gif,
        width: frames[0].width,
        height: frames[0].height,
        frames,
      };
      openAnimation(
        gifProject(g, name, vector, trace.resolution, trace.levels, prepared),
        gif.loop !== null,
      );
    } catch (e) {
      if (!controller.signal.aborted) setError(String(e));
    } finally {
      if (task.current === controller) {
        task.current = null;
        setBusy(false);
        setProgress("");
      }
    }
  }
  return (
    <DialogShell
      title="Raster Import & Trace"
      icon={<Image size={19} />}
      close={() => {
        task.current?.abort();
        close();
      }}
      wide
    >
      <div className="advanced-import-body">
        <div className="raster-preview-panel">
          <div className="advanced-toolbar">
            <b>{name}</b>
            <button
              className="sub-button"
              disabled={busy}
              onClick={() => fileInput.current?.click()}
            >
              <Upload size={15} /> Choose image
            </button>
            <input
              ref={fileInput}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              hidden
              onChange={(e) => {
                if (e.target.files?.[0]) void load(e.target.files[0]);
                e.target.value = "";
              }}
            />
          </div>
          <div
            className="image-checker"
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes("Files")) e.preventDefault();
            }}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (!busy && e.dataTransfer.files[0])
                void load(e.dataTransfer.files[0]);
            }}
          >
            {current ? (
              <canvas
                ref={canvas}
                aria-label="Edited raster preview"
                style={{ cursor: pick || cropping ? "crosshair" : "default" }}
                onPointerDown={(e) => {
                  if (busy || !cropping || !source) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  cropStart.current = cropPoint(e);
                  setCropDraft(null);
                }}
                onPointerMove={(e) => {
                  if (!cropStart.current || !cropping) return;
                  const a = cropStart.current,
                    p = cropPoint(e);
                  setCropDraft({
                    x: Math.min(a.x, p.x),
                    y: Math.min(a.y, p.y),
                    w: Math.abs(a.x - p.x),
                    h: Math.abs(a.y - p.y),
                  });
                }}
                onPointerUp={(e) => {
                  if (!cropStart.current || !cropping) return;
                  const a = cropStart.current,
                    p = cropPoint(e);
                  cropStart.current = null;
                  setCropDraft(null);
                  if (Math.abs(a.x - p.x) > 0 && Math.abs(a.y - p.y) > 0) {
                    patch({
                      crop: {
                        x: Math.min(a.x, p.x),
                        y: Math.min(a.y, p.y),
                        w: Math.abs(a.x - p.x),
                        h: Math.abs(a.y - p.y),
                      },
                    });
                    setCropping(false);
                  }
                }}
                onPointerCancel={() => {
                  cropStart.current = null;
                  setCropDraft(null);
                }}
                onClick={(e) => {
                  if (busy || !pick || cropping || !source || !adjust) return;
                  const r = e.currentTarget.getBoundingClientRect(),
                    x = Math.max(
                      0,
                      Math.min(
                        source.width - 1,
                        Math.floor(
                          adjust.crop.x +
                            ((e.clientX - r.left) * current.width) / r.width,
                        ),
                      ),
                    ),
                    y = Math.max(
                      0,
                      Math.min(
                        source.height - 1,
                        Math.floor(
                          adjust.crop.y +
                            ((e.clientY - r.top) * current.height) / r.height,
                        ),
                      ),
                    );
                  const i = (y * source.width + x) * 4;
                  patch({
                    removeColor:
                      "#" +
                      [0, 1, 2]
                        .map((n) =>
                          source.data[i + n].toString(16).padStart(2, "0"),
                        )
                        .join(""),
                  });
                  setPick(false);
                }}
              />
            ) : (
              <p>{busy ? "Decoding…" : "Drop PNG, JPG, WebP or GIF here"}</p>
            )}
          </div>
          {current && (
            <small>
              {source?.width} × {source?.height} → {current.width} ×{" "}
              {current.height} px · transparency preserved · source preview
              capped at 2048 px
            </small>
          )}
          {gif && (
            <label>
              GIF frame {frame + 1}/{gif.frames.length}
              <input
                type="range"
                min={0}
                max={gif.frames.length - 1}
                disabled={busy}
                value={frame}
                onChange={(e) => {
                  const i = +e.target.value;
                  setFrame(i);
                  setSource(gif.frames[i]);
                }}
              />
            </label>
          )}
        </div>
        <fieldset className="raster-import-controls" disabled={busy}>
          {adjust && source && (
            <>
              <h4>
                <CropIcon size={16} /> Crop
              </h4>
              <button
                className="sub-button"
                aria-pressed={cropping}
                onClick={() => {
                  setCropping(!cropping);
                  setPick(false);
                }}
              >
                {cropping ? "Cancel crop selection" : "Draw crop rectangle"}
              </button>
              <div className="crop-fields">
                {(["x", "y", "w", "h"] as const).map((k) => (
                  <label key={k}>
                    {k.toUpperCase()}
                    <input
                      type="number"
                      min={k === "w" || k === "h" ? 1 : 0}
                      max={
                        k === "x"
                          ? source.width - 1
                          : k === "y"
                            ? source.height - 1
                            : k === "w"
                              ? source.width
                              : source.height
                      }
                      value={adjust.crop[k]}
                      onChange={(e) =>
                        patch({
                          crop: {
                            ...adjust.crop,
                            [k]: e.target.valueAsNumber || 0,
                          },
                        })
                      }
                    />
                  </label>
                ))}
              </div>
              <h4>
                <Pipette size={16} /> Remove color
              </h4>
              <div className="advanced-toolbar">
                <StudioColor
                  aria-label="Color to remove"
                  value={adjust.removeColor ?? "#ffffff"}
                  onChange={(e) => patch({ removeColor: e.target.value })}
                />
                <button
                  className="sub-button"
                  aria-pressed={pick}
                  onClick={() => {
                    setPick(!pick);
                    setCropping(false);
                  }}
                >
                  Pick pixel
                </button>
                <button
                  className="sub-button"
                  onClick={() => patch({ removeColor: null })}
                >
                  Clear
                </button>
              </div>
              <label>
                Tolerance {adjust.tolerance}
                <input
                  type="range"
                  min={0}
                  max={255}
                  value={adjust.tolerance}
                  onChange={(e) => patch({ tolerance: +e.target.value })}
                />
              </label>
              <h4>Pixel effects</h4>
              <StudioSelect
                aria-label="Raster effect"
                value={adjust.effect}
                onChange={(e) =>
                  patch({ effect: e.target.value as RasterAdjust["effect"] })
                }
              >
                {["none", "grayscale", "sepia", "invert"].map((e) => (
                  <option key={e}>{e}</option>
                ))}
              </StudioSelect>
              {(["brightness", "contrast", "saturation"] as const).map((k) => (
                <label key={k}>
                  {k} {adjust[k]}
                  <input
                    type="range"
                    min={k === "saturation" ? 0 : -100}
                    max={k === "saturation" ? 200 : 100}
                    value={adjust[k]}
                    onChange={(e) => patch({ [k]: +e.target.value })}
                  />
                </label>
              ))}
              <h4>
                <ScanLine size={16} /> Vector trace
              </h4>
              <label>
                Trace method
                <StudioSelect
                  aria-label="Trace method"
                  value={trace.mode}
                  onChange={(e) =>
                    setTraceOption({
                      mode: e.target.value as TraceOptions["mode"],
                      ...(e.target.value === "pixel"
                        ? { resolution: Math.min(256, trace.resolution) }
                        : e.target.value === "contour"
                          ? { detail: 0 }
                          : { detail: 0.35 }),
                    })
                  }
                >
                  <option value="smooth">Smooth Bézier</option>
                  <option value="contour">Exact contours</option>
                  <option value="pixel">Pixel trace</option>
                </StudioSelect>
              </label>
              <label>
                Trace resolution {trace.resolution}
                <input
                  type="range"
                  min={16}
                  max={trace.mode === "pixel" ? 256 : 512}
                  step={16}
                  value={trace.resolution}
                  onChange={(e) =>
                    setTraceOption({ resolution: +e.target.value })
                  }
                />
              </label>
              {trace.mode === "pixel" ? (
                <label>
                  Color levels/channel {trace.levels}
                  <input
                    type="range"
                    min={2}
                    max={8}
                    value={trace.levels}
                    onChange={(e) =>
                      setTraceOption({ levels: +e.target.value })
                    }
                  />
                </label>
              ) : (
                <>
                  <label>
                    Adaptive colors {trace.colors}
                    <input
                      aria-label="Adaptive colors"
                      type="range"
                      min={2}
                      max={64}
                      value={trace.colors}
                      onChange={(e) =>
                        setTraceOption({ colors: +e.target.value })
                      }
                    />
                  </label>
                  <label>
                    Alpha threshold {trace.alpha}
                    <input
                      type="range"
                      min={1}
                      max={255}
                      value={trace.alpha}
                      onChange={(e) =>
                        setTraceOption({ alpha: +e.target.value })
                      }
                    />
                  </label>
                  <label>
                    Simplification {trace.detail.toFixed(2)} px
                    <input
                      type="range"
                      min={0}
                      max={1.25}
                      step={0.05}
                      value={trace.detail}
                      onChange={(e) =>
                        setTraceOption({ detail: +e.target.value })
                      }
                    />
                  </label>
                  {trace.mode === "smooth" && (
                    <label>
                      Curve smoothing {Math.round(trace.smoothness * 100)}%
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={trace.smoothness}
                        onChange={(e) =>
                          setTraceOption({ smoothness: +e.target.value })
                        }
                      />
                    </label>
                  )}
                  <label>
                    Remove speckles &lt; {trace.speckle} px
                    <input
                      type="range"
                      min={1}
                      max={100}
                      step={1}
                      value={trace.speckle}
                      onChange={(e) =>
                        setTraceOption({ speckle: +e.target.value })
                      }
                    />
                  </label>
                </>
              )}
              <div className="advanced-toolbar">
                <button
                  className="sub-button"
                  onClick={() => {
                    setCropping(false);
                    setPick(false);
                    void previewTrace();
                  }}
                >
                  Preview vector
                </button>
                <button
                  className="sub-button"
                  disabled={!tracePreview}
                  onClick={() => setTracePreview(null)}
                >
                  Show raster
                </button>
              </div>
              {tracePreview && (
                <small role="status">
                  {tracePreview.length} traced shapes · vector preview
                </small>
              )}
              <small>
                Adaptive palette and connected contours retain holes. Smooth
                mode rounds corners; exact mode retains boundaries. Trace work
                is cancellable.
              </small>
              <button
                className="sub-button"
                onClick={() => {
                  setAdjust(defaults(source));
                  setPick(false);
                }}
              >
                <RefreshCw size={14} /> Reset edits
              </button>
            </>
          )}
        </fieldset>
      </div>
      {error && (
        <p className="advanced-error" role="alert">
          {error}
        </p>
      )}
      <footer className="advanced-toolbar advanced-footer">
        {busy && progress && (
          <>
            <span role="status">{progress}</span>
            <button
              className="sub-button"
              onClick={() => task.current?.abort()}
            >
              Cancel processing
            </button>
          </>
        )}
        <button
          className="sub-button"
          disabled={!current || busy}
          onClick={() => void insert(false)}
        >
          {layer ? "Replace image" : "Import image"}
        </button>
        <button
          className="primary-button"
          disabled={!current || busy}
          onClick={() => void insert(true)}
        >
          Trace to editable SVG
        </button>
        {gif && !layer && (
          <>
            <button
              className="sub-button"
              disabled={busy}
              onClick={() => void animate(false)}
            >
              <Film size={15} /> Animated SVG project
            </button>
            <button
              className="sub-button"
              disabled={busy}
              onClick={() => void animate(true)}
            >
              Vector animation
            </button>
          </>
        )}
      </footer>
    </DialogShell>
  );
}
