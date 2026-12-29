import { CodeEditor } from "./CodeEditor";
import { useState, useMemo } from "react";
import { Code2, Copy, Download, FileCode2 } from "lucide-react";
import { DialogShell } from "./WorkspaceDialogs";
import { StudioSelect } from "./StudioControls";
import { svgMarkup, download } from "./format";
import { animatedSvg, frameDocument } from "./animationExport";
import { type Document, parseDocument } from "./model";
import { copySource, withSvgScript, MAX_SVG_SCRIPT } from "./sourceTools";
import { studioConfirm } from "./studioDialogs";
export function SvgSourceStudio({
  doc,
  time,
  selected,
  loop,
  close,
  apply,
}: {
  doc: Document;
  time: number;
  selected: string[];
  loop: boolean;
  close: () => void;
  apply: (d: Document) => void;
}) {
  const [mode, setMode] = useState("artboard"),
    [script, setScript] = useState(doc.svgScript ?? ""),
    [include, setInclude] = useState(false),
    [status, setStatus] = useState(""),
    [tab, setTab] = useState<"svg" | "script">("svg");
  const result = useMemo(() => {
    try {
      const out =
        mode === "animated"
          ? animatedSvg(doc, { loop })
          : {
              markup: svgMarkup(
                mode === "frame" ? frameDocument(doc, time) : doc,
                mode === "selection" ? selected : undefined,
              ),
              warnings: [],
            };
      return {
        ...out,
        markup: include ? withSvgScript(out.markup, script) : out.markup,
        error: "",
      };
    } catch (e) {
      return { markup: "", warnings: [], error: String(e) };
    }
  }, [doc, mode, time, selected, loop, include, script]);
  async function output(save: boolean) {
    if (!result.markup) return;
    if (
      include &&
      script.trim() &&
      !(await studioConfirm(
        "Include executable JavaScript in the exported SVG? It may run when opened as a standalone document. Only share scripts you trust.",
      ))
    )
      return;
    try {
      if (save)
        download(
          doc.name +
            (mode === "animated" ? "-animated" : "") +
            (include ? "-interactive" : "") +
            ".svg",
          new Blob([result.markup], { type: "image/svg+xml" }),
        );
      else await copySource(result.markup);
      setStatus(save ? "SVG downloaded" : "SVG markup copied");
    } catch (e) {
      setStatus(String(e));
    }
  }
  return (
    <DialogShell
      title="SVG Source & JavaScript"
      icon={<Code2 size={20} />}
      close={close}
      wide
    >
      <div className="advanced-toolbar source-toolbar">
        <button
          className={tab === "svg" ? "active sub-button" : "sub-button"}
          onClick={() => setTab("svg")}
        >
          <FileCode2 size={15} /> SVG markup
        </button>
        <button
          className={tab === "script" ? "active sub-button" : "sub-button"}
          onClick={() => setTab("script")}
        >
          JavaScript
        </button>
        <StudioSelect
          aria-label="SVG source mode"
          value={mode}
          onChange={(e) => setMode(e.target.value)}
        >
          <option value="artboard">Current artboard</option>
          <option value="selection" disabled={!selected.length}>
            Selected layers
          </option>
          <option value="frame">Current timeline frame</option>
          <option value="animated">Animated SVG</option>
        </StudioSelect>
        <label className="source-check">
          <input
            type="checkbox"
            checked={include}
            onChange={(e) => setInclude(e.target.checked)}
          />{" "}
          Include JavaScript
        </label>
      </div>
      {tab === "svg" ? (
        <CodeEditor label="Current SVG markup" value={result.markup} />
      ) : (
        <>
          <p className="source-hint">
            JavaScript stays inert inside SVG Studio. It is never executed by
            the canvas, and normal exports exclude it. Explicitly enable it for
            an interactive SVG export.
          </p>
          <CodeEditor
            label="SVG JavaScript"
            value={script}
            change={setScript}
            maxLength={MAX_SVG_SCRIPT}
            placeholder="// JavaScript source is inert inside Studio."
          />
          <button
            className="sub-button"
            onClick={() => {
              try {
                const next = parseDocument(
                  JSON.stringify({ ...doc, svgScript: script || undefined }),
                );
                apply(next);
                setStatus("Script source saved in project; undoable");
              } catch (e) {
                setStatus(String(e));
              }
            }}
          >
            Save script in project
          </button>
        </>
      )}
      <div className="source-hint">
        {result.markup.length.toLocaleString()} characters{" "}
        {result.error || result.warnings.join(" · ")}
      </div>
      <footer className="advanced-toolbar advanced-footer">
        <button
          className="sub-button"
          disabled={!result.markup}
          onClick={() => void output(false)}
        >
          <Copy size={15} /> Copy SVG markup
        </button>
        <button
          className="primary-button"
          disabled={!result.markup}
          onClick={() => void output(true)}
        >
          <Download size={15} /> Download SVG
        </button>
        <span role="status">{status}</span>
      </footer>
    </DialogShell>
  );
}
