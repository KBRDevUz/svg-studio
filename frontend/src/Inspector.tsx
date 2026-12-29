import { useState } from "react";
import { ChevronDown, Plus, Minus, Diamond } from "lucide-react";
import {
  Shape,
  Board,
  Paint,
  solid,
  resize,
  validColor,
  Track,
  animatedProperties,
  clamp,
} from "./model";
function Field({
  label,
  value,
  onChange,
  min = -1e7,
  max = 1e7,
  step = 1,
  disabled = false,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
}) {
  return (
    <label className="number-field">
      <span>{label}</span>
      <input
        aria-label={label}
        type="number"
        value={Math.round(value * 100) / 100}
        step={step}
        min={min}
        max={max}
        disabled={disabled}
        onChange={(e) => {
          if (e.target.value !== "" && Number.isFinite(e.target.valueAsNumber))
            onChange(clamp(e.target.valueAsNumber, min, max));
        }}
      />
    </label>
  );
}
function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const [open, set] = useState(true);
  return (
    <section className="inspector-section">
      <button className="section-title" onClick={() => set(!open)}>
        <span>{title}</span>
        <ChevronDown size={13} className={open ? "" : "closed"} />
      </button>
      {open && <div className="section-content">{children}</div>}
    </section>
  );
}
function Color({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
}) {
  return (
    <div className="color-field">
      <input
        type="color"
        title={label}
        aria-label={label}
        value={
          value === "none"
            ? "#000000"
            : value.length === 4
              ? "#" +
                value
                  .slice(1)
                  .split("")
                  .map((c) => c + c)
                  .join("")
              : value
        }
        onChange={(e) => onChange(e.target.value)}
      />
      <input
        key={value}
        aria-label={label + " hex"}
        defaultValue={value}
        onBlur={(e) => {
          if (validColor(e.target.value)) onChange(e.target.value);
          else e.target.value = value;
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
      <button title={"Remove " + label} onClick={() => onChange("none")}>
        <Minus size={13} />
      </button>
    </div>
  );
}
export function Inspector({
  s,
  board,
  count,
  patch,
  patchBoard,
  keyframe,
}: {
  s: Shape | undefined;
  board: Board;
  count: number;
  patch: (s: Shape) => void;
  patchBoard: (b: Partial<Board>) => void;
  keyframe: (p: Track["property"]) => void;
}) {
  if (!s)
    return (
      <aside className="inspector">
        <div className="panel-heading">Document</div>
        <Section title="Artboard">
          <input
            className="wide"
            value={board.name}
            aria-label="Artboard name"
            onChange={(e) => patchBoard({ name: e.target.value })}
          />
          <div className="field-grid">
            <Field
              label="W"
              value={board.width}
              min={1}
              max={16384}
              onChange={(width) => patchBoard({ width })}
            />
            <Field
              label="H"
              value={board.height}
              min={1}
              max={16384}
              onChange={(height) => patchBoard({ height })}
            />
          </div>
        </Section>
        <div className="empty-info">
          Select an object to edit its geometry, appearance and animation.
        </div>
      </aside>
    );
  const set = (p: Partial<Shape>) => patch({ ...s, ...p });
  const f = s.fill;
  function paintKind(kind: string) {
    set({
      fill:
        kind === "solid"
          ? solid(f.kind === "solid" ? f.color : f.stops[0].color)
          : {
              kind: kind as "linear" | "radial",
              angle: 0,
              stops: [
                {
                  offset: 0,
                  color:
                    f.kind === "solid" && f.color !== "none"
                      ? f.color
                      : "#8470ef",
                },
                { offset: 1, color: "#e8b6f2" },
              ],
            },
    });
  }
  function stop(i: number, p: Partial<{ offset: number; color: string }>) {
    if (f.kind === "solid") return;
    set({
      fill: {
        ...f,
        stops: f.stops.map((t, j) => (j === i ? { ...t, ...p } : t)),
      },
    });
  }
  return (
    <aside className="inspector">
      <div className="panel-heading">
        <span>
          {count > 1
            ? count + " selected · primary"
            : s.kind[0].toUpperCase() + s.kind.slice(1)}
        </span>
        <span className="panel-small">{s.locked ? "Locked" : "Editable"}</span>
      </div>
      <fieldset disabled={s.locked} className="inspector-fields">
        <Section title="Properties">
          <input
            className="wide"
            value={s.name}
            aria-label="Layer name"
            onChange={(e) => set({ name: e.target.value })}
          />
          <div className="field-grid">
            <Field label="X" value={s.x} onChange={(x) => set({ x })} />
            <Field label="Y" value={s.y} onChange={(y) => set({ y })} />
            <Field
              label="W"
              value={s.w}
              min={1}
              disabled={!!s.d}
              onChange={(w) => patch(resize(s, w, s.h))}
            />
            <Field
              label="H"
              value={s.h}
              min={1}
              disabled={!!s.d}
              onChange={(h) => patch(resize(s, s.w, h))}
            />
            <Field
              label="°"
              value={s.rotation}
              onChange={(rotation) => set({ rotation })}
            />
            <Field
              label="%"
              value={s.opacity * 100}
              min={0}
              max={100}
              onChange={(v) => set({ opacity: v / 100 })}
            />
          </div>
          {s.kind === "rect" && (
            <Field
              label="Corner"
              value={s.radius}
              min={0}
              onChange={(radius) => set({ radius })}
            />
          )}
        </Section>
        <Section title="Fill">
          <select
            className="wide"
            aria-label="Fill type"
            value={f.kind}
            onChange={(e) => paintKind(e.target.value)}
          >
            <option value="solid">Solid color</option>
            <option value="linear">Linear gradient</option>
            <option value="radial">Radial gradient</option>
          </select>
          {f.kind === "solid" ? (
            <Color
              value={f.color}
              onChange={(color) => set({ fill: solid(color) })}
              label="Fill"
            />
          ) : (
            <>
              <div
                className="gradient-preview"
                style={{
                  background: `${f.kind === "linear" ? "linear-gradient(90deg," : "radial-gradient("}${[
                    ...f.stops,
                  ]
                    .sort((a, b) => a.offset - b.offset)
                    .map((t) => t.color + " " + t.offset * 100 + "%")
                    .join(",")})`,
                }}
              />
              {f.stops.map((t, i) => (
                <div className="stop-row" key={i}>
                  <input
                    aria-label={"Stop " + (i + 1) + " color"}
                    type="color"
                    value={t.color}
                    onChange={(e) => stop(i, { color: e.target.value })}
                  />
                  <Field
                    label="%"
                    value={t.offset * 100}
                    min={0}
                    max={100}
                    onChange={(v) => stop(i, { offset: v / 100 })}
                  />
                  <button
                    title="Delete gradient stop"
                    disabled={f.stops.length <= 2}
                    onClick={() =>
                      set({
                        fill: {
                          ...f,
                          stops: f.stops.filter((_, j) => i !== j),
                        },
                      })
                    }
                  >
                    <Minus size={14} />
                  </button>
                </div>
              ))}
              <button
                className="sub-button"
                disabled={f.stops.length >= 32}
                onClick={() =>
                  set({
                    fill: {
                      ...f,
                      stops: [...f.stops, { offset: 0.5, color: "#ffffff" }],
                    },
                  })
                }
              >
                <Plus size={14} /> Add stop
              </button>
              {f.kind === "linear" && (
                <Field
                  label="Angle"
                  value={f.angle}
                  onChange={(angle) => set({ fill: { ...f, angle } })}
                />
              )}
            </>
          )}
        </Section>
        <Section title="Stroke">
          <Color
            label="Stroke"
            value={s.stroke}
            onChange={(stroke) => set({ stroke })}
          />
          <Field
            label="Width"
            value={s.strokeWidth}
            min={0}
            max={1000}
            step={0.5}
            onChange={(strokeWidth) => set({ strokeWidth })}
          />
        </Section>
        {s.kind === "text" && (
          <Section title="Typography">
            <textarea
              className="wide"
              rows={3}
              aria-label="Text content"
              value={s.text}
              onChange={(e) => set({ text: e.target.value })}
            />
            <Field
              label="Size"
              value={s.fontSize}
              min={1}
              max={1000}
              onChange={(fontSize) => set({ fontSize })}
            />
          </Section>
        )}
        {s.kind === "path" && (
          <Section title="Path geometry">
            {s.d ? (
              <textarea
                className="wide"
                rows={4}
                aria-label="SVG path data"
                key={s.d}
                defaultValue={s.d}
                onBlur={(e) => {
                  if (
                    /^[-+\d.eE,\sMmLlHhVvCcSsQqTtAaZz]*$/.test(e.target.value)
                  )
                    set({ d: e.target.value });
                  else e.target.value = s.d;
                }}
              />
            ) : (
              <>
                <div className="secondary-text">
                  {s.points.length} anchor points
                </div>
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={s.closed}
                    onChange={(e) => set({ closed: e.target.checked })}
                  />{" "}
                  Closed path
                </label>
              </>
            )}
          </Section>
        )}
        <Section title="Animation keyframes">
          {animatedProperties
            .filter(
              (p) =>
                !(s.d && ["w", "h"].includes(p)) &&
                (p !== "radius" || s.kind === "rect") &&
                (p !== "fontSize" || s.kind === "text"),
            )
            .map((p) => (
              <button
                key={p}
                className="sub-button"
                onClick={() => keyframe(p)}
              >
                <Diamond size={13} /> Add {p} keyframe
              </button>
            ))}
        </Section>
      </fieldset>
    </aside>
  );
}
