import { useEffect, useRef, useState } from "react";
import {
  Clapperboard,
  Download,
  X,
  Link2,
  Unlink,
  CheckCircle2,
} from "lucide-react";
import { activeBoard, type Document } from "./model";
import { StudioSelect, StudioColor } from "./StudioControls";
import { download } from "./format";
import {
  validateVideoOptions,
  videoConfig,
  renderVideo,
  type VideoFormat,
  type VideoOptions,
} from "./videoExport";

const even = (n: number) => Math.max(2, Math.min(4096, Math.round(n / 2) * 2));
function originalSize(width: number, height: number) {
  const factor = Math.min(
    1,
    4096 / Math.max(width, height),
    Math.sqrt(8_400_000 / (width * height)),
  );
  return [even(width * factor), even(height * factor)] as const;
}
export function VideoExportDialog({
  doc,
  initialFormat,
  close,
}: {
  doc: Document;
  initialFormat: VideoFormat;
  close: () => void;
}) {
  const board = activeBoard(doc),
    original = originalSize(board.width, board.height),
    ratio = board.width / board.height;
  const ref = useRef<HTMLDialogElement>(null),
    abort = useRef<AbortController | null>(null);
  const [format, setFormat] = useState<VideoFormat>(initialFormat),
    [size, setSize] = useState("original"),
    [width, setWidth] = useState(String(original[0])),
    [height, setHeight] = useState(String(original[1])),
    [linked, setLinked] = useState(true),
    [fps, setFps] = useState(String(doc.fps)),
    [bitrate, setBitrate] = useState("6"),
    [range, setRange] = useState(doc.workArea ? "work" : "full"),
    [start, setStart] = useState(String(doc.workArea?.[0] ?? 0)),
    [end, setEnd] = useState(String(doc.workArea?.[1] ?? doc.duration)),
    [matte, setMatte] = useState("#ffffff"),
    [cap, setCap] = useState<{
      state: "checking" | "ready" | "error";
      codec?: string;
      message?: string;
    }>({ state: "checking" }),
    [busy, setBusy] = useState(false),
    [progress, setProgress] = useState({ done: 0, total: 0 }),
    [error, setError] = useState(""),
    [result, setResult] = useState<{
      size: number;
      codec: string;
      frames: number;
    } | null>(null);
  const options: VideoOptions = {
    format,
    width: Number(width),
    height: Number(height),
    fps: Number(fps),
    bitrate: Math.round(Number(bitrate) * 1_000_000),
    start: Number(start),
    end: Number(end),
    matte,
  };
  let validation = "",
    frames = 0;
  try {
    if ([width, height, fps, bitrate, start, end].some((v) => !v.trim()))
      throw Error("Fill in every numeric field");
    frames = validateVideoOptions(doc, options).length;
  } catch (e) {
    validation = String(e instanceof Error ? e.message : e);
  }
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => {
      abort.current?.abort();
      if (el.open) el.close();
    };
  }, []);
  useEffect(() => {
    if (validation) {
      setCap({ state: "error", message: validation });
      return;
    }
    setCap({ state: "checking" });
    let live = true;
    const timer = setTimeout(
      () =>
        void videoConfig(options)
          .then((c) => {
            if (live) setCap({ state: "ready", codec: c.codec });
          })
          .catch((e) => {
            if (live)
              setCap({
                state: "error",
                message: String(e instanceof Error ? e.message : e),
              });
          }),
      130,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [format, width, height, fps, bitrate, start, end, matte, validation]);
  function setPreset(value: string) {
    setSize(value);
    if (value !== "custom") {
      const scale = value === "half" ? 0.5 : value === "quarter" ? 0.25 : 1;
      setWidth(String(even(original[0] * scale)));
      setHeight(String(even(original[1] * scale)));
    }
  }
  function pickRange(value: string) {
    setRange(value);
    if (value !== "custom") {
      setStart(String(value === "work" ? (doc.workArea?.[0] ?? 0) : 0));
      setEnd(
        String(
          value === "work" ? (doc.workArea?.[1] ?? doc.duration) : doc.duration,
        ),
      );
    }
  }
  async function run() {
    if (busy || validation || cap.state !== "ready") return;
    const controller = new AbortController();
    abort.current = controller;
    setBusy(true);
    setError("");
    setResult(null);
    setProgress({ done: 0, total: frames });
    try {
      const out = await renderVideo(
        doc,
        options,
        (done, total) => setProgress({ done, total }),
        controller.signal,
      );
      if (controller.signal.aborted) throw Error("Export cancelled");
      download(doc.name + "-animation." + format, out.blob);
      setResult({ size: out.blob.size, codec: out.codec, frames: out.frames });
    } catch (e) {
      setError(String(e instanceof Error ? e.message : e));
    } finally {
      abort.current = null;
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={ref}
      className="studio-confirm motion-dialog video-export-dialog"
      aria-label="Video export"
      onCancel={(e) => {
        e.preventDefault();
        if (busy) abort.current?.abort();
        else close();
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <header>
        <div className="video-export-title">
          <Clapperboard size={19} />
          <h2>Video export</h2>
        </div>
        <button title="Close video export" disabled={busy} onClick={close}>
          <X size={17} />
        </button>
      </header>
      <div className="motion-dialog-body">
        <div className="video-export-form">
          <label>
            Format
            <StudioSelect
              aria-label="Video format"
              value={format}
              disabled={busy}
              onChange={(e) => {
                setFormat(e.target.value as VideoFormat);
                setResult(null);
              }}
            >
              <option value="webm">WebM · VP9 / VP8</option>
              <option value="mp4">MP4 · H.264</option>
            </StudioSelect>
          </label>
          <label>
            Range
            <StudioSelect
              aria-label="Video range"
              value={range}
              disabled={busy}
              onChange={(e) => pickRange(e.target.value)}
            >
              <option value="full">Full animation</option>
              <option value="work" disabled={!doc.workArea}>
                Saved work area
              </option>
              <option value="custom">Custom range</option>
            </StudioSelect>
          </label>
          <label>
            Start (s)
            <input
              disabled={busy || range !== "custom"}
              aria-label="Video start time"
              type="number"
              min={0}
              max={doc.duration}
              step="any"
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
          </label>
          <label>
            End (s)
            <input
              disabled={busy || range !== "custom"}
              aria-label="Video end time"
              type="number"
              min={0}
              max={doc.duration}
              step="any"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
            />
          </label>
          <label>
            Resolution
            <StudioSelect
              aria-label="Video resolution"
              value={size}
              disabled={busy}
              onChange={(e) => setPreset(e.target.value)}
            >
              <option value="original">Artboard · fitted to codec</option>
              <option value="half">50%</option>
              <option value="quarter">25%</option>
              <option value="custom">Custom size</option>
            </StudioSelect>
          </label>
          <label>
            FPS
            <input
              aria-label="Video FPS"
              disabled={busy}
              type="number"
              min={1}
              max={120}
              step="any"
              value={fps}
              onChange={(e) => setFps(e.target.value)}
            />
          </label>
          <div className="video-size-fields">
            <label>
              Width
              <input
                disabled={busy}
                aria-label="Video width"
                type="number"
                min={2}
                max={4096}
                step={2}
                value={width}
                onChange={(e) => {
                  setSize("custom");
                  setWidth(e.target.value);
                  if (linked && Number(e.target.value) > 0)
                    setHeight(String(even(Number(e.target.value) / ratio)));
                }}
              />
            </label>
            <button
              title="Lock aspect ratio"
              aria-label="Lock aspect ratio"
              aria-pressed={linked}
              type="button"
              disabled={busy}
              className={linked ? "active" : ""}
              onClick={() => {
                setLinked(!linked);
                if (!linked && Number(width) > 0)
                  setHeight(String(even(Number(width) / ratio)));
              }}
            >
              {linked ? <Link2 size={16} /> : <Unlink size={16} />}
            </button>
            <label>
              Height
              <input
                disabled={busy}
                aria-label="Video height"
                type="number"
                min={2}
                max={4096}
                step={2}
                value={height}
                onChange={(e) => {
                  setSize("custom");
                  setHeight(e.target.value);
                  if (linked && Number(e.target.value) > 0)
                    setWidth(String(even(Number(e.target.value) * ratio)));
                }}
              />
            </label>
          </div>
          <label>
            Bitrate (Mbps)
            <input
              disabled={busy}
              aria-label="Video bitrate"
              type="number"
              min={0.1}
              max={50}
              step=".1"
              value={bitrate}
              onChange={(e) => setBitrate(e.target.value)}
            />
          </label>
          <label>
            Matte background
            <StudioColor
              aria-label="Video matte background"
              type="color"
              value={matte}
              disabled={busy}
              onChange={(e) => setMatte(e.target.value)}
            />
          </label>
          <div className="video-export-note">
            Silent video. Transparent pixels are composited over the selected
            matte. Frame timestamps are generated from the project timeline.
          </div>
        </div>
        <div className="motion-curve-stats">
          <span>
            Duration
            <b>{Math.max(0, options.end - options.start).toFixed(3)}s</b>
          </span>
          <span>
            Frames<b>{frames || "—"}</b>
          </span>
          <span>
            Target size (est.)
            <b>
              {(
                (Math.max(0, options.end - options.start) * options.bitrate) /
                8 /
                1_048_576
              ).toFixed(2)}{" "}
              MiB
            </b>
          </span>
        </div>
        {!busy && (
          <div className={"video-cap " + cap.state} role="status">
            {cap.state === "ready"
              ? "Encoder available · " + cap.codec
              : cap.state === "checking"
                ? "Checking encoder…"
                : cap.message}
          </div>
        )}
        {busy && (
          <div role="status" className="video-progress">
            <div>
              <span>
                {progress.done === progress.total
                  ? "Finalizing container"
                  : "Rendering frames"}
              </span>
              <b>
                {progress.done} / {progress.total}
              </b>
            </div>
            <progress
              aria-label="Video rendering progress"
              value={progress.done}
              max={progress.total || 1}
            />
          </div>
        )}
        {error && (
          <p className="motion-error" role="alert">
            {error}
          </p>
        )}
        {result && (
          <div className="video-cap ready" role="status">
            <CheckCircle2 size={16} /> Exported {result.frames} frames ·{" "}
            {(result.size / 1048576).toFixed(2)} MiB · {result.codec}
          </div>
        )}
      </div>
      <footer>
        {busy ? (
          <button className="sub-button" onClick={() => abort.current?.abort()}>
            Cancel export
          </button>
        ) : (
          <button className="sub-button" onClick={close}>
            Close
          </button>
        )}
        <span className="spacer" />
        <button
          className="primary-button"
          disabled={busy || !!validation || cap.state !== "ready"}
          onClick={() => void run()}
        >
          <Download size={15} /> {busy ? "Exporting…" : "Export video"}
        </button>
      </footer>
    </dialog>
  );
}
