import { studioConfirm, studioPrompt } from "./studioDialogs";
import { StudioSelect } from "./StudioControls";
import { useState, useRef, useEffect } from "react";
import {
  Sparkles,
  Settings2,
  MessageSquare,
  BookOpen,
  Plus,
  Trash2,
  Search,
  Send,
  Square,
  Check,
  Download,
} from "lucide-react";
import {
  Provider,
  providerCatalog,
  newProvider,
  listModels,
  generate,
  Message,
  Protocol,
} from "./aiProviders";
import { prompts, Prompt } from "./promptLibrary";
import {
  operationInstructions,
  parseOperations,
  applyOperations,
  Operation,
} from "./operations";
import { activeBoard, Document } from "./model";
import { safeEndpoint } from "./network";
import { download } from "./format";
export type AISession = {
  providers: Provider[];
  current: string;
  messages: Message[];
};
export function AIStudio({
  doc,
  selected,
  apply,
  session,
  setSession,
}: {
  doc: Document;
  selected: string[];
  apply: (d: Document) => void;
  session: AISession;
  setSession: (v: AISession) => void;
}) {
  const [template, setTemplate] = useState(0),
    [models, setModels] = useState<string[]>([]),
    [message, setMessage] = useState(""),
    [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false),
    [include, setInclude] = useState(false),
    [response, setResponse] = useState(""),
    [operations, setOperations] = useState<Operation[]>([]),
    [checked, setChecked] = useState<number[]>([]),
    [promptId, setPromptId] = useState(prompts[0].id),
    [library, setLibrary] = useState(prompts),
    [tab, setTab] = useState<"chat" | "prompts" | "providers">(
      session.providers.length ? "chat" : "providers",
    );
  const controller = useRef<AbortController | null>(null),
    baseDoc = useRef<Document | null>(null);
  const liveDoc = useRef(doc),
    pending = useRef(false),
    chatEnd = useRef<HTMLDivElement>(null);
  liveDoc.current = doc;
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    const box = chatEnd.current?.parentElement;
    if (box && box.scrollHeight - box.scrollTop - box.clientHeight < 180)
      box.scrollTop = box.scrollHeight;
  }, [session.messages, response]);
  const provider = session.providers.find((p) => p.id === session.current),
    prompt = library.find((p) => p.id === promptId) ?? library[0];
  const update = (patch: Partial<Provider>) => {
    if (!provider) return;
    setSession({
      ...session,
      providers: session.providers.map((p) =>
        p.id === provider.id ? { ...p, ...patch } : p,
      ),
    });
  };
  const consent = async (purpose: string) => {
    if (!provider) return false;
    const u = safeEndpoint(provider.baseUrl);
    return await studioConfirm(
      purpose +
        " to " +
        u.origin +
        u.pathname +
        "? Credentials are sent only to this configured endpoint. " +
        (include
          ? "The active selection metadata is included."
          : "No project context is included.") +
        " Your current conversation history is sent with chat requests. Your provider may charge for usage.",
    );
  };
  async function discover() {
    if (!provider || pending.current || !provider.enabled) return;
    pending.current = true;
    setBusy(true);
    const c = new AbortController();
    controller.current = c;
    try {
      if (!(await consent("Fetch models"))) return;
      setStatus("Fetching model list…");
      const list = await listModels(provider, c.signal);
      setModels(list);
      setStatus(list.length + " models returned");
      if (!provider.model && list.length) update({ model: list[0] });
    } catch (e) {
      setStatus(
        "Connection failed: " +
          String(e) +
          " (browser CORS or provider auth may require a local server configuration).",
      );
    } finally {
      setBusy(false);
      pending.current = false;
      controller.current = null;
    }
  }
  async function send() {
    if (!provider || !provider.enabled || !message.trim() || pending.current)
      return;
    pending.current = true;
    setBusy(true);
    let c: AbortController | null = null;
    try {
      if (!(await consent("Send request"))) return;
      if (liveDoc.current !== doc)
        throw Error(
          "Document changed before the request. Review the selection and try again.",
        );
      c = new AbortController();
      controller.current = c;
      setBusy(true);
      setStatus("Sending…");
      setResponse("");
      setOperations([]);
      setChecked([]);
      const board = activeBoard(doc),
        selection = board.objects.filter((s) => selected.includes(s.id));
      baseDoc.current = doc;
      const context = include
        ? JSON.stringify({
            document: doc.name,
            artboard: { width: board.width, height: board.height },
            duration: doc.duration,
            selected: selection.slice(0, 60).map((s) => ({
              id: s.id,
              name: s.name,
              kind: s.kind,
              x: s.x,
              y: s.y,
              w: s.w,
              h: s.h,
              rotation: s.rotation,
              fill: s.fill,
              stroke: s.stroke,
              text: s.kind === "text" ? s.text.slice(0, 300) : undefined,
            })),
          })
        : "No document context authorized.";
      const messages = [
        ...session.messages.slice(-12),
        { role: "user" as const, content: message.trim() },
      ];
      setMessage("");
      setSession({ ...session, messages });
      const result = await generate(
        provider,
        "You are SVG Studio's design assistant. " +
          prompt.instruction +
          "\n" +
          operationInstructions +
          "\nContext: " +
          context,
        messages,
        setResponse,
        c.signal,
      );
      setSession({
        ...session,
        messages: [...messages, { role: "assistant", content: result.text }],
      });
      setStatus(
        "Response received" +
          (result.usage ? " · provider reported usage" : ""),
      );
      try {
        const proposed = parseOperations(result.text);
        applyOperations(doc, proposed);
        setOperations(proposed);
        setChecked(proposed.map((_, i) => i));
        setStatus("Changes validated; review before applying.");
      } catch {
        setStatus(
          "Response received. No valid applicable operation batch was produced.",
        );
      }
    } catch (e) {
      setStatus(
        c?.signal.aborted
          ? "Request stopped or timed out"
          : "Request failed: " + String(e),
      );
    } finally {
      setBusy(false);
      controller.current = null;
      pending.current = false;
    }
  }
  async function accept() {
    try {
      if (baseDoc.current !== doc)
        throw Error(
          "Document changed since the proposal. Request a fresh plan.",
        );
      const chosen = operations.filter((_, i) => checked.includes(i));
      if (
        chosen.some((o) => o.type === "delete") &&
        !(await studioConfirm("Delete the explicitly selected objects?"))
      )
        return;
      if (baseDoc.current !== liveDoc.current)
        throw Error("Document changed during review. Request a fresh plan.");
      if (!chosen.length) return;
      apply(applyOperations(liveDoc.current, chosen));
      setOperations([]);
      setChecked([]);
      setStatus("Selected changes applied as one undoable edit.");
    } catch (e) {
      setStatus(String(e));
    }
  }
  return (
    <section className="ai-studio-dock" role="region" aria-label="AI Studio">
      <div className="ai-dock-summary">
        <span>
          <Sparkles size={16} /> {provider?.name || "No provider connected"}
        </span>
        <small>{provider?.model || "Session only"}</small>
      </div>
      <div
        className="ai-dock-tabs"
        role="group"
        aria-label="AI Studio sections"
      >
        <button aria-pressed={tab === "chat"} onClick={() => setTab("chat")}>
          <MessageSquare size={14} /> Chat
        </button>
        <button
          aria-pressed={tab === "prompts"}
          onClick={() => setTab("prompts")}
        >
          <BookOpen size={14} /> Prompts
        </button>
        <button
          aria-pressed={tab === "providers"}
          onClick={() => setTab("providers")}
        >
          <Settings2 size={14} /> Providers
        </button>
      </div>
      <div className="ai-dock-body">
        <aside className="ai-settings" hidden={tab !== "providers"}>
          <h4>Providers · session only</h4>
          <StudioSelect
            value={template}
            onChange={(e) => setTemplate(Number(e.target.value))}
            aria-label="New provider"
          >
            <>
              {providerCatalog.map((p, i) => (
                <option key={p.name} value={i}>
                  {p.name}
                </option>
              ))}
            </>
          </StudioSelect>
          <button
            className="sub-button"
            disabled={busy}
            onClick={() => {
              const p = newProvider(providerCatalog[template]);
              setSession({
                ...session,
                providers: [...session.providers, p],
                current: p.id,
                messages: [],
              });
              setModels([]);
              setOperations([]);
            }}
          >
            <Plus size={14} /> Add provider
          </button>
          <StudioSelect
            aria-label="Active AI provider"
            value={session.current}
            onChange={(e) => {
              setSession({
                ...session,
                current: e.target.value,
                messages: [],
              });
              setModels([]);
              setOperations([]);
            }}
            disabled={busy}
          >
            <option value="">Select provider</option>
            {session.providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </StudioSelect>
          {provider && (
            <>
              <label>
                Name
                <input
                  value={provider.name}
                  disabled={busy}
                  onChange={(e) => update({ name: e.target.value })}
                />
              </label>
              <label>
                Protocol
                <StudioSelect
                  value={provider.protocol}
                  disabled={busy}
                  onChange={(e) =>
                    update({ protocol: e.target.value as Protocol, key: "" })
                  }
                >
                  {["openai", "anthropic", "gemini", "cohere", "ollama"].map(
                    (p) => (
                      <option key={p}>{p}</option>
                    ),
                  )}
                </StudioSelect>
              </label>
              <label>
                Endpoint
                <input
                  value={provider.baseUrl}
                  disabled={busy}
                  onChange={(e) => {
                    setSession({
                      ...session,
                      providers: session.providers.map((p) =>
                        p.id === provider.id
                          ? { ...p, baseUrl: e.target.value, key: "" }
                          : p,
                      ),
                      messages: [],
                    });
                    setModels([]);
                    setOperations([]);
                  }}
                />
              </label>
              <label>
                API key
                <input
                  autoComplete="off"
                  type="password"
                  value={provider.key}
                  disabled={busy}
                  placeholder="Session memory only"
                  onChange={(e) => update({ key: e.target.value })}
                />
              </label>
              <label>
                Model
                <input
                  aria-label="AI model"
                  value={provider.model}
                  disabled={busy}
                  onChange={(e) => update({ model: e.target.value })}
                />
                {models.length > 0 && (
                  <StudioSelect
                    aria-label="Discovered models"
                    disabled={busy}
                    value={
                      models.includes(provider.model) ? provider.model : ""
                    }
                    onChange={(e) => update({ model: e.target.value })}
                  >
                    <option value="" disabled>
                      Choose discovered model
                    </option>
                    {models.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </StudioSelect>
                )}
              </label>
              <button
                className="sub-button"
                disabled={busy || !provider.enabled}
                onClick={() => void discover()}
              >
                <Search size={14} /> Fetch models / test
              </button>
              <label>
                Temperature
                <input
                  disabled={busy}
                  type="number"
                  min={0}
                  max={2}
                  step=".1"
                  value={provider.temperature}
                  onChange={(e) =>
                    update({
                      temperature: Math.max(
                        0,
                        Math.min(2, e.target.valueAsNumber || 0),
                      ),
                    })
                  }
                />
              </label>
              <label>
                Max output tokens
                <input
                  disabled={busy}
                  type="number"
                  min={1}
                  max={65536}
                  value={provider.maxTokens}
                  onChange={(e) =>
                    update({
                      maxTokens: Math.max(
                        1,
                        Math.min(65536, e.target.valueAsNumber || 1),
                      ),
                    })
                  }
                />
              </label>
              <label>
                Timeout (seconds)
                <input
                  disabled={busy}
                  type="number"
                  min={5}
                  max={180}
                  value={provider.timeout / 1000}
                  onChange={(e) =>
                    update({
                      timeout:
                        Math.max(
                          5,
                          Math.min(180, e.target.valueAsNumber || 60),
                        ) * 1000,
                    })
                  }
                />
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={provider.enabled}
                  onChange={(e) => update({ enabled: e.target.checked })}
                />{" "}
                Enabled
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={provider.stream}
                  onChange={(e) => update({ stream: e.target.checked })}
                />{" "}
                Streaming
              </label>
              <button
                className="sub-button"
                disabled={busy}
                onClick={() =>
                  setSession({
                    ...session,
                    providers: session.providers.filter(
                      (p) => p.id !== provider.id,
                    ),
                    current: "",
                  })
                }
              >
                <Trash2 size={14} /> Remove provider
              </button>
            </>
          )}
          <small>
            Keys exist only in this running app session, never in projects or
            persistent browser storage. Use a trusted local endpoint or private
            backend for secure production credentials. Browser CORS may prevent
            direct access.
          </small>
        </aside>
        <div className="ai-main" hidden={tab === "providers"}>
          <StudioSelect
            aria-label="Prompt template"
            disabled={busy}
            value={promptId}
            onChange={(e) => setPromptId(e.target.value)}
          >
            {Object.entries(
              library.reduce<Record<string, Prompt[]>>((all, p) => {
                (all[p.category] ??= []).push(p);
                return all;
              }, {}),
            ).map(([category, items]) => (
              <optgroup key={category} label={category}>
                {items?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </StudioSelect>
          {tab === "prompts" ? (
            <>
              <label>
                Prompt instruction
                <textarea
                  rows={7}
                  value={prompt.instruction}
                  onChange={(e) =>
                    setLibrary(
                      library.map((p) =>
                        p.id === prompt.id
                          ? { ...p, instruction: e.target.value }
                          : p,
                      ),
                    )
                  }
                />
              </label>
              <button
                className="sub-button"
                onClick={async () => {
                  const name = await studioPrompt(
                    "Prompt name",
                    prompt.name + " copy",
                  );
                  if (name) {
                    const p: Prompt = {
                      ...prompt,
                      id: crypto.randomUUID(),
                      name,
                      category: "Custom",
                    };
                    setLibrary([...library, p]);
                    setPromptId(p.id);
                  }
                }}
              >
                <Plus size={14} /> Duplicate as custom prompt
              </button>
              <button
                className="sub-button"
                onClick={() =>
                  download(
                    "prompt-library.json",
                    new Blob(
                      [
                        JSON.stringify(
                          { version: 1, prompts: library },
                          null,
                          2,
                        ),
                      ],
                      { type: "application/json" },
                    ),
                  )
                }
              >
                <Download size={14} /> Export prompt library
              </button>
              <label className="sub-button import-label">
                Import prompt pack
                <input
                  type="file"
                  accept=".json"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f)
                      try {
                        if (f.size > 200000)
                          throw Error("Prompt pack too large");
                        const v = JSON.parse(await f.text());
                        if (
                          v.version !== 1 ||
                          !Array.isArray(v.prompts) ||
                          v.prompts.length > 100 ||
                          !v.prompts.every(
                            (p: any) =>
                              p &&
                              typeof p.name === "string" &&
                              typeof p.category === "string" &&
                              typeof p.instruction === "string" &&
                              p.instruction.length <= 2000 &&
                              ["analysis", "operations"].includes(p.output),
                          )
                        )
                          throw Error("Invalid prompt pack");
                        setLibrary([
                          ...library,
                          ...v.prompts.map((p: any) => ({
                            ...p,
                            id: crypto.randomUUID(),
                          })),
                        ]);
                        setStatus("Prompt pack imported");
                      } catch (err) {
                        setStatus(String(err));
                      }
                  }}
                />
              </label>
            </>
          ) : (
            <>
              <div className="ai-chat">
                {session.messages.map((m, i) => (
                  <article key={i} className={m.role}>
                    <b>{m.role === "user" ? "You" : "Assistant"}</b>
                    <p>{m.content}</p>
                  </article>
                ))}
                {busy && response && (
                  <article>
                    <b>Assistant</b>
                    <p>{response}</p>
                  </article>
                )}
                {!session.messages.length && (
                  <p className="empty-info">
                    Connect a provider and request original design advice or
                    structured, reviewable document edits.
                    {!provider && (
                      <button
                        className="sub-button"
                        onClick={() => setTab("providers")}
                      >
                        Configure provider
                      </button>
                    )}
                  </p>
                )}
                <div ref={chatEnd} />
              </div>
              {operations.length > 0 && (
                <div className="operation-review">
                  <b>Proposed changes ({operations.length})</b>
                  {baseDoc.current !== doc && (
                    <small role="alert">
                      Document changed. Request a fresh proposal before
                      applying.
                    </small>
                  )}
                  {operations.map((o, i) => (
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
                    disabled={!checked.length || baseDoc.current !== doc}
                    onClick={accept}
                  >
                    <Check size={14} /> Apply checked
                  </button>
                  <button
                    className="sub-button"
                    onClick={() => {
                      setOperations([]);
                      setChecked([]);
                    }}
                  >
                    Reject all
                  </button>
                </div>
              )}
              <label className="check-row">
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={include}
                  onChange={(e) => setInclude(e.target.checked)}
                />{" "}
                Include selected layer metadata ({selected.length} objects)
              </label>
              <textarea
                aria-label="AI message"
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                    e.preventDefault();
                    void send();
                  }
                }}
                placeholder="Describe the design or edit you want…"
              />
              <div className="studio-buttons">
                <button
                  className="primary-button"
                  disabled={busy || !provider?.enabled || !message.trim()}
                  onClick={() => void send()}
                >
                  <Send size={14} /> Send
                </button>
                {busy ? (
                  <button
                    className="sub-button"
                    onClick={() => controller.current?.abort()}
                  >
                    <Square size={14} /> Stop
                  </button>
                ) : (
                  <button
                    className="sub-button"
                    onClick={() => {
                      setSession({ ...session, messages: [] });
                      setOperations([]);
                    }}
                  >
                    Clear chat
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
      <div className="ai-dock-status" role="status">
        {status ||
          (provider
            ? "Provider configuration is kept in this session."
            : "Add a provider to begin.")}
      </div>
      {busy && tab === "providers" && (
        <button
          className="sub-button ai-stop"
          onClick={() => controller.current?.abort()}
          disabled={!controller.current}
        >
          <Square size={14} /> Stop request
        </button>
      )}
    </section>
  );
}
