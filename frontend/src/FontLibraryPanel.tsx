import { useRef, useState, useSyncExternalStore } from "react";
import { Upload, Trash2 } from "lucide-react";
import {
  fontSnapshot,
  importFont,
  removeFont,
  setFontEmbedding,
  subscribeFonts,
} from "./fontLibrary";
import { StudioSelect } from "./StudioControls";
const system = [
  "sans-serif",
  "serif",
  "monospace",
  "Arial",
  "Helvetica",
  "Inter",
  "Segoe UI",
  "Georgia",
  "Verdana",
  "Tahoma",
  "Courier New",
  "Times New Roman",
];
export function FontLibrary({
  family,
  onChange,
}: {
  family: string;
  onChange: (v: string) => void;
}) {
  const fonts = useSyncExternalStore(
    subscribeFonts,
    fontSnapshot,
    fontSnapshot,
  );
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  // Show the user's choice synchronously while IndexedDB commits. React otherwise
  // restores the controlled checkbox to the stale stored value after the click.
  const [pendingEmbedding, setPendingEmbedding] = useState<{
    id: string;
    checked: boolean;
  } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const local = fonts.find((f) => f.family === family);
  const known = [...system, ...fonts.map((f) => f.family)].includes(family);
  async function action(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setStatus("");
    try {
      await work();
    } catch (err) {
      setStatus(String(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="font-library">
      <label className="field-label">
        Font family
        <StudioSelect
          aria-label="Font family"
          value={family}
          onChange={(e) => onChange(e.target.value)}
        >
          {!known && <option value={family}>{family}</option>}
          <optgroup label="System families">
            {system.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </optgroup>
          {fonts.length > 0 && (
            <optgroup label="Imported fonts">
              {fonts.map((f) => (
                <option key={f.id} value={f.family}>
                  {f.filename}
                </option>
              ))}
            </optgroup>
          )}
        </StudioSelect>
      </label>
      <input
        aria-label="Custom font family name"
        key={family}
        defaultValue={family}
        onBlur={(e) => {
          const v = e.target.value.trim();
          if (v && v.length <= 200 && /^[-\p{L}\p{N} ., _]+$/u.test(v))
            onChange(v);
          else e.target.value = family;
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
      <div className="font-preview" style={{ fontFamily: family }}>
        Aa Bb 123 — Studio
      </div>
      <div className="font-row">
        <button
          className="sub-button"
          disabled={busy}
          type="button"
          onClick={() => input.current?.click()}
        >
          <Upload size={14} /> Import font
        </button>
        {local && (
          <button
            type="button"
            className="icon-button"
            title="Remove imported font"
            disabled={busy}
            onClick={() => {
              if (!local) return;
              void action(async () => {
                await removeFont(local.id);
                onChange("sans-serif");
                setStatus(
                  "Font removed from the local library. Existing documents may require re-import.",
                );
              });
            }}
          >
            <Trash2 size={14} />
          </button>
        )}
        <input
          ref={input}
          type="file"
          accept=".ttf,.otf,.woff,.woff2"
          aria-label="Import local font file"
          tabIndex={-1}
          onChange={(e) => {
            const f = e.currentTarget.files?.[0];
            e.currentTarget.value = "";
            if (f)
              void action(async () => {
                const record = await importFont(f);
                onChange(record.family);
                setStatus("Font saved to your local library.");
              });
          }}
        />
      </div>
      {local && (
        <label className="check-row">
          <input
            type="checkbox"
            checked={
              pendingEmbedding?.id === local.id
                ? pendingEmbedding.checked
                : local.embed
            }
            disabled={busy}
            onChange={(e) => {
              const checked = e.target.checked;
              setPendingEmbedding({ id: local.id, checked });
              void action(async () => {
                try {
                  // Grant waits for storage; revocation blocks embedding immediately.
                  await setFontEmbedding(local.id, checked);
                } finally {
                  setPendingEmbedding(null);
                }
              });
            }}
          />{" "}
          Embed in SVG exports if license permits
        </label>
      )}
      {status && <small role="status">{status}</small>}
    </div>
  );
}
