import { studioConfirm } from "./studioDialogs";
import { useEffect, useRef, useState } from "react";
import { Puzzle, X, Upload, Trash2, Play, Check } from "lucide-react";
import { loadPlugin, PluginPackage } from "./pluginFormat";
import {
  executePlugin,
  storedPlugins,
  savePlugin,
  removePlugin,
} from "./plugins";
import { Operation, parseOperations, applyOperations } from "./operations";
import { Document, activeBoard } from "./model";
export function PluginStudio({
  doc,
  selected,
  apply,
  close,
  openSvgPaste,
}: {
  doc: Document;
  selected: string[];
  apply: (d: Document) => void;
  close: () => void;
  openSvgPaste?: () => void;
}) {
  const [plugins, setPlugins] = useState<PluginPackage[]>([]),
    [current, setCurrent] = useState(""),
    [enabled, setEnabled] = useState<string[]>([]),
    [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false),
    [result, setResult] = useState(""),
    [ops, setOps] = useState<Operation[]>([]),
    [checked, setChecked] = useState<number[]>([]);
  const base = useRef<Document | null>(null);
  const latest = useRef(doc);
  latest.current = doc;
  const [search, setSearch] = useState("");
  const pkg = plugins.find((p) => p.manifest.id === current);
  useEffect(() => {
    storedPlugins()
      .then(setPlugins)
      .catch(() =>
        setStatus(
          "Plugin storage unavailable; installation can remain session-only.",
        ),
      );
  }, []);
  async function install(file: File) {
    if (busy) return;
    try {
      if (file.size > 2_200_000)
        throw Error("Plugin exceeds package size limit");
      const p = loadPlugin(new Uint8Array(await file.arrayBuffer()));
      if (
        plugins.length >= 20 &&
        !plugins.some((v) => v.manifest.id === p.manifest.id)
      )
        throw Error("Plugin count limit reached");
      if (
        !(await studioConfirm(
          "Install or replace " +
            p.manifest.name +
            " " +
            p.manifest.version +
            "? Author: " +
            p.manifest.author +
            ". It remains disabled until you explicitly enable it.",
        ))
      )
        return;
      setPlugins((old) => [
        ...old.filter((v) => v.manifest.id !== p.manifest.id),
        p,
      ]);
      setCurrent(p.manifest.id);
      setEnabled((old) => old.filter((id) => id !== p.manifest.id));
      try {
        await savePlugin(p);
        setStatus("Plugin installed; disabled");
      } catch {
        setStatus("Installed for this session only");
      }
    } catch (e) {
      setStatus(String(e));
    }
  }
  async function run() {
    if (!pkg || busy || !enabled.includes(pkg.manifest.id)) return;
    try {
      if (
        !(await studioConfirm(
          "Run " +
            pkg.manifest.name +
            " with capabilities: " +
            (pkg.manifest.permissions.join(", ") || "none") +
            "? No host imports, network, filesystem or tokens are available.",
        ))
      )
        return;
      setBusy(true);
      setOps([]);
      setChecked([]);
      base.current = doc;
      const b = activeBoard(doc);
      const input = {
        version: 1,
        board: { width: b.width, height: b.height },
        selection: b.objects
          .filter((s) => selected.includes(s.id))
          .slice(0, 50)
          .map((s) => ({
            id: s.id,
            name: s.name,
            kind: s.kind,
            x: s.x,
            y: s.y,
            w: s.w,
            h: s.h,
            fill: s.fill,
          })),
      };
      const output = await executePlugin(pkg, input, pkg.manifest.permissions);
      if (latest.current !== doc)
        throw Error("Document changed while plugin was running; run again");
      setResult(output);
      if (pkg.manifest.permissions.includes("document.propose")) {
        const parsed = parseOperations(output);
        applyOperations(doc, parsed);
        setOps(parsed);
        setChecked(parsed.map((_, i) => i));
        setStatus("Validated proposal. Review before applying.");
      } else
        setStatus("Plugin completed. No document-write capability granted.");
    } catch (e) {
      setStatus(String(e));
    } finally {
      setBusy(false);
    }
  }
  async function commit() {
    try {
      if (base.current !== doc)
        throw Error("Document changed; run plugin again");
      const chosen = ops.filter((_, i) => checked.includes(i));
      if (
        chosen.some((o) => o.type === "delete") &&
        !(await studioConfirm("Delete the explicitly selected layers?"))
      )
        return;
      if (base.current !== latest.current)
        throw Error("Document changed during approval; run plugin again");
      apply(applyOperations(doc, chosen));
      setOps([]);
      setChecked([]);
      setStatus("Plugin changes applied as one undoable edit.");
    } catch (e) {
      setStatus(String(e));
    }
  }
  return (
    <div className="modal-backdrop">
      <section
        className="studio-modal ai-modal"
        role="dialog"
        aria-label="Plugin Studio"
      >
        <header>
          <div>
            <Puzzle size={20} /> Plugin Studio
          </div>
          <button title="Close Plugin Studio" onClick={close}>
            <X size={18} />
          </button>
        </header>
        <div className="ai-grid">
          <aside
            className="ai-settings"
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes("Files")) e.preventDefault();
            }}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              const file = e.dataTransfer.files[0];
              if (file && file.name.endsWith(".svgplugin")) void install(file);
              else setStatus("Drop a .svgplugin package");
            }}
          >
            <h4>Built-in plugins</h4>
            {openSvgPaste && (
              <button
                disabled={busy}
                className="plugin-row"
                onClick={openSvgPaste}
              >
                <Puzzle size={16} />
                <span>
                  SVG Paste <small>Web source editor · built-in</small>
                </span>
              </button>
            )}
            <h4>Installed plugins ({plugins.length})</h4>
            <input
              aria-label="Search installed plugins"
              placeholder="Search plugins"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <label className="sub-button import-label">
              <Upload size={14} /> Install local .svgplugin
              <input
                type="file"
                accept=".svgplugin"
                onChange={(e) => {
                  if (e.target.files?.[0]) void install(e.target.files[0]);
                  e.target.value = "";
                }}
              />
            </label>
            {plugins
              .filter((p) =>
                (
                  p.manifest.name +
                  " " +
                  p.manifest.id +
                  " " +
                  p.manifest.description
                )
                  .toLowerCase()
                  .includes(search.toLowerCase()),
              )
              .map((p) => (
                <button
                  key={p.manifest.id}
                  disabled={busy}
                  className={
                    "plugin-row " + (p.manifest.id === current ? "active" : "")
                  }
                  onClick={() => {
                    setCurrent(p.manifest.id);
                    setOps([]);
                    setResult("");
                  }}
                >
                  <Puzzle size={15} />
                  <span>
                    {p.manifest.name}
                    <small>
                      {p.manifest.version} ·{" "}
                      {enabled.includes(p.manifest.id) ? "Enabled" : "Disabled"}
                    </small>
                  </span>
                </button>
              ))}
            <small>
              Packages restore disabled. Execution must be approved. WASM has a
              16 MB linear memory limit, no imports and a two-second worker
              timeout.
            </small>
          </aside>
          <div className="ai-main">
            {pkg ? (
              <>
                <h3>{pkg.manifest.name}</h3>
                <p>{pkg.manifest.description}</p>
                <p>
                  By {pkg.manifest.author} · API {pkg.manifest.apiVersion} ·{" "}
                  {pkg.manifest.id}
                </p>
                <div className="operation-review">
                  <b>Requested capabilities</b>
                  {pkg.manifest.permissions.length ? (
                    pkg.manifest.permissions.map((p) => (
                      <code key={p}>{p}</code>
                    ))
                  ) : (
                    <small>None</small>
                  )}
                </div>
                <div className="studio-buttons">
                  <button
                    className="sub-button"
                    disabled={busy}
                    onClick={() =>
                      setEnabled((old) =>
                        old.includes(pkg.manifest.id)
                          ? old.filter((id) => id !== pkg.manifest.id)
                          : [...old, pkg.manifest.id],
                      )
                    }
                  >
                    {enabled.includes(pkg.manifest.id)
                      ? "Disable"
                      : "Enable for session"}
                  </button>
                  <button
                    className="primary-button"
                    disabled={busy || !enabled.includes(pkg.manifest.id)}
                    onClick={() => void run()}
                  >
                    <Play size={14} /> Run with approval
                  </button>
                </div>
                <button
                  className="sub-button"
                  disabled={busy}
                  onClick={async () => {
                    if (
                      await studioConfirm(
                        "Uninstall " + pkg.manifest.name + "?",
                      )
                    ) {
                      try {
                        await removePlugin(pkg.manifest.id);
                      } catch {}
                      setPlugins((old) =>
                        old.filter((v) => v.manifest.id !== pkg.manifest.id),
                      );
                      setCurrent("");
                      setOps([]);
                      setStatus("Plugin uninstalled");
                    }
                  }}
                >
                  <Trash2 size={14} /> Uninstall
                </button>
                <pre className="json-preview">
                  {result ||
                    "Plugin output will be displayed here as untrusted JSON."}
                </pre>
                {ops.length > 0 && (
                  <div className="operation-review">
                    <b>Proposal review</b>
                    {ops.map((o, i) => (
                      <label className="check-row" key={i}>
                        <input
                          type="checkbox"
                          checked={checked.includes(i)}
                          onChange={(e) =>
                            setChecked(
                              e.target.checked
                                ? [...checked, i]
                                : checked.filter((n) => n !== i),
                            )
                          }
                        />
                        <code>{JSON.stringify(o)}</code>
                      </label>
                    ))}
                    <button
                      className="primary-button"
                      disabled={!checked.length}
                      onClick={commit}
                    >
                      <Check size={14} /> Apply checked
                    </button>
                    <button className="sub-button" onClick={() => setOps([])}>
                      Reject all
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div className="empty-info">
                Install a compatible plugin to review its manifest and
                capabilities.
              </div>
            )}
            <small role="status">{status}</small>
          </div>
        </div>
      </section>
    </div>
  );
}
