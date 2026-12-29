import { useState } from "react";
import {
  Palette,
  Pipette,
  PaintBucket,
  Download,
  Upload,
  Plus,
} from "lucide-react";
import {
  ColorMode,
  Harmony,
  modes,
  channels,
  fromChannels,
  harmony,
  contrast,
  documentColors,
  extractPalette,
  mix,
} from "./color";
import { IccProofPanel } from "./IccProofPanel";
import { Document, Shape, validColor } from "./model";
import { download } from "./format";
export function ColorStudio({
  doc,
  color,
  setColor,
  objects,
  apply,
  replace,
  eyedrop,
  bucket,
  close,
  notify,
}: {
  doc: Document;
  color: string;
  setColor: (v: string) => void;
  objects: Shape[];
  apply: (color: string, target: "fill" | "stroke") => void;
  replace: (old: string, next: string) => void;
  eyedrop: () => void;
  bucket: () => void;
  close: () => void;
  notify: (s: string) => void;
}) {
  const [mode, setMode] = useState<ColorMode>("HSL"),
    [kind, setKind] = useState<Harmony>("analogous"),
    [compare, setCompare] = useState("#ffffff"),
    [old, setOld] = useState("#8470ef"),
    [extract, setExtract] = useState<string[]>([]);
  const key = "svg-studio.palette.v1";
  const [saved, setSaved] = useState<string[]>(() => {
    try {
      const p = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(p)
        ? p.filter((c) => validColor(c) && c !== "none").slice(0, 128)
        : [];
    } catch {
      return [];
    }
  });
  function store(colors: string[]) {
    const next = [...new Set(colors)].slice(0, 128);
    setSaved(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      notify("Could not save palette");
    }
  }
  const values = channels(color, mode),
    ratio = contrast(color, compare),
    palette = harmony(color, kind),
    swatches = (list: string[]) => (
      <div className="swatches">
        {list.map((c, i) => (
          <button
            title={c}
            aria-label={"Choose " + c}
            key={c + i}
            onClick={() => setColor(c)}
            style={{ background: c }}
          />
        ))}
      </div>
    );
  return (
    <aside className="inspector studio-panel">
      <div className="panel-heading">
        <span>
          <Palette size={15} /> Color Studio
        </span>
        <button onClick={close}>Inspector</button>
      </div>
      <div className="section-content">
        <div className="color-sample" style={{ background: color }}>
          <span
            style={{
              color: contrast(color, "#ffffff") > 4.5 ? "#fff" : "#000",
            }}
          >
            {color.toUpperCase()}
          </span>
        </div>
        <div className="color-field">
          <input
            type="color"
            aria-label="Studio color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
          />
          <input
            key={color}
            defaultValue={color}
            aria-label="Studio HEX"
            onBlur={(e) => {
              if (validColor(e.target.value) && e.target.value !== "none")
                setColor(fromChannels("RGB", channels(e.target.value, "RGB")));
              else e.target.value = color;
            }}
          />
        </div>
        <select
          aria-label="Color model"
          value={mode}
          onChange={(e) => setMode(e.target.value as ColorMode)}
        >
          {Object.keys(modes).map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
        {mode === "CMYK" && (
          <small>Unprofiled conversion; not print ICC proofing.</small>
        )}
        {values.map((n, i) => (
          <label className="slider-field" key={mode + i}>
            <span>
              {modes[mode].channels[i]}{" "}
              <b>{n.toFixed(mode.startsWith("OK") ? 3 : 1)}</b>
            </span>
            <input
              type="range"
              aria-label={modes[mode].channels[i]}
              min={modes[mode].ranges[i][0]}
              max={modes[mode].ranges[i][1]}
              step={modes[mode].step}
              value={n}
              onChange={(e) =>
                setColor(
                  fromChannels(
                    mode,
                    values.map((v, j) =>
                      i === j ? e.target.valueAsNumber : v,
                    ),
                  ),
                )
              }
            />
          </label>
        ))}
        <IccProofPanel doc={doc} color={color} notify={notify} />
        <div className="studio-buttons">
          <button className="sub-button" onClick={() => apply(color, "fill")}>
            Apply fill
          </button>
          <button className="sub-button" onClick={() => apply(color, "stroke")}>
            Apply stroke
          </button>
          <button className="sub-button" onClick={eyedrop}>
            <Pipette size={13} /> Sample
          </button>
          <button className="sub-button" onClick={bucket}>
            <PaintBucket size={13} /> Bucket
          </button>
        </div>
        <h4>Color harmony</h4>
        <select
          aria-label="Color harmony"
          value={kind}
          onChange={(e) => setKind(e.target.value as Harmony)}
        >
          {[
            "analogous",
            "complementary",
            "triadic",
            "tetradic",
            "split",
            "monochrome",
          ].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        {swatches(palette)}
        <h4>Tints and shades</h4>
        {swatches([0.8, 0.55, 0.3, 0].map((t) => mix(color, "#ffffff", t)))}
        {swatches([0.2, 0.4, 0.6, 0.8].map((t) => mix(color, "#000000", t)))}
        <h4>Mix / contrast</h4>
        <label className="inline-field">
          Compare color
          <input
            type="color"
            value={compare}
            onChange={(e) => setCompare(e.target.value)}
          />
        </label>
        {swatches([0, 0.25, 0.5, 0.75, 1].map((t) => mix(color, compare, t)))}
        <div
          className="contrast-preview"
          style={{ background: compare, color }}
        >
          Aa{" "}
          <span>
            {ratio.toFixed(2)}:1 ·{" "}
            {ratio >= 7
              ? "AAA"
              : ratio >= 4.5
                ? "AA"
                : ratio >= 3
                  ? "AA large text"
                  : "Low contrast"}
          </span>
        </div>
        <h4>Document colors</h4>
        {swatches(documentColors(objects))}
        <div className="inline-field">
          <label>
            Replace{" "}
            <input
              type="color"
              aria-label="Replace source color"
              value={old}
              onChange={(e) => setOld(e.target.value)}
            />
          </label>
          <button className="sub-button" onClick={() => replace(old, color)}>
            Replace all
          </button>
        </div>
        <h4>My palette</h4>
        {swatches(saved)}
        <button className="sub-button" onClick={() => store([...saved, color])}>
          <Plus size={13} /> Add color
        </button>
        <button
          className="sub-button"
          onClick={() => store([...saved, ...palette])}
        >
          Save harmony
        </button>
        <button
          className="sub-button"
          onClick={() =>
            download(
              "palette.svgpalette",
              new Blob(
                [JSON.stringify({ version: 1, colors: saved }, null, 2)],
                { type: "application/json" },
              ),
            )
          }
        >
          <Download size={13} /> Export palette
        </button>
        <label className="sub-button import-label">
          <Upload size={13} /> Import palette
          <input
            type="file"
            accept=".svgpalette,.json"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                if (f.size > 100000) throw Error("Palette too large");
                const data = JSON.parse(await f.text());
                if (
                  data.version !== 1 ||
                  !Array.isArray(data.colors) ||
                  !data.colors.every(
                    (c: unknown) => validColor(c) && c !== "none",
                  )
                )
                  throw Error("Invalid palette");
                store([...saved, ...data.colors]);
              } catch (err) {
                notify(String(err));
              }
              e.target.value = "";
            }}
          />
        </label>
        <label className="sub-button import-label">
          <Upload size={13} /> Extract palette from image
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f)
                try {
                  setExtract(await extractPalette(f));
                } catch (err) {
                  notify(String(err));
                }
              e.target.value = "";
            }}
          />
        </label>
        {extract.length > 0 && (
          <>
            {swatches(extract)}
            <button
              className="sub-button"
              onClick={() => store([...saved, ...extract])}
            >
              Save extracted colors
            </button>
          </>
        )}
      </div>
    </aside>
  );
}
