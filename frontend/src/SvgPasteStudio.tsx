import { rememberDraft, restoreDraft, type SourceDraft } from "./sourceDrafts";
import { CodeEditor } from "./CodeEditor";
import { useDeferredValue, useMemo, useRef, useState } from "react";
import {
  Code2,
  FolderOpen,
  Save,
  Copy,
  PanelTop,
  Pencil,
  Upload,
} from "lucide-react";
import { DialogShell } from "./WorkspaceDialogs";
import { StudioSelect } from "./StudioControls";
import { importSvg, svgMarkup, download } from "./format";
import { uid, type Document as StudioDocument } from "./model";
import {
  copySource,
  findSvgSpans,
  replaceSvgSpan,
  rebaseSvgSpan,
  relativeSourcePath,
  MAX_SOURCE,
  type SvgSpan,
} from "./sourceTools";
import { studioConfirm } from "./studioDialogs";
import {
  createSourceCheckpoint,
  restoreSourceCheckpoint,
  parseSourceCheckpoint,
  checkReconnect,
} from "./sourceRecovery";
import {
  writeSourceCheckpoint,
  readSourceCheckpoint,
  deleteSourceCheckpoint,
} from "./workspace";

type WritableFile = {
  write: (value: string) => Promise<void>;
  close: () => Promise<void>;
  abort: () => Promise<void>;
};
type FileHandle = {
  kind: "file";
  name: string;
  getFile: () => Promise<File>;
  createWritable: () => Promise<WritableFile>;
};
type DirHandle = {
  kind: "directory";
  name: string;
  values: () => AsyncIterable<FileHandle | DirHandle>;
};
type PickerWindow = Window & {
  showOpenFilePicker?: (options: unknown) => Promise<FileHandle[]>;
  showDirectoryPicker?: (options: unknown) => Promise<DirHandle>;
};
type SourceFile = {
  key: string;
  name: string;
  handle?: FileHandle;
  file?: File;
};
export type PasteSession = {
  source: string;
  css: string;
  js: string;
  name: string;
  file?: FileHandle;
  original?: string;
  files: SourceFile[];
  activeKey: string;
  activeFile?: SourceFile;
  drafts: SourceDraft[];
  draftFiles: SourceFile[];
  editing?: { span: SvgSpan; docId: string };
};
const scratchSource =
  '<main class="page">\n  <h1>SVG Paste</h1>\n  <svg xmlns="http://www.w3.org/2000/svg" width="240" height="140" viewBox="0 0 240 140">\n    <rect x="20" y="20" width="200" height="100" rx="16" fill="#7864df"/>\n  </svg>\n</main>';
