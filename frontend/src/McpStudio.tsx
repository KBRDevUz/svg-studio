import { studioConfirm } from "./studioDialogs";
import { StudioSelect } from "./StudioControls";
import { useState, useRef, useEffect } from "react";
import { Cable, X, RefreshCw, Play, Download } from "lucide-react";
import { McpClient, McpTool, McpAudit } from "./mcp";
import { safeEndpoint } from "./network";
import { download } from "./format";
export function McpStudio({ close }: { close: () => void }) {
  const [address, setAddress] = useState("http://127.0.0.1:3000/mcp"),
    [token, setToken] = useState(""),
    [connected, setConnected] = useState(false),
    [busy, setBusy] = useState(false),
    [status, setStatus] = useState(""),
    [tools, setTools] = useState<McpTool[]>([]),
    [resources, setResources] = useState<any[]>([]),
    [prompts, setPrompts] = useState<any[]>([]),
    [selected, setSelected] = useState(""),
    [args, setArgs] = useState("{}"),
    [result, setResult] = useState(""),
    [audit, setAudit] = useState<McpAudit[]>([]),
    [kind, setKind] = useState<"tools" | "resources" | "prompts">("tools");
  const client = useRef<McpClient | null>(null);
  useEffect(
    () => () => {
      void client.current?.disconnect().catch(() => {});
    },
    [],
  );
  async function refresh(c: McpClient) {
    const cap = c.capabilities;
    const [t, r, p] = await Promise.all([
      cap.tools ? c.discovery("tools/list") : [],
      cap.resources ? c.discovery("resources/list") : [],
      cap.prompts ? c.discovery("prompts/list") : [],
    ]);
    setTools(t.filter((v: any) => typeof v?.name === "string") as McpTool[]);
    setResources(r.filter((v: any) => typeof v?.uri === "string"));
    setPrompts(p.filter((v: any) => typeof v?.name === "string"));
  }
  async function connect() {
    try {
      const url = safeEndpoint(address);
      if (
        !(await studioConfirm(
          "Connect to " +
            url.origin +
            url.pathname +
            "? The server receives your token if supplied. No document content is transmitted.",
        ))
      )
        return;
      setBusy(true);
      const c = new McpClient(address, token);
      client.current = c;
      await c.initialize();
      setConnected(true);
      await refresh(c);
      setStatus("Connected; capabilities negotiated.");
    } catch (e) {
      setStatus(String(e));
      setConnected(false);
      await client.current?.disconnect().catch(() => {});
      client.current = null;
    } finally {
      setBusy(false);
      setAudit(client.current?.logs ?? []);
    }
  }
  async function invoke() {
    const c = client.current;
    if (!c || !selected) return;
    try {
      const v = JSON.parse(args);
      if (
        !v ||
        typeof v !== "object" ||
        Array.isArray(v) ||
        JSON.stringify(v).length > 100000
      )
        throw Error("Arguments must be a JSON object under 100 KB");
      if (
        !(await studioConfirm(
          "Send explicitly entered " +
            kind +
            " request to " +
            safeEndpoint(address).origin +
            "? Remote operations may have side effects. No project data is attached automatically.",
        ))
      )
        return;
      setBusy(true);
      const out =
        kind === "tools"
          ? await c.call(selected, v)
          : kind === "resources"
            ? await c.read(selected)
            : await c.prompt(selected, v);
      setResult(JSON.stringify(out, null, 2));
      setStatus("Response received");
    } catch (e) {
      setStatus(String(e));
    } finally {
      setBusy(false);
      setAudit([...c.logs]);
    }
  }
  async function disconnect() {
    setBusy(true);
    try {
      await client.current?.disconnect();
    } catch (e) {
      setStatus(String(e));
    } finally {
      setAudit(client.current?.logs ?? []);
      client.current = null;
      setConnected(false);
      setToken("");
      setTools([]);
      setPrompts([]);
      setResources([]);
      setSelected("");
      setBusy(false);
    }
  }
  const options =
    kind === "tools"
      ? tools.map((t) => ({ id: t.name, label: t.name }))
      : kind === "resources"
        ? resources.map((t) => ({ id: t.uri, label: t.name ?? t.uri }))
        : prompts.map((t) => ({ id: t.name, label: t.name }));
  const tool = tools.find((t) => t.name === selected);
  return (
    <div className="modal-backdrop">
      <section
        className="studio-modal ai-modal"
        role="dialog"
        aria-label="MCP Studio"
      >
        <header>
          <div>
            <Cable size={20} /> MCP connections
          </div>
          <button title="Close MCP Studio" onClick={close}>
            <X size={18} />
          </button>
        </header>
        <div className="ai-grid">
          <aside className="ai-settings">
            <h4>Streamable HTTP · 2025-06-18</h4>
            <label>
              Server endpoint
              <input
                value={address}
                disabled={connected || busy}
                onChange={(e) => {
                  setAddress(e.target.value);
                  setToken("");
                }}
              />
            </label>
            <label>
              Optional bearer token
              <input
                type="password"
                autoComplete="off"
                value={token}
                disabled={connected || busy}
                onChange={(e) => setToken(e.target.value)}
              />
            </label>
            <button
              className="primary-button"
              disabled={busy}
              onClick={() => void (connected ? disconnect() : connect())}
            >
              {connected ? "Disconnect" : "Connect"}
            </button>
            <button
              className="sub-button"
              disabled={!connected || busy}
              onClick={async () => {
                try {
                  setBusy(true);
                  await refresh(client.current!);
                  setAudit([...client.current!.logs]);
                } catch (e) {
                  setStatus(String(e));
                } finally {
                  setBusy(false);
                }
              }}
            >
              <RefreshCw size={14} /> Discover capabilities
            </button>
            <small>
              Only HTTP transport; no subprocess launch, filesystem, project or
              automatic outbound tool access. Every remote invocation needs
              confirmation. OAuth and server-pushed requests are not
              implemented.
            </small>
            <h4>Audit log</h4>
            {audit.map((a, i) => (
              <small key={i}>
                {a.time.slice(11, 19)} · {a.action} · {a.status}
              </small>
            ))}
            <button
              className="sub-button"
              onClick={() =>
                download(
                  "mcp-audit.json",
                  new Blob([JSON.stringify(audit, null, 2)], {
                    type: "application/json",
                  }),
                )
              }
            >
              <Download size={14} /> Export audit
            </button>
          </aside>
          <div className="ai-main">
            <div className="studio-buttons">
              {(["tools", "resources", "prompts"] as const).map((k) => (
                <button
                  key={k}
                  className={kind === k ? "active" : ""}
                  onClick={() => {
                    setKind(k);
                    setSelected("");
                    setResult("");
                  }}
                >
                  {k}
                </button>
              ))}
            </div>
            <StudioSelect
              aria-label="MCP capability"
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
            >
              <option value="">Choose {kind}</option>
              {options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </StudioSelect>
            {tool && kind === "tools" && (
              <>
                <p>{tool.description}</p>
                <details>
                  <summary>Input schema</summary>
                  <pre className="json-preview">
                    {JSON.stringify(tool.inputSchema, null, 2)}
                  </pre>
                </details>
              </>
            )}
            {kind !== "resources" && (
              <label>
                Explicit arguments JSON
                <textarea
                  rows={6}
                  value={args}
                  onChange={(e) => setArgs(e.target.value)}
                />
              </label>
            )}
            <button
              className="primary-button"
              disabled={!connected || !selected || busy}
              onClick={() => void invoke()}
            >
              <Play size={14} /> Request with approval
            </button>
            <pre className="json-preview mcp-result">
              {result || "Remote results appear here as untrusted text."}
            </pre>
            <small role="status">{status}</small>
          </div>
        </div>
      </section>
    </div>
  );
}
