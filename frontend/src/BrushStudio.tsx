import { useState } from "react";
import { Brush, Download, Upload, Plus } from "lucide-react";
import { brushPresets, makeBrushStroke } from "./brush";
import { BrushConfig, isBrushConfig } from "./brushTypes";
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
    Array.from({ length: 24 }, (_, i) => ({
      x: i * 6,
      y: 30 + Math.sin(i / 5) * 10,
      pressure: 0.4 + i / 40,
      tilt: 10,
    })),
    { ...config, size: Math.min(config.size, 36) },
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
        <select
          aria-label="Brush category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          {[
            "All",
            "Basic",
            "Painting",
            "Traditional",
            "Creative",
            "Custom",
          ].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <div className="brush-list">
          {filtered.map((p, i) => (
            <button
              key={p.name + i}
              className={p.name === config.name ? "active" : ""}
              title={p.name}
              onClick={() => setConfig({ ...p })}
            >
              <span
                className="brush-tip"
                style={{
                  width: Math.max(4, Math.min(22, p.size / 3)),
                  height: Math.max(3, Math.min(22, p.size / 3) * p.aspect),
                  borderRadius:
                    p.tip === "round" || p.tip === "oval" ? "50%" : "2px",
                  transform: "rotate(" + p.angle + "deg)",
                }}
              />
              <span>{p.name}</span>
            </button>
          ))}
        </div>
        <div className="brush-preview">
          <svg
            viewBox={
              preview.x + " " + preview.y + " " + preview.w + " " + preview.h
            }
            width="100%"
            height="70"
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
          <input
            type="color"
            aria-label="Brush color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
          />
        </label>
        <label>
          Tip
          <select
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
          </select>
        </label>
        {ranges.map(([key, label, min, max, step]) => (
          <label key={key} className="slider-field">
            <span>
              {label} <b>{Number(config[key]).toFixed(step < 1 ? 2 : 0)}</b>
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
          onClick={() => {
            const name = prompt(
              "Custom brush name",
              config.name + " copy",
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