export const defaultPasteSession = (): PasteSession => ({
  source: scratchSource,
  original: scratchSource,
  css: ".page { padding: 24px; font: 16px system-ui; }",
  js: "",
  name: "index.html",
  files: [],
  activeKey: "scratch",
  drafts: [],
  draftFiles: [],
});
/** Static web preview: only passive markup, no script, network, navigation or host access. */
export function safePreview(source: string, css: string) {
  const template = document.createElement("template");
  template.innerHTML = source;
  const html = template.content;
  html
    .querySelectorAll(
      "script,iframe,frame,object,embed,link,meta,base,form,foreignObject,audio,video,source,template",
    )
    .forEach((n) => n.remove());
  for (const el of html.querySelectorAll("*")) {
    for (const a of Array.from(el.attributes)) {
      if (
        /^on/i.test(a.name) ||
        ["srcset", "action", "formaction", "ping", "target", "srcdoc"].includes(
          a.name.toLowerCase(),
        )
      )
        el.removeAttribute(a.name);
      else if (
        ["href", "xlink:href", "src", "poster"].includes(
          a.name.toLowerCase(),
        ) &&
        !/^#|^data:image\/(?:png|jpeg|webp|gif);base64,/i.test(a.value)
      )
        el.removeAttribute(a.name);
    }
  }
  const style = document.createElement("style");
  style.textContent = css.replace(/<\/style/gi, "<\\/style");
  const csp = document.createElement("meta");
  csp.httpEquiv = "Content-Security-Policy";
  csp.content =
    "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; form-action 'none'; base-uri 'none'";
  return (
    "<!doctype html><html><head>" +
    csp.outerHTML +
    style.outerHTML +
    "</head><body>" +
    template.innerHTML +
    "</body></html>"
  );
}
export function SvgPasteStudio({
  session,
  change,
  doc,
  edit,
  close,
}: {
  session: PasteSession;
  change: (s: PasteSession) => void;
  doc: StudioDocument;
  edit: (doc: StudioDocument) => void;
  close: () => void;
}) {
  const [layout, setLayout] = useState({
    width: "",
    height: "",
    x: 0,
    y: 0,
    rotation: 0,
    scale: 1,
  });
  const [tab, setTab] = useState<"source" | "css" | "js">("source"),
    [index, setIndex] = useState(0),
    [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false),
    [preview, setPreview] = useState(true);
  const [localCss, setLocalCss] = useState<{
    key: string;
    source: string;
    css: string;
    count: number;
  } | null>(null);
  const input = useRef<HTMLInputElement>(null),
    folder = useRef<HTMLInputElement>(null);
  const latest = useRef(session);
  latest.current = session;
  const busyRef = useRef(false);
  const spans = useMemo(() => {
    try {
      return findSvgSpans(session.source);
    } catch {
      return [];
    }
  }, [session.source]);
  const selected = spans[index],
    link = session.editing,
    canApply = link?.docId === doc.id;
  const deferredSource = useDeferredValue(session.source),
    deferredCss = useDeferredValue(session.css);
  const linkedCss =
    localCss?.key === session.activeKey && localCss.source === deferredSource
      ? localCss.css
      : "";
  const previewText = useMemo(
    () =>
      preview
        ? safePreview(deferredSource, linkedCss + "\n" + deferredCss)
        : "",
    [deferredSource, deferredCss, linkedCss, preview],
  );
  function patch(p: Partial<PasteSession>) {
    const next = { ...latest.current, ...p };
    latest.current = next;
    change(next);
  }
  const dirty = session.source !== session.original;
  const selectable = useMemo(
    () => [
      ...new Map(
        [
          ...session.files,
          ...session.draftFiles,
          ...(session.activeFile ? [session.activeFile] : []),
        ].map((f) => [f.key, f]),
      ).values(),
    ],
    [session.files, session.draftFiles, session.activeFile],
  );

  async function load(f: SourceFile, files = latest.current.files) {
    if (busyRef.current || f.key === latest.current.activeKey) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const old = latest.current;
      if (
        old.editing &&
        !(await studioConfirm(
          "Switch files and unlink the pending visual SVG edit? Source drafts are retained.",
        ))
      )
        return;
      const drafts = rememberDraft(old.drafts, {
        key: old.activeKey,
        name: old.name,
        source: old.source,
        original: old.original,
      });
      let disk = scratchSource;
      if (f.handle || f.file) {
        const file = await (f.handle?.getFile() ?? f.file!);
        if (file.size > MAX_SOURCE) throw Error("Source file exceeds 2 MB");
        disk = await file.text();
      } else
        disk = drafts.find((d) => d.key === f.key)?.original ?? scratchSource;
      const restored = restoreDraft(drafts, f.key, disk);
      const keys = new Set(drafts.map((d) => d.key));
      const draftFiles = [
        ...new Map(
          [
            ...old.draftFiles,
            old.activeFile ?? { key: old.activeKey, name: old.name },
          ]
            .filter((file) => keys.has(file.key))
            .map((file) => [file.key, file]),
        ).values(),
      ];
      patch({
        source: restored.source,
        original: restored.original,
        name: f.name,
        file: f.handle,
        files,
        activeKey: f.key,
        activeFile: f,
        editing: undefined,
        drafts,
        draftFiles,
      });
      setIndex(0);
      setTab("source");
      setStatus(
        restored.conflict
          ? "Unsaved draft restored; disk changed, so save is blocked until you reload or copy the draft."
          : "Opened " +
              f.name +
              (restored.source !== restored.original
                ? " · unsaved draft restored"
                : ""),
      );
    } catch (e) {
      setStatus(String(e));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  async function loadLinkedCss() {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const s = latest.current,
        template = document.createElement("template");
      template.innerHTML = s.source;
      const refs = [
        ...new Set(
          Array.from(
            template.content.querySelectorAll("link[rel~='stylesheet'][href]"),
          )
            .map((n) =>
              relativeSourcePath(s.name, n.getAttribute("href") ?? ""),
            )
            .filter((v): v is string => !!v && /\.css$/i.test(v)),
        ),
      ].slice(0, 30);
      let css = "",
        count = 0;
      for (const path of refs) {
        const file = s.files.find((f) => f.name === path);
        if (!file) continue; // only user-selected files
        const draft = s.drafts.find((d) => d.key === file.key);
        let source: string;
        if (draft) source = draft.source;
        else {
          const raw = await (file.handle?.getFile() ?? file.file!);
          if (raw.size > 250000) continue;
          source = await raw.text();
        }
        if (css.length + source.length > 500000) break;
        css += "\n" + source;
        count++;
      }
      setLocalCss({ key: s.activeKey, source: s.source, css, count });
      setStatus(
        count
          ? count + " selected-folder stylesheet(s) loaded into static preview"
          : "No matching local stylesheets in the selected folder",
      );
    } catch (e) {
      setStatus(String(e));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  async function discardCurrent() {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const s = latest.current;
      if (
        !(await studioConfirm(
          "Discard unsaved source edits and reload the original file?",
        ))
      )
        return;
      let source = s.original ?? scratchSource;
      if (s.activeFile?.handle || s.activeFile?.file) {
        const f = await (s.activeFile.handle?.getFile() ?? s.activeFile.file!);
        if (f.size > MAX_SOURCE) throw Error("Source exceeds 2 MB");
        source = await f.text();
      }
      patch({
        source,
        original: source,
        editing: undefined,
        drafts: s.drafts.filter((d) => d.key !== s.activeKey),
        draftFiles: s.draftFiles.filter((f) => f.key !== s.activeKey),
      });
      setIndex(0);
      setStatus("Original source restored");
    } catch (e) {
      setStatus(String(e));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  async function checkpoint(action: "save" | "restore" | "delete") {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      if (action === "save") {
        if (
          !(await studioConfirm(
            "Save a local recovery checkpoint of the current HTML, CSS, JavaScript and unsaved drafts? This can contain private source code. It replaces the previous checkpoint and is stored unencrypted on this device.",
          ))
        )
          return;
        await writeSourceCheckpoint(createSourceCheckpoint(latest.current));
        setStatus(
          "Local source checkpoint saved. Restore it after reopening Studio.",
        );
      } else if (action === "restore") {
        const record = await readSourceCheckpoint();
        if (record === undefined) throw Error("No local source checkpoint");
        const parsed = parseSourceCheckpoint(record);
        if (
          !(await studioConfirm(
            "Restore checkpoint from " +
              new Date(parsed.updated).toLocaleString() +
              "? This replaces the current source workspace and unlinks visual edits. Files must be reconnected before saving in place.",
          ))
        )
          return;
        const restored = restoreSourceCheckpoint(parsed);
        latest.current = restored;
        change(restored);
        setIndex(0);
        setTab("source");
        setLocalCss(null);
        setStatus(
          "Checkpoint restored. Source files are detached; reconnect the original file or download a copy.",
        );
      } else {
        if (
          !(await studioConfirm(
            "Delete the local source recovery checkpoint? Open drafts and original files are not changed.",
          ))
        )
          return;
        await deleteSourceCheckpoint();
        setStatus("Local source checkpoint deleted.");
      }
    } catch (e) {
      setStatus(String(e));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  async function reconnectFile() {
    const picker = (window as PickerWindow).showOpenFilePicker;
    if (busyRef.current || !picker) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const s = latest.current;
      const [handle] = await picker.call(window, { multiple: false });
      if (!handle) return;
      const file = await handle.getFile();
      if (file.size > MAX_SOURCE) throw Error("Source file exceeds 2 MB");
      checkReconnect(s.name, s.original, handle.name, await file.text());
      const activeFile = { key: s.activeKey, name: s.name, handle };
      patch({
        file: handle,
        activeFile,
        draftFiles: s.draftFiles.map((f) =>
          f.key === s.activeKey ? activeFile : f,
        ),
      });
      setStatus(
        "Original file reconnected. Save selected file uses the existing confirmation and conflict check.",
      );
    } catch (e) {
      if ((e as Error).name !== "AbortError") setStatus(String(e));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  async function chooseFile() {
    const w = window as PickerWindow;
    if (!w.showOpenFilePicker) {
      input.current?.click();
      return;
    }
    try {
      const [handle] = await w.showOpenFilePicker({ multiple: false });
      if (handle) await load({ key: uid(), name: handle.name, handle });
    } catch (e) {
      if ((e as Error).name !== "AbortError") setStatus(String(e));
    }
  }
  async function chooseFolder() {
    const w = window as PickerWindow;
    if (!w.showDirectoryPicker) {
      folder.current?.click();
      return;
    }
    try {
      const root = await w.showDirectoryPicker({ mode: "readwrite" }),
        files: SourceFile[] = [];
      let visited = 0;
      async function walk(dir: DirHandle, path: string, depth: number) {
        if (depth > 5) return;
        for await (const h of dir.values()) {
          if (++visited > 1000 || files.length >= 200) return;
          if (h.kind === "directory") {
            if (!["node_modules", ".git", "dist", "build"].includes(h.name))
              await walk(h, path + h.name + "/", depth + 1);
          } else if (
            /\.(html?|svg|css|js|tsx?|jsx|php|vue|svelte|xml|py|rs|txt)$/i.test(
              h.name,
            )
          )
            files.push({ key: uid(), name: path + h.name, handle: h });
        }
      }
      await walk(root, "", 0);
      files.sort((a, b) => a.name.localeCompare(b.name));
      patch({ files });
      setStatus(files.length + " source files available; choose one to edit.");
    } catch (e) {
      if ((e as Error).name !== "AbortError") setStatus(String(e));
    }
  }
  async function visualEdit() {
    if (!selected) return;
    try {
      const raw = selected.markup.replace(/^<svg\b(?=[^>]*>)/i, "<svg");
      const xml = new DOMParser().parseFromString(
        raw.includes("xmlns=")
          ? raw
          : raw.replace(/^<svg\b/, '<svg xmlns="http://www.w3.org/2000/svg"'),
        "image/svg+xml",
      );
      if (xml.querySelector("parsererror")) throw Error("Invalid SVG markup");
      const root = xml.documentElement;
      for (const a of Array.from(root.attributes))
        if (
          a.name === "class" ||
          a.name === "role" ||
          a.name === "style" ||
          a.name === "preserveAspectRatio" ||
          a.name === "tabindex" ||
          a.name.startsWith("aria-") ||
          a.name.startsWith("data-")
        )
          root.removeAttribute(a.name);
      const out = importSvg(new XMLSerializer().serializeToString(root));
      out.document.name = session.name + " · SVG " + (index + 1);
      if (
        !(await studioConfirm(
          "Open this SVG in the full Studio? The current document will be archived. Return to SVG Paste to apply the edited markup." +
            (out.warnings.length ? "\n" + out.warnings.join("\n") : ""),
        ))
      )
        return;
      patch({ editing: { span: selected, docId: out.document.id } });
      edit(out.document);
    } catch (e) {
      setStatus("Could not edit SVG: " + String(e));
    }
  }
  function applySvg() {
    if (!link || !canApply) return;
    try {
      const old = new DOMParser().parseFromString(
        link.span.markup,
        "image/svg+xml",
      ).documentElement;
      const next = new DOMParser().parseFromString(
        svgMarkup(doc),
        "image/svg+xml",
      ).documentElement;
      for (const a of Array.from(old.attributes))
        if (
          [
            "id",
            "class",
            "role",
            "style",
            "tabindex",
            "preserveAspectRatio",
          ].includes(a.name) ||
          a.name.startsWith("aria-") ||
          a.name.startsWith("data-")
        )
          next.setAttribute(a.name, a.value);
      const vb = (old.getAttribute("viewBox") ?? "")
        .trim()
        .split(/[ ,]+/)
        .map(Number);
      if (vb.length === 4 && vb.every(Number.isFinite)) {
        for (const [attr, dimension] of [
          ["width", vb[2]],
          ["height", vb[3]],
        ] as const) {
          const external = old.getAttribute(attr);
          if (
            external !== null &&
            (!/^\d+(?:\.\d+)?$/.test(external) ||
              Number(external) !== dimension)
          )
            next.setAttribute(attr, external);
        }
      }
      patch({
        source: replaceSvgSpan(
          session.source,
          rebaseSvgSpan(session.source, link.span),
          new XMLSerializer().serializeToString(next),
        ),
        editing: undefined,
      });
      setStatus(
        "Edited SVG replaced in its original source range. Review and save.",
      );
    } catch (e) {
      setStatus(String(e));
    }
  }
  function outputSource() {
    // Styles/scripts are separate buffers. Only explicitly HTML documents may combine them.
    if (tab === "css") return { content: session.css, name: "style.css" };
    if (tab === "js") return { content: session.js, name: "script.js" };
    return {
      content: session.source,
      name: session.name.split("/").pop() || "index.html",
    };
  }
  function applyLayout() {
    if (!selected || link) return;
    try {
      const xml = new DOMParser().parseFromString(
          selected.markup,
          "image/svg+xml",
        ),
        root = xml.documentElement;
      if (xml.querySelector("parsererror") || root.localName !== "svg")
        throw Error("Invalid inline SVG");
      const dimension = /^(?:\d+(?:\.\d+)?)(?:px|%|em|rem|vw|vh)?$/;
      if (
        (layout.width && !dimension.test(layout.width)) ||
        (layout.height && !dimension.test(layout.height))
      )
        throw Error("Use numeric SVG dimensions with optional CSS units");
      if (layout.width) root.setAttribute("width", layout.width);
      if (layout.height) root.setAttribute("height", layout.height);
      const style = document.createElement("div").style;
      style.cssText = root.getAttribute("style") ?? "";
      const clamp = (n: number, min: number, max: number) =>
        Math.max(min, Math.min(max, Number.isFinite(n) ? n : 0));
      style.transform = `translate(${clamp(layout.x, -10000, 10000)}px, ${clamp(layout.y, -10000, 10000)}px) rotate(${clamp(layout.rotation, -3600, 3600)}deg) scale(${clamp(layout.scale, 0.05, 20)})`;
      root.setAttribute("style", style.cssText);
      patch({
        source: replaceSvgSpan(
          session.source,
          selected,
          new XMLSerializer().serializeToString(root),
        ),
      });
      setStatus("SVG page position and dimensions updated.");
    } catch (e) {
      setStatus(String(e));
    }
  }
  async function copyCombined() {
    try {
      if (
        session.js.trim() &&
        !(await studioConfirm(
          "Combine JavaScript with HTML source? The copied HTML can execute this code in a browser. SVG Studio will not execute it.",
        ))
      )
        return;
      const styles =
        "<style>" + session.css.replace(/<\/style/gi, "<\\/style") + "</style>";
      const scripts = session.js.trim()
        ? "<script>" +
          session.js.replace(/<\/script/gi, "<\\/script") +
          "</script>"
        : "";
      let html = session.source;
      if (/<\/head>/i.test(html))
        html = html.replace(/<\/head>/i, () => styles + "</head>");
      else html = styles + html;
      if (/<\/body>/i.test(html))
        html = html.replace(/<\/body>/i, () => scripts + "</body>");
      else html += scripts;
      await copySource(html);
      setStatus("Combined HTML, CSS and JavaScript copied");
    } catch (e) {
      setStatus(String(e));
    }
  }
  async function saveFile() {
    if (busyRef.current) return;
    if (!session.file) {
      setStatus("No writable file handle. Use Download source or Copy code.");
      return;
    }
    if (tab !== "source") {
      setStatus(
        "Open the target CSS/JS file in the Source tab to save it in place.",
      );
      return;
    }
    busyRef.current = true;
    setBusy(true);
    try {
      const original = await (await session.file.getFile()).text();
      if (original !== session.original)
        throw Error("File changed outside Studio. Reopen it before saving.");
      if (
        !(await studioConfirm(
          "Save changes to the selected file " + session.name + "?",
        ))
      )
        return;
      if ((await (await session.file.getFile()).text()) !== original)
        throw Error("File changed during confirmation; reopen it.");
      const writer = await session.file.createWritable();
      try {
        await writer.write(session.source);
        await writer.close();
      } catch (e) {
        await writer.abort().catch(() => {});
        throw e;
      }
      patch({
        original: session.source,
        drafts: session.drafts.filter((d) => d.key !== session.activeKey),
        draftFiles: session.draftFiles.filter(
          (f) => f.key !== session.activeKey,
        ),
      });
      setStatus("Saved changes to " + session.name);
    } catch (e) {
      setStatus(String(e));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  return (
    <DialogShell
      title="SVG Paste · Web Source Studio"
      icon={<Code2 size={20} />}
      close={close}
      wide
    >
      <div className="advanced-toolbar source-toolbar">
        <button
          className="sub-button"
          disabled={busy}
          onClick={() => void chooseFile()}
        >
          <Upload size={14} /> Open source
        </button>
        <button
          className="sub-button"
          disabled={busy}
          onClick={() => void chooseFolder()}
        >
          <FolderOpen size={14} /> Open folder
        </button>
        <input
          ref={input}
          type="file"
          hidden
          accept=".svg,.html,.htm,.css,.js,.ts,.jsx,.tsx,.php,.vue,.svelte,.xml,.py,.rs,.txt"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void load({ key: uid(), name: f.name, file: f });
            e.target.value = "";
          }}
        />
        <input
          ref={folder}
          type="file"
          hidden
          multiple
          {...({ webkitdirectory: "" } as object)}
          onChange={(e) => {
            const files = Array.from(e.target.files ?? [])
              .filter((f) =>
                /\.(html?|svg|css|js|tsx?|jsx|php|vue|svelte|xml|py|rs|txt)$/i.test(
                  f.name,
                ),
              )
              .slice(0, 200)
              .map((file) => ({
                key: uid(),
                name: file.webkitRelativePath || file.name,
                file,
              }));
            patch({ files });
            setStatus("Read-only folder opened; save via Download.");
            e.target.value = "";
          }}
        />
        <button
          className="sub-button"
          onClick={() => setPreview(!preview)}
          aria-pressed={preview}
        >
          <PanelTop size={14} /> Preview
        </button>
        <button
          className="sub-button"
          disabled={busy || !session.files.length}
          onClick={() => void loadLinkedCss()}
        >
          Load linked CSS
        </button>
        <button
          className="sub-button"
          disabled={busy}
          onClick={() => void load({ key: uid(), name: "untitled.html" })}
        >
          New scratch
        </button>
        <span>
          {session.name} {dirty ? " · Unsaved" : ""}
        </span>
        <button
          className="sub-button"
          disabled={busy || (!dirty && !session.file)}
          onClick={() => void discardCurrent()}
        >
          Reload original
        </button>
        <button
          className="sub-button"
          disabled={busy}
          onClick={() => void checkpoint("save")}
        >
          Save recovery
        </button>
        <button
          className="sub-button"
          disabled={busy}
          onClick={() => void checkpoint("restore")}
        >
          Restore recovery
        </button>
        <button
          className="sub-button"
          disabled={busy}
          onClick={() => void checkpoint("delete")}
        >
          Delete recovery
        </button>
        {!session.file &&
          session.activeKey !== "scratch" &&
          !!(window as PickerWindow).showOpenFilePicker && (
            <button
              className="sub-button"
              disabled={busy}
              onClick={() => void reconnectFile()}
            >
              Reconnect original file
            </button>
          )}
        <small>
          {session.drafts.filter((d) => d.key !== session.activeKey).length}{" "}
          retained drafts
        </small>
      </div>
      {selectable.length > 0 && (
        <StudioSelect
          aria-label="Folder source files"
          disabled={busy}
          value={session.activeKey}
          onChange={(e) => {
            const f = selectable.find((f) => f.key === e.target.value);
            if (f) void load(f);
          }}
        >
          <option value={session.activeKey}>
            {session.name}
            {dirty ? " · unsaved" : ""}
          </option>
          {selectable
            .filter((f) => f.key !== session.activeKey)
            .map((f) => (
              <option key={f.key} value={f.key}>
                {f.name}
                {session.drafts.some((d) => d.key === f.key)
                  ? " · unsaved draft"
                  : ""}
              </option>
            ))}
        </StudioSelect>
      )}
      <div className={"paste-workspace " + (!preview ? "source-only" : "")}>
        <div className="paste-editor">
          <div className="advanced-toolbar">
            {(["source", "css", "js"] as const).map((k) => (
              <button
                key={k}
                className={"sub-button " + (tab === k ? "active" : "")}
                aria-pressed={tab === k}
                disabled={busy}
                onClick={() => setTab(k)}
              >
                {k === "source" ? "HTML / source" : k.toUpperCase()}
              </button>
            ))}
          </div>
          <CodeEditor
            label={
              tab === "source" ? "Web source code" : tab.toUpperCase() + " code"
            }
            value={session[tab]}
            change={busy ? undefined : (value) => patch({ [tab]: value })}
            maxLength={MAX_SOURCE}
            onSave={() => void saveFile()}
          />
        </div>
        {preview && (
          <div className="paste-preview">
            <iframe
              title="Isolated static web preview"
              sandbox=""
              srcDoc={previewText}
            />
            <small>
              Static preview: no JavaScript execution, remote imports or server
              code.
            </small>
          </div>
        )}
      </div>
      <div className="advanced-toolbar source-toolbar">
        <b>
          {spans.length} inline SVG{spans.length !== 1 ? "s" : ""}
        </b>
        <StudioSelect
          aria-label="Inline SVG to edit"
          value={index}
          onChange={(e) => setIndex(+e.target.value)}
        >
          {spans.map((s, i) => (
            <option key={s.start} value={i}>
              SVG {i + 1} · {s.markup.length} chars
            </option>
          ))}
        </StudioSelect>
        <button
          className="sub-button"
          disabled={busy || !selected || !!link}
          onClick={() => void visualEdit()}
        >
          <Pencil size={15} /> Edit in Studio
        </button>
        {link && (
          <>
            <button
              className="primary-button"
              disabled={busy || !canApply}
              onClick={applySvg}
            >
              Apply Studio SVG to code
            </button>
            <button
              className="sub-button"
              onClick={() => patch({ editing: undefined })}
            >
              Unlink
            </button>
          </>
        )}
      </div>
      <div className="paste-layout advanced-toolbar source-toolbar">
        <b>SVG page layout</b>
        <label>
          Width{" "}
          <input
            aria-label="SVG page width"
            value={layout.width}
            placeholder="auto"
            onChange={(e) => setLayout({ ...layout, width: e.target.value })}
          />
        </label>
        <label>
          Height{" "}
          <input
            aria-label="SVG page height"
            value={layout.height}
            placeholder="auto"
            onChange={(e) => setLayout({ ...layout, height: e.target.value })}
          />
        </label>
        {(["x", "y", "rotation", "scale"] as const).map((k) => (
          <label key={k}>
            {k}
            <input
              aria-label={"SVG page " + k}
              type="number"
              step={k === "scale" ? 0.1 : 1}
              value={layout[k]}
              onChange={(e) =>
                setLayout({ ...layout, [k]: e.target.valueAsNumber || 0 })
              }
            />
          </label>
        ))}
        <button
          className="sub-button"
          disabled={!selected || !!link || busy}
          onClick={applyLayout}
        >
          Apply page layout
        </button>
      </div>
      <footer className="advanced-toolbar advanced-footer">
        <button
          className="primary-button"
          disabled={!session.file || busy || tab !== "source"}
          onClick={() => void saveFile()}
        >
          <Save size={14} /> Save selected file
        </button>
        <button
          className="sub-button"
          onClick={() => {
            const o = outputSource();
            download(o.name, new Blob([o.content], { type: "text/plain" }));
          }}
        >
          Download source
        </button>
        <button
          className="sub-button"
          onClick={() =>
            void copySource(outputSource().content)
              .then(() => setStatus("Code copied"))
              .catch((e) => setStatus(String(e)))
          }
        >
          <Copy size={14} /> Copy code
        </button>
        <button className="sub-button" onClick={() => void copyCombined()}>
          Copy combined HTML
        </button>
        <span role="status">{status}</span>
      </footer>
    </DialogShell>
  );
}
