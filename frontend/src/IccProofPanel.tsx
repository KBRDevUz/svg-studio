import { StudioSelect } from "./StudioControls";
import { useEffect, useRef, useState } from "react";
import { Document, activeBoard } from "./model";
import {
  builtinProofs,
  IccProfile,
  parseIcc,
  proofColor,
  proofPixels,
} from "./icc";
import { svgMarkup } from "./format";
export function IccProofPanel({
  doc,
  color,
  notify,
}: {
  doc: Document;
  color: string;
  notify: (s: string) => void;
}) {
  const [imported, setImported] = useState<IccProfile | null>(null),
    [selected, setSelected] = useState<keyof typeof builtinProofs | "custom">(
      "srgb",
    );
  const [warning, setWarning] = useState(false),
    [preview, setPreview] = useState<{
      url: string;
      w: number;
      h: number;
      bad: number;
      visible: number;
    } | null>(null),
    [busy, setBusy] = useState(false);
  const generation = useRef(0),
    fileGeneration = useRef(0),
    mounted = useRef(true);
  const profile =
    selected === "custom"
      ? (imported ?? builtinProofs.srgb)
      : builtinProofs[selected];
  const proof = proofColor(profile, color);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      generation.current++;
      fileGeneration.current++;
    };
  }, []);
  useEffect(() => {
    generation.current++;
    setPreview(null);
    setBusy(false);
  }, [doc, profile, warning]);
  async function render() {
    const id = ++generation.current;
    setBusy(true);
    let url = "";
    try {
      const b = activeBoard(doc),
        scale = Math.min(1, 720 / Math.max(b.width, b.height));
      const w = Math.max(1, Math.round(b.width * scale)),
        h = Math.max(1, Math.round(b.height * scale));
      // Render the current artwork to a separate bounded preview (never modify the source).
      const svg = svgMarkup(doc).replace(
        /^(<svg[^>]*?width=")[^"]+(" height=")[^"]+(")/,
        (_, a, b, c) => a + w + b + h + c,
      );
      url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
      const img = new Image();
      img.src = url;
      await img.decode();
      if (id !== generation.current || !mounted.current) return;
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d", { willReadFrequently: true })!;
      ctx.drawImage(img, 0, 0, w, h);
      const data = ctx.getImageData(0, 0, w, h),
        result = proofPixels(profile, data.data, warning);
      ctx.putImageData(data, 0, 0);
      setPreview({
        url: c.toDataURL("image/png"),
        w,
        h,
        bad: result.outOfGamut,
        visible: result.visible,
      });
    } catch (e) {
      if (id === generation.current && mounted.current) notify(String(e));
    } finally {
      if (url) URL.revokeObjectURL(url);
      if (id === generation.current && mounted.current) setBusy(false);
    }
  }
  return (
    <section className="icc-proof">
      <h3>ICC soft proof</h3>
      <StudioSelect
        aria-label="Proof color profile"
        value={selected}
        onChange={(e) => setSelected(e.target.value as typeof selected)}
      >
        <option value="srgb">sRGB</option>
        <option value="p3">Display P3</option>
        <option value="adobe">Adobe RGB (1998)</option>
        {imported && <option value="custom">{imported.name}</option>}
      </StudioSelect>
      <label className="sub-button import-label">
        Load RGB ICC / ICM
        <input
          type="file"
          aria-label="Import ICC profile"
          accept=".icc,.icm,application/vnd.iccprofile"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            const id = ++fileGeneration.current;
            try {
              if (file.size > 4_000_000)
                throw Error("ICC profile exceeds 4 MB");
              const p = parseIcc(
                new Uint8Array(await file.arrayBuffer()),
                file.name,
              );
              if (mounted.current && id === fileGeneration.current) {
                setImported(p);
                setSelected("custom");
                notify("RGB matrix ICC profile loaded");
              }
            } catch (err) {
              if (mounted.current && id === fileGeneration.current)
                notify(String(err));
            }
          }}
        />
      </label>
      <div className="proof-colors">
        <div>
          <span>Source</span>
          <div style={{ background: color }} />
          <code>{color.toUpperCase()}</code>
        </div>
        <div>
          <span>Proof</span>
          <div style={{ background: proof.color }} />
          <code>{proof.color.toUpperCase()}</code>
        </div>
      </div>
      <small>
        {proof.outOfGamut
          ? "Outside selected RGB gamut"
          : "Within selected RGB gamut"}{" "}
        · device RGB {proof.device?.map((v) => Math.round(v * 255)).join(" / ")}
      </small>
      <label className="check-row">
        <input
          type="checkbox"
          checked={warning}
          onChange={(e) => setWarning(e.target.checked)}
        />{" "}
        Highlight out-of-gamut pixels
      </label>
      <button
        className="sub-button"
        onClick={() => void render()}
        disabled={busy}
      >
        {busy ? "Proofing…" : "Proof active artboard"}
      </button>
      {preview && (
        <>
          <img
            className="icc-preview"
            src={preview.url}
            width={preview.w}
            height={preview.h}
            alt="Color-managed RGB artboard preview"
          />
          <small>
            {preview.visible
              ? ((preview.bad / preview.visible) * 100).toFixed(2)
              : "0.00"}
            % visible pixels outside profile gamut
          </small>
        </>
      )}
      <small>
        RGB matrix/TRC · relative colorimetric preview. CMYK/LUT profiles and
        calibrated monitor simulation are not supported.
      </small>
    </section>
  );
}
