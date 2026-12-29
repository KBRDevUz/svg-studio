import { effectPresets } from "./effects";
import { outlineMetrics } from "./geometryMetrics";
import { FontLibrary } from "./FontLibraryPanel";
import { StudioSelect, StudioColor } from "./StudioControls";
import { useMemo, useState } from "react";
import { nodeContours } from "./pathEditing";
import { parseSvgPath } from "./svgPath";
import { gradientGeometry } from "./renderStyle";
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
  blendModes,
  defaultTypography,
  Appearance,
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
  initialOpen = true,
}: {
  title: string;
  children: React.ReactNode;
  initialOpen?: boolean;
}) {
  const [open, set] = useState(initialOpen);
  return (
    <section className="inspector-section">
      <button
        className="section-title"
        aria-expanded={open}
        onClick={() => set(!open)}
      >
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
      <StudioColor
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
function GeometryMeasurements({ s }: { s: Shape }) {
  const m = outlineMetrics(s),
    b = m.bounds,
    fmt = (n: number) =>
      Number(n.toFixed(3)).toLocaleString("en-US", {
        maximumFractionDigits: 3,
      });
  return (
    <div className="geometry-measurements">
      <div>
        <span>World bounds W × H</span>
        <b>
          {fmt(b.right - b.left)} × {fmt(b.bottom - b.top)} px
        </b>
      </div>
      <div>
        <span>Bounds origin</span>
        <b>
          {fmt(b.left)}, {fmt(b.top)} px
        </b>
      </div>
      {m.length !== undefined && (
        <div>
          <span>Outline length</span>
          <b>
            {m.approximate ? "≈ " : ""}
            {fmt(m.length)} px
          </b>
        </div>
      )}
      {m.area !== undefined && (
        <div>
          <span>Outline area</span>
          <b>
            {m.approximate ? "≈ " : ""}
            {fmt(m.area)} px²
          </b>
        </div>
      )}
      <p>
        Geometry only; stroke, masks and effects excluded. Compound path area
        uses signed outlines, not a rendered pixel union.
      </p>
    </div>
  );
}
function PathGeometry({ s, patch }: { s: Shape; patch: (s: Shape) => void }) {
  const [error, setError] = useState("");
  const info = useMemo(() => {
    try {
      const contours = nodeContours(s);
      return {
        count: contours.length,
        anchors: contours.reduce((n, c) => n + c.points.length, 0),
      };
    } catch {
      return null;
    }
  }, [s]);
  return (
    <>
      <div className="secondary-text">
        {info
          ? `${info.count} contour(s) · ${info.anchors} anchors`
          : "Geometry exceeds the node editing budget"}
      </div>
      {s.d ? (
        <textarea
          className="wide"
          rows={4}
          aria-label="SVG path data"
          key={s.d}
          defaultValue={s.d}
          onBlur={(e) => {
            try {
              const d = e.target.value;
              if (d === s.d) {
                setError("");
                return;
              }
              if (!parseSvgPath(d).length)
                throw Error("A path needs at least two anchors");
              patch({ ...s, d });
              setError("");
            } catch (e2) {
              setError(String(e2));
              e.target.value = s.d;
            }
          }}
        />
      ) : (
        !s.regions?.length && (
          <label className="check-row">
            <input
              type="checkbox"
              checked={s.closed}
              onChange={(e) => patch({ ...s, closed: e.target.checked })}
            />{" "}
            Closed path
          </label>
        )
      )}
      {!s.regions?.length && (
        <label>
          Fill rule{" "}
          <StudioSelect
            aria-label="Path fill rule"
            value={s.evenOdd ? "evenodd" : "nonzero"}
            onChange={(e) =>
              patch({ ...s, evenOdd: e.target.value === "evenodd" })
            }
          >
            <option value="nonzero">Non-zero winding</option>
            <option value="evenodd">Even-odd</option>
          </StudioSelect>
        </label>
      )}
      <small className="secondary-text">
        Use Edit nodes to select and adjust individual contours.
      </small>
      {error && <span role="alert">{error}</span>}
    </>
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
  animationEditing?: boolean;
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
          <div className="field-grid">
            <Field
              label="Page X"
              value={board.pageX ?? 0}
              min={-1000000}
              max={1000000}
              onChange={(pageX) => patchBoard({ pageX })}
            />
            <Field
              label="Page Y"
              value={board.pageY ?? 0}
              min={-1000000}
              max={1000000}
              onChange={(pageY) => patchBoard({ pageY })}
            />
          </div>
          <label className="check-row">
            <input
              type="checkbox"
              checked={!!board.background}
              onChange={(e) =>
                patchBoard({
                  background: e.target.checked ? "#ffffff" : undefined,
                })
              }
            />{" "}
            Export artboard background
          </label>
          {board.background && (
            <>
              <Color
                value={board.background}
                label="Artboard background"
                onChange={(background) =>
                  patchBoard({
                    background: background === "none" ? undefined : background,
                  })
                }
              />
              <Field
                label="Background %"
                value={(board.backgroundOpacity ?? 1) * 100}
                min={0}
                max={100}
                onChange={(v) => patchBoard({ backgroundOpacity: v / 100 })}
              />
            </>
          )}
        </Section>
        <div className="empty-info">
          Select an object to edit its geometry, appearance and animation.
        </div>
      </aside>
    );
  const set = (p: Partial<Shape>) => patch({ ...s, ...p });
  const f = s.fill,
    a = s.appearance ?? {},
    t = s.typography ?? defaultTypography;
  const appearance = (v: Partial<Appearance>) =>
    set({ appearance: { ...a, ...v } });
  const textStyle = (v: Partial<typeof t>) =>
    set({ typography: { ...t, ...v } });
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
  function stop(
    i: number,
    p: Partial<{ offset: number; color: string; opacity: number }>,
  ) {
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
        {s.sketchStyle && (
          <div className="sketch-style-ref">
            <small>Sketch shared style · {s.sketchStyle.name}</small>
            <button onClick={() => set({ sketchStyle: undefined })}>
              Detach
            </button>
          </div>
        )}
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
              onChange={(w) => patch(resize(s, w, s.h))}
            />
            <Field
              label="H"
              value={s.h}
              min={1}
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
          <div className="studio-buttons">
            <button
              className={"sub-button " + (a.flipX ? "active" : "")}
              onClick={() => appearance({ flipX: !a.flipX })}
            >
              Flip H
            </button>
            <button
              className={"sub-button " + (a.flipY ? "active" : "")}
              onClick={() => appearance({ flipY: !a.flipY })}
            >
              Flip V
            </button>
          </div>
        </Section>
        <Section title="Fill">
          <StudioSelect
            className="wide"
            aria-label="Fill type"
            value={f.kind}
            onChange={(e) => paintKind(e.target.value)}
          >
            <option value="solid">Solid color</option>
            <option value="linear">Linear gradient</option>
            <option value="radial">Radial gradient</option>
          </StudioSelect>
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
                  <Field
                    label="Alpha"
                    value={(t.opacity ?? 1) * 100}
                    min={0}
                    max={100}
                    onChange={(v) => stop(i, { opacity: v / 100 })}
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
                  onChange={(angle) =>
                    set({ fill: { ...f, angle, geometry: undefined } })
                  }
                />
              )}
              <details className="gradient-details">
                <summary>Gradient coordinates</summary>
                <div className="field-grid">
                  {(["from", "to"] as const).flatMap((k) =>
                    ([0, 1] as const).map((i) => (
                      <Field
                        key={k + i}
                        label={k + " " + (i ? "Y" : "X")}
                        min={-200}
                        max={200}
                        step={1}
                        value={gradientGeometry(f)[k][i] * 100}
                        onChange={(n) => {
                          const g = gradientGeometry(f);
                          const v = [...g[k]] as [number, number];
                          v[i] = n / 100;
                          set({ fill: { ...f, geometry: { ...g, [k]: v } } });
                        }}
                      />
                    )),
                  )}
                </div>
                <button
                  className="sub-button"
                  onClick={() => set({ fill: { ...f, geometry: undefined } })}
                >
                  Reset coordinates
                </button>
              </details>
            </>
          )}
          <Field
            label="Fill opacity %"
            value={(a.fillOpacity ?? 1) * 100}
            min={0}
            max={100}
            onChange={(v) => appearance({ fillOpacity: v / 100 })}
          />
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
          <Field
            label="Stroke opacity %"
            value={(a.strokeOpacity ?? 1) * 100}
            min={0}
            max={100}
            onChange={(v) => appearance({ strokeOpacity: v / 100 })}
          />
          <div className="field-grid">
            <label className="field-label">
              Cap
              <StudioSelect
                aria-label="Line cap"
                value={a.cap ?? "butt"}
                onChange={(e) =>
                  appearance({ cap: e.target.value as Appearance["cap"] })
                }
              >
                <option>butt</option>
                <option>round</option>
                <option>square</option>
              </StudioSelect>
            </label>
            <label className="field-label">
              Join
              <StudioSelect
                aria-label="Line join"
                value={a.join ?? "miter"}
                onChange={(e) =>
                  appearance({ join: e.target.value as Appearance["join"] })
                }
              >
                <option>miter</option>
                <option>round</option>
                <option>bevel</option>
              </StudioSelect>
            </label>
          </div>
          <label className="field-label">
            Dash pattern
            <StudioSelect
              aria-label="Stroke dash"
              value={JSON.stringify(a.dash ?? [])}
              onChange={(e) => appearance({ dash: JSON.parse(e.target.value) })}
            >
              <option value="[]">Solid</option>
              <option value="[6,4]">Dash</option>
              <option value="[1,4]">Dot</option>
              <option value="[8,3,1,3]">Dash-dot</option>
              {a.dash?.length &&
                !["[6,4]", "[1,4]", "[8,3,1,3]"].includes(
                  JSON.stringify(a.dash),
                ) && (
                  <option value={JSON.stringify(a.dash)}>
                    Imported pattern
                  </option>
                )}
            </StudioSelect>
          </label>
        </Section>
        <Section
          title="Effects & compositing"
          initialOpen={!!a.shadow || !!a.blur || !!a.colorEffect}
        >
          <div className="effect-preset-grid">
            {Object.entries(effectPresets).map(([name, preset]) => (
              <button
                className="sub-button"
                key={name}
                onClick={() => appearance(preset)}
              >
                {name}
              </button>
            ))}
          </div>
          <label className="field-label">
            Color effect
            <StudioSelect
              aria-label="Vector color effect"
              value={a.colorEffect ?? "none"}
              onChange={(e) =>
                appearance({
                  colorEffect:
                    e.target.value === "none"
                      ? undefined
                      : (e.target.value as Appearance["colorEffect"]),
                })
              }
            >
              {["none", "grayscale", "sepia", "invert"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </StudioSelect>
          </label>
          <label className="field-label">
            Blend mode
            <StudioSelect
              aria-label="Blend mode"
              value={a.blend ?? "normal"}
              onChange={(e) =>
                appearance({ blend: e.target.value as Appearance["blend"] })
              }
            >
              {blendModes.map((mode) => (
                <option key={mode}>{mode}</option>
              ))}
            </StudioSelect>
          </label>
          <Field
            label="Gaussian blur"
            min={0}
            max={500}
            step={0.5}
            value={a.blur ?? 0}
            onChange={(blur) => appearance({ blur })}
          />
          <label className="check-row">
            <input
              type="checkbox"
              checked={!!a.shadow}
              onChange={(e) =>
                appearance({
                  shadow: e.target.checked
                    ? { x: 0, y: 4, blur: 12, color: "#000000", opacity: 0.3 }
                    : undefined,
                })
              }
            />{" "}
            Drop shadow
          </label>
          {a.shadow && (
            <>
              <div className="field-grid">
                <Field
                  label="Shadow X"
                  min={-10000}
                  max={10000}
                  value={a.shadow.x}
                  onChange={(x) => appearance({ shadow: { ...a.shadow!, x } })}
                />
                <Field
                  label="Shadow Y"
                  min={-10000}
                  max={10000}
                  value={a.shadow.y}
                  onChange={(y) => appearance({ shadow: { ...a.shadow!, y } })}
                />
                <Field
                  label="Shadow blur"
                  min={0}
                  max={500}
                  value={a.shadow.blur}
                  onChange={(blur) =>
                    appearance({ shadow: { ...a.shadow!, blur } })
                  }
                />
                <Field
                  label="Shadow alpha"
                  min={0}
                  max={100}
                  value={a.shadow.opacity * 100}
                  onChange={(v) =>
                    appearance({ shadow: { ...a.shadow!, opacity: v / 100 } })
                  }
                />
              </div>
              <Color
                label="Shadow color"
                value={a.shadow.color}
                onChange={(color) =>
                  appearance({
                    shadow: {
                      ...a.shadow!,
                      color: color === "none" ? "#000000" : color,
                    },
                  })
                }
              />
            </>
          )}
        </Section>
        {s.kind === "text" && (
          <Section title="Typography">
            <textarea
              className="wide"
              rows={3}
              aria-label="Text content"
              value={s.text}
              onChange={(e) =>
                set({ text: e.target.value, textRuns: undefined })
              }
            />
            {s.textPath && (
              <div className="rich-text-runs">
                <label>
                  Path start offset{" "}
                  <b>{Math.round(s.textPath.offset * 100)}%</b>
                  <input
                    aria-label="Text path offset"
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={s.textPath.offset}
                    onChange={(e) =>
                      set({
                        textPath: {
                          ...s.textPath!,
                          offset: e.target.valueAsNumber,
                        },
                      })
                    }
                  />
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={s.textPath.reverse}
                    onChange={(e) =>
                      set({
                        textPath: { ...s.textPath!, reverse: e.target.checked },
                      })
                    }
                  />{" "}
                  Reverse path direction
                </label>
                <button onClick={() => set({ textPath: undefined })}>
                  Detach text path
                </button>
              </div>
            )}
            {!!s.textRuns?.length && (
              <div className="rich-text-runs">
                <p>
                  {s.textRuns.length} styled text ranges. Editing text content
                  resets range styles.
                </p>
                {s.textRuns.map((r, i) => (
                  <div key={i}>
                    <span title={s.text.slice(r.start, r.end)}>
                      {s.text.slice(r.start, r.end).slice(0, 22)}
                    </span>
                    <input
                      aria-label={"Range " + (i + 1) + " color"}
                      type="color"
                      value={r.color === "none" ? "#000000" : r.color}
                      onChange={(e) =>
                        set({
                          textRuns: s.textRuns!.map((v, j) =>
                            j === i ? { ...v, color: e.target.value } : v,
                          ),
                        })
                      }
                    />
                    <input
                      aria-label={"Range " + (i + 1) + " size"}
                      type="number"
                      min={1}
                      max={1000}
                      value={r.fontSize}
                      onChange={(e) => {
                        const v = e.target.valueAsNumber;
                        if (v >= 1 && v <= 1000)
                          set({
                            textRuns: s.textRuns!.map((t, j) =>
                              j === i ? { ...t, fontSize: v } : t,
                            ),
                          });
                      }}
                    />
                  </div>
                ))}
                <button onClick={() => set({ textRuns: undefined })}>
                  Use one text style
                </button>
              </div>
            )}
            <Field
              label="Size"
              value={s.fontSize}
              min={1}
              max={1000}
              onChange={(fontSize) => set({ fontSize })}
            />
            <FontLibrary
              family={t.family}
              onChange={(family) => textStyle({ family })}
            />
            <label className="field-label">
              Weight
              <StudioSelect
                aria-label="Font weight"
                value={t.weight}
                onChange={(e) => textStyle({ weight: Number(e.target.value) })}
              >
                {[100, 200, 300, 400, 500, 600, 700, 800, 900].map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </StudioSelect>
            </label>
            <div className="studio-buttons">
              {(["left", "center", "right"] as const).map((align) => (
                <button
                  className={
                    "sub-button " + (align === t.align ? "active" : "")
                  }
                  key={align}
                  onClick={() => textStyle({ align })}
                >
                  {align}
                </button>
              ))}
            </div>
            <div className="field-grid">
              <Field
                label="Line height"
                min={0.5}
                max={5}
                step={0.1}
                value={t.lineHeight}
                onChange={(lineHeight) => textStyle({ lineHeight })}
              />
              <Field
                label="Tracking"
                min={-100}
                max={100}
                step={0.1}
                value={t.letterSpacing}
                onChange={(letterSpacing) => textStyle({ letterSpacing })}
              />
            </div>
            <div className="text-decoration-options">
              {(["italic", "underline", "strike"] as const).map((k) => (
                <label className="check-row" key={k}>
                  <input
                    type="checkbox"
                    checked={t[k]}
                    onChange={(e) => textStyle({ [k]: e.target.checked })}
                  />
                  {k}
                </label>
              ))}
            </div>
          </Section>
        )}
        {s.kind === "path" && (
          <Section title="Path geometry">
            <PathGeometry key={s.id} s={s} patch={patch} />
          </Section>
        )}
        <Section title="Geometry measurements" initialOpen={false}>
          <GeometryMeasurements s={s} />
        </Section>
        <Section title="Animation keyframes">
          {animatedProperties
            .filter(
              (p) =>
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
