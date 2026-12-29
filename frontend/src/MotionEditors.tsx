import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type PointerEvent,
} from "react";
import { X, RotateCcw, ArrowLeftRight } from "lucide-react";
import { StudioSelect } from "./StudioControls";
import { bezierFor, easings, ease, type Bezier, type Easing } from "./easing";
import { clamp, type Keyframe, type Track } from "./model";
import { retimeTracks, trackSpan } from "./timelineOps";
import { clampAnimatedValue } from "./timelineMath";

function MotionDialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => {
      if (el.open) el.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="motion-dialog studio-confirm"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <header>
        <h2>{title}</h2>
        <button title={"Close " + title} onClick={close}>
          <X size={17} />
        </button>
      </header>
      {children}
    </dialog>
  );
}
const L = 48,
  R = 512,
  T = 20,
  B = 338,
  Y0 = 232,
  Y1 = 126;
const px = (x: number) => L + x * (R - L),
  py = (y: number) => Y0 - y * (Y0 - Y1);
const curvePresets: { name: string; curve: Bezier }[] = [
  { name: "Back in", curve: [0.55, -0.28, 0.68, 0.53] },
  { name: "Back out", curve: [0.34, 1.56, 0.64, 1] },
  { name: "Overshoot", curve: [0.2, 1.65, 0.5, 1] },
  { name: "Anticipate", curve: [0.4, -0.6, 0.6, 1.25] },
];
export function CurveEditor({
  value,
  next,
  property,
  close,
  apply,
}: {
  value: Keyframe;
  next: Keyframe;
  property: Track["property"];
  close: () => void;
  apply: (key: Keyframe) => void;
}) {
  const [mode, setMode] = useState<Easing>(value.easing ?? "linear"),
    [bezier, setBezier] = useState<Bezier>(
      bezierFor(value.easing, value.bezier),
    ),
    [sample, setSample] = useState(0.5);
  const graph = useRef<SVGSVGElement>(null),
    drag = useRef<number | null>(null);
  const c = mode === "custom" ? bezier : bezierFor(mode);
  function update(i: number, x: number, y: number) {
    const next = [...c] as Bezier;
    next[i * 2] = Math.round(clamp(x, 0, 1) * 1000) / 1000;
    next[i * 2 + 1] = Math.round(clamp(y, -1, 2) * 1000) / 1000;
    setBezier(next);
    setMode("custom");
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    if (drag.current === null || !graph.current) return;
    const svg = graph.current,
      matrix = svg.getScreenCTM();
    if (!matrix) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      matrix.inverse(),
    );
    update(drag.current, (p.x - L) / (R - L), (Y0 - p.y) / (Y0 - Y1));
  }
  const progress = ease(sample, mode, c),
    evaluated =
      clampAnimatedValue(
        property,
        value.value + (next.value - value.value) * progress,
      ) ?? value.value;
  return (
    <MotionDialog title="Easing curve" close={close}>
      <div className="motion-dialog-body">
        <div className="motion-curve-top">
          <span>
            {property} · {value.time.toFixed(3)}s → {next.time.toFixed(3)}s
          </span>
          <StudioSelect
            aria-label="Curve preset"
            value={mode}
            onChange={(e) => {
              const m = e.target.value as Easing;
              setMode(m);
              if (m !== "custom") setBezier(bezierFor(m));
            }}
          >
            {easings.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </StudioSelect>
        </div>
        <svg
          ref={graph}
          viewBox="0 0 540 366"
          className="motion-curve"
          aria-label="Animation easing graph"
          onPointerMove={move}
          onPointerUp={() => {
            drag.current = null;
          }}
          onPointerCancel={() => {
            drag.current = null;
          }}
        >
          {[-1, -0.5, 0, 0.5, 1, 1.5, 2].map((y) => (
            <g key={y}>
              <line
                x1={L}
                x2={R}
                y1={py(y)}
                y2={py(y)}
                className={y === 0 || y === 1 ? "curve-axis" : "curve-grid"}
              />
              <text x={L - 8} y={py(y) + 4} textAnchor="end">
                {Math.round(y * 100)}%
              </text>
            </g>
          ))}
          {[0, 0.25, 0.5, 0.75, 1].map((x) => (
            <g key={x}>
              <line
                x1={px(x)}
                x2={px(x)}
                y1={T}
                y2={B}
                className="curve-grid"
              />
              <text x={px(x)} y={B + 17} textAnchor="middle">
                {Math.round(x * 100)}%
              </text>
            </g>
          ))}
          <path
            d={`M${px(0)} ${py(0)} L${px(1)} ${py(1)}`}
            className="curve-reference"
          />
          <line
            x1={px(sample)}
            y1={T}
            x2={px(sample)}
            y2={B}
            className="curve-sample"
          />
          <path
            d={
              mode === "hold"
                ? `M${L} ${Y0} H${R} V${Y1}`
                : mode === "hold-start"
                  ? `M${L} ${Y0} V${Y1} H${R}`
                  : `M${L} ${Y0} C${px(c[0])} ${py(c[1])},${px(c[2])} ${py(c[3])},${R} ${Y1}`
            }
            className="curve-line"
          />
          {mode !== "hold" &&
            mode !== "hold-start" &&
            [0, 1].map((i) => (
              <g key={i}>
                <line
                  x1={i ? R : L}
                  y1={i ? Y1 : Y0}
                  x2={px(c[2 * i])}
                  y2={py(c[2 * i + 1])}
                  className="curve-guide"
                />
                <circle
                  cx={px(c[i * 2])}
                  cy={py(c[i * 2 + 1])}
                  r="9"
                  className="curve-handle"
                  role="button"
                  tabIndex={0}
                  aria-label={"Curve handle " + (i + 1)}
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    e.preventDefault();
                    drag.current = i;
                    graph.current?.setPointerCapture(e.pointerId);
                  }}
                  onKeyDown={(e) => {
                    const dx =
                        e.key === "ArrowLeft"
                          ? -0.01
                          : e.key === "ArrowRight"
                            ? 0.01
                            : 0,
                      dy =
                        e.key === "ArrowDown"
                          ? -0.01
                          : e.key === "ArrowUp"
                            ? 0.01
                            : 0;
                    if (dx || dy) {
                      e.preventDefault();
                      update(i, c[i * 2] + dx, c[i * 2 + 1] + dy);
                    }
                  }}
                />
              </g>
            ))}
          <circle
            cx={px(sample)}
            cy={py(progress)}
            r="5"
            className="curve-preview-dot"
          />
        </svg>
        <div className="curve-presets">
          {curvePresets.map((p) => (
            <button
              key={p.name}
              className="sub-button"
              onClick={() => {
                setBezier([...p.curve]);
                setMode("custom");
              }}
            >
              {p.name}
            </button>
          ))}
        </div>
        <div className="motion-coordinates">
          {c.map((v, i) => (
            <label key={i}>
              {["X1", "Y1", "X2", "Y2"][i]}
              <input
                type="number"
                aria-label={["Curve X1", "Curve Y1", "Curve X2", "Curve Y2"][i]}
                min={i % 2 ? -1 : 0}
                max={i % 2 ? 2 : 1}
                step=".01"
                value={v}
                onChange={(e) => {
                  if (!Number.isFinite(e.target.valueAsNumber)) return;
                  update(
                    Math.floor(i / 2),
                    i % 2 ? c[i - 1] : e.target.valueAsNumber,
                    i % 2 ? e.target.valueAsNumber : c[i + 1],
                  );
                }}
              />
            </label>
          ))}
        </div>
        <label className="motion-sample-label">
          Preview time{" "}
          <input
            type="range"
            aria-label="Curve preview time"
            min={0}
            max={1}
            step=".005"
            value={sample}
            onChange={(e) => setSample(Number(e.target.value))}
          />
        </label>
        <div className="motion-curve-stats">
          <span>
            Progress <b>{(progress * 100).toFixed(2)}%</b>
          </span>
          <span>
            Value <b>{evaluated.toFixed(3)}</b>
          </span>
          <span>
            Time{" "}
            <b>
              {(value.time + (next.time - value.time) * sample).toFixed(3)}s
            </b>
          </span>
        </div>
      </div>
      <footer>
        <button
          className="sub-button"
          onClick={() => {
            setMode("linear");
            setBezier([0, 0, 1, 1]);
          }}
        >
          <RotateCcw size={14} /> Reset
        </button>
        <span className="spacer" />
        <button className="sub-button" onClick={close}>
          Cancel
        </button>
        <button
          className="primary-button"
          onClick={() =>
            apply({
              ...value,
              easing: mode,
              bezier: mode === "custom" ? bezier : undefined,
            })
          }
        >
          Apply curve
        </button>
      </footer>
    </MotionDialog>
  );
}
export function RetimeEditor({
  tracks,
  allTracks,
  duration,
  fps,
  time,
  close,
  apply,
}: {
  tracks: Track[];
  allTracks: Track[];
  duration: number;
  fps: number;
  time: number;
  close: () => void;
  apply: (old: Track[], next: Track[]) => void;
}) {
  const [all, setAll] = useState(!tracks.length),
    chosen = all ? allTracks : tracks,
    span = trackSpan(chosen)!;
  const [start, setStart] = useState(String(span?.start ?? 0)),
    [end, setEnd] = useState(String(span?.end ?? 0)),
    [reverse, setReverse] = useState(false),
    [error, setError] = useState("");
  function scope(v: boolean) {
    const s = trackSpan(v ? allTracks : tracks);
    setAll(v);
    setStart(String(s?.start ?? 0));
    setEnd(String(s?.end ?? 0));
    setError("");
  }
  return (
    <MotionDialog title="Retime animation" close={close}>
      <div className="motion-dialog-body">
        <label>
          Scope{" "}
          <StudioSelect
            aria-label="Retime scope"
            value={all ? "all" : "track"}
            onChange={(e) => scope(e.target.value === "all")}
          >
            <option value="track" disabled={!tracks.length}>
              Selected track
            </option>
            <option value="all">All active-artboard tracks</option>
          </StudioSelect>
        </label>
        <div className="motion-curve-stats">
          <span>
            Tracks <b>{chosen.length}</b>
          </span>
          <span>
            Keys <b>{span.count}</b>
          </span>
          <span>
            Original <b>{(span.end - span.start).toFixed(3)}s</b>
          </span>
        </div>
        <div className="motion-coordinates">
          <label>
            New start (s)
            <input
              aria-label="Retime start"
              type="number"
              min={0}
              max={duration}
              step={1 / fps}
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
          </label>
          <label>
            New end (s)
            <input
              aria-label="Retime end"
              type="number"
              min={0}
              max={duration}
              step={1 / fps}
              value={end}
              onChange={(e) => setEnd(e.target.value)}
            />
          </label>
        </div>
        <div className="curve-presets">
          <button
            className="sub-button"
            onClick={() => {
              setStart(String(time));
              setEnd(String(time + (span.end - span.start)));
            }}
          >
            Shift to playhead
          </button>
          <button
            className="sub-button"
            onClick={() => {
              setStart(String(span.start));
              setEnd(String(span.end));
              setReverse(false);
            }}
          >
            Reset timing
          </button>
        </div>
        <label className="motion-check">
          <input
            type="checkbox"
            checked={reverse}
            onChange={(e) => setReverse(e.target.checked)}
          />{" "}
          Reverse animation (including easing)
        </label>
        {error && (
          <p role="alert" className="motion-error">
            {error}
          </p>
        )}
      </div>
      <footer>
        <span className="spacer" />
        <button className="sub-button" onClick={close}>
          Cancel
        </button>
        <button
          className="primary-button"
          onClick={() => {
            try {
              if (!start.trim() || !end.trim())
                throw Error("Enter both target times");
              const result = retimeTracks(
                chosen,
                Number(start),
                Number(end),
                fps,
                duration,
                reverse,
              );
              apply(chosen, result);
            } catch (e) {
              setError(String(e));
            }
          }}
        >
          <ArrowLeftRight size={14} /> Apply timing
        </button>
      </footer>
    </MotionDialog>
  );
}
