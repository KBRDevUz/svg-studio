import { studioConfirm, studioPrompt } from "./studioDialogs";
import { StudioSelect, StudioColor } from "./StudioControls";
import { useMemo, useRef, useState } from "react";
import { Brush, Download, Upload, Plus } from "lucide-react";
import { brushPresets, makeBrushStroke } from "./brush";
import { BrushConfig, BrushSample, isBrushConfig } from "./brushTypes";
import { download } from "./format";
const storage = "svg-studio.custom-brushes.v1";
const ranges: [keyof BrushConfig, string, number, number, number][] = [
  ["size", "Size", 1, 240, 1],
  ["opacity", "Opacity", 0.01, 1, 0.01],
  ["spacing", "Spacing", 0.05, 2, 0.05],
  ["aspect", "Aspect", 0.05, 1, 0.05],
  ["angle", "Angle", -360, 360, 1],
  ["scatter", "Scatter", 0, 3, 0.05],
  ["jitter", "Rotation jitter", 0, 180, 1],
  ["density", "Dab density", 1, 12, 1],
  ["taper", "Taper", 0, 1, 0.05],
  ["pressure", "Pressure response", 0, 1, 0.05],
  ["smoothing", "Smoothing", 0, 1, 0.05],
  ["grain", "Grain", 0, 1, 0.05],
];
function BrushThumbnail({ preset }: { preset: BrushConfig }) {
  const p = useMemo(
    () =>
      makeBrushStroke(
        Array.from({ length: 18 }, (_, i) => ({
          x: i * 6,
          y: 15 + Math.sin(i / 3) * 6,
          pressure: 0.4 + i / 30,
          tilt: 10,
        })),
        { ...preset, size: Math.min(22, preset.size) },
        "#ffffff",
        42,
      ),
    [preset],
  );
  return (
    <svg
      viewBox={`${p.x} ${p.y} ${p.w} ${p.h}`}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
    >
      <path
        d={p.d}
        transform={`translate(${p.x} ${p.y})`}
        fill="currentColor"
        opacity={preset.opacity}
      />
    </svg>
  );
}
export function BrushStudio({
  config,
  setConfig,
  color,
  setColor,
  applyStroke,
  notice,
  close,
}: {
  config: BrushConfig;
  setConfig: (c: BrushConfig) => void;
  color: string;
  setColor: (s: string) => void;
  applyStroke?: () => void;
  notice: (s: string) => void;
  close: () => void;
}) {
  const [custom, setCustom] = useState<BrushConfig[]>(() => {
    try {
      const p = JSON.parse(localStorage.getItem(storage) || "[]");
      return Array.isArray(p) ? p.filter(isBrushConfig).slice(0, 100) : [];
    } catch {
      return [];
    }
  });
  const [practice, setPractice] = useState<BrushSample[]>([]);
  const practiceRef = useRef<BrushSample[]>([]);
  const [category, setCategory] = useState("All"),
    [search, setSearch] = useState("");
  const saveCustom = (items: BrushConfig[]) => {
    try {
      localStorage.setItem(storage, JSON.stringify(items));
      setCustom(items);
    } catch {
      notice("Could not store preset");
    }
  };
  const all = [...brushPresets, ...custom],
    filtered = all.filter(
      (p) =>
        (category === "All" || p.category === category) &&
        p.name.toLowerCase().includes(search.toLowerCase()),
    );
  const preview = makeBrushStroke(
    practice.length
      ? practice
      : Array.from({ length: 24 }, (_, i) => ({
          x: 25 + i * 6,
          y: 45 + Math.sin(i / 5) * 10,
          pressure: 0.4 + i / 40,
          tilt: 10,
        })),
    {
      ...config,
      size: practice.length ? config.size : Math.min(config.size, 36),
    },
    color,
    42,
  );
  async function read(f: File) {
    try {
      if (f.size > 100000) throw Error("Preset too large");
      const c: unknown = JSON.parse(await f.text());
      if (!isBrushConfig(c)) throw Error("Invalid brush preset");
      const next = { ...c, category: "Custom" };
      saveCustom([...custom, next].slice(-100));
      setConfig(next);
    } catch (e) {
      notice(String(e));
    }
  }
  return (
    <aside className="inspector studio-panel">
      <div className="panel-heading">
        <span>
          <Brush size={15} /> Brush Studio
        </span>
        <button onClick={close}>Inspector</button>
      </div>
      <div className="section-content">
        <label>Brush presets</label>
        <input
          placeholder="Search brushes…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="brush-category-row" aria-label="Brush category">
          {[
            "All",
            "Basic",
            "Painting",
            "Traditional",
            "Creative",
            "Custom",
          ].map((c) => (
            <button
              type="button"
              key={c}
              className={category === c ? "active" : ""}
              aria-pressed={category === c}
              onClick={() => setCategory(c)}
            >
              {c}
            </button>
          ))}
        </div>
        <div className="brush-list">
          {filtered.map((p, i) => (
            <button
              key={p.name + i}
              className={p.name === config.name ? "active" : ""}
              title={p.name}
              onClick={() => setConfig({ ...p })}
            >
              <BrushThumbnail preset={p} />
              <span>{p.name}</span>
            </button>
          ))}
        </div>
        {filtered.length === 0 && (
          <p className="empty-info">No brushes match your search.</p>
        )}
        <div className="brush-preview-heading">
          <label>Stroke test</label>
          <button
            type="button"
            onClick={() => {
              practiceRef.current = [];
              setPractice([]);
            }}
            disabled={!practice.length}
          >
            Reset preview
          </button>
        </div>
        <div className="brush-preview">
          <svg
            viewBox="0 0 200 90"
            width="100%"
            height="100"
            aria-label="Draw a test stroke"
            className="brush-practice"
            onPointerDown={(e) => {
              const matrix = e.currentTarget.getScreenCTM();
              if (!matrix) return;
              const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(
                matrix.inverse(),
              );
              practiceRef.current = [
                {
                  x: point.x,
                  y: point.y,
                  pressure: e.pointerType === "pen" ? e.pressure : 0.5,
                  tilt: e.tiltX,
                },
              ];
              setPractice(practiceRef.current);
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (
                !e.currentTarget.hasPointerCapture(e.pointerId) ||
                practiceRef.current.length >= 1500
              )
                return;
              const matrix = e.currentTarget.getScreenCTM();
              if (!matrix) return;
              const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(
                matrix.inverse(),
              );
              practiceRef.current = [
                ...practiceRef.current,
                {
                  x: point.x,
                  y: point.y,
                  pressure: e.pointerType === "pen" ? e.pressure : 0.5,
                  tilt: e.tiltX,
                },
              ];
              setPractice(practiceRef.current);
            }}
            onPointerUp={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId))
                e.currentTarget.releasePointerCapture(e.pointerId);
            }}
          >
            <path
              d={preview.d}
              transform={`translate(${preview.x} ${preview.y})`}
              fill={color}
              opacity={config.opacity}
            />
          </svg>
        </div>
        <label className="inline-field">
          Stroke color{" "}
          <StudioColor
            type="color"
            aria-label="Brush color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
          />
        </label>
        <label>
          Tip
          <StudioSelect
            value={config.tip}
            onChange={(e) =>
              setConfig({
                ...config,
                tip: e.target.value as BrushConfig["tip"],
              })
            }
          >
            {[
              "round",
              "oval",
              "square",
              "diamond",
              "triangle",
              "star",
              "bristle",
            ].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </StudioSelect>
        </label>
        {ranges.map(([key, label, min, max, step]) => (
          <label key={key} className="slider-field">
            <span className="brush-slider-label">
              {label}
              <input
                type="number"
                aria-label={label + " exact value"}
                min={min}
                max={max}
                step={step}
                value={Number(config[key])}
                onChange={(e) => {
                  const value = e.target.valueAsNumber;
                  if (Number.isFinite(value) && value >= min && value <= max)
                    setConfig({
                      ...config,
                      [key]: key === "density" ? Math.round(value) : value,
                    });
                }}
              />
            </span>
            <input
              aria-label={label}
              type="range"
              min={min}
              max={max}
              step={step}
              value={Number(config[key])}
              onChange={(e) =>
                setConfig({ ...config, [key]: e.target.valueAsNumber })
              }
            />
          </label>
        ))}
        {applyStroke && (
          <button className="sub-button" onClick={applyStroke}>
            Update selected stroke
          </button>
        )}
        <button
          className="sub-button"
          onClick={async () => {
            const name = (
              await studioPrompt("Custom brush name", config.name + " copy")
            )?.trim();
            if (name) {
              const c = {
                ...config,
                name: name.slice(0, 80),
                category: "Custom",
              };
              saveCustom([...custom, c].slice(-100));
              setConfig(c);
            }
          }}
        >
          <Plus size={14} /> Save custom preset
        </button>
        {config.category === "Custom" && (
          <button
            className="sub-button"
            onClick={async () => {
              if (
                await studioConfirm(
                  "Remove this custom brush preset from your library?",
                )
              ) {
                saveCustom(custom.filter((p) => p.name !== config.name));
                setConfig(brushPresets[0]);
              }
            }}
          >
            Remove custom preset
          </button>
        )}
        <button
          className="sub-button"
          onClick={() =>
            download(
              config.name + ".svgbrush",
              new Blob([JSON.stringify(config, null, 2)], {
                type: "application/json",
              }),
            )
          }
        >
          <Download size={14} /> Export preset
        </button>
        <label className="sub-button import-label">
          <Upload size={14} /> Import preset
          <input
            type="file"
            accept=".svgbrush,.json"
            onChange={(e) => {
              if (e.target.files?.[0]) void read(e.target.files[0]);
              e.target.value = "";
            }}
          />
        </label>
      </div>
    </aside>
  );
}
