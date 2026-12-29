import {
  safeEndpoint,
  timeoutSignal,
  boundedText,
  readEventStream,
} from "./network";
export type JsonRpc = {
  jsonrpc: "2.0";
  id?: number | string;
  method?: string;
  params?: unknown;
  result?: any;
  error?: { code: number; message: string };
};
export type McpAudit = {
  time: string;
  action: string;
  status: "ok" | "error";
  detail: string;
};
export type McpTool = {
  name: string;
  description?: string;
  inputSchema: unknown;
};
export class McpClient {
  private id = 0;
  private session: string | undefined;
  private version = "2025-06-18";
  private ready = false;
  capabilities: Record<string, unknown> = {};
  serverInfo: unknown;
  logs: McpAudit[] = [];
  constructor(
    private address: string,
    private token = "",
    private timeout = 30000,
  ) {
    safeEndpoint(address);
  }
  private audit(action: string, status: McpAudit["status"], detail: string) {
    this.logs = [
      ...this.logs.slice(-199),
      { time: new Date().toISOString(), action, status, detail },
    ];
  }
  private async post(method: string, params?: unknown, notification = false) {
    const id = notification ? undefined : ++this.id,
      msg: JsonRpc = {
        jsonrpc: "2.0",
        ...(id === undefined ? {} : { id }),
        method,
        ...(params === undefined ? {} : { params }),
      };
    const t = timeoutSignal(this.timeout);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "MCP-Protocol-Version": this.version,
      };
      if (this.token) headers.Authorization = "Bearer " + this.token;
      if (this.session) headers["Mcp-Session-Id"] = this.session;
      const res = await fetch(safeEndpoint(this.address), {
        method: "POST",
        headers,
        body: JSON.stringify(msg),
        redirect: "error",
        credentials: "omit",
        cache: "no-store",
        signal: t.signal,
      });
      if (!res.ok) {
        await res.body?.cancel();
        throw Error("MCP endpoint returned HTTP " + res.status);
      }
      this.session = res.headers.get("Mcp-Session-Id") ?? this.session;
      if (notification) {
        await res.body?.cancel();
        this.audit(method, "ok", "Notification accepted");
        return undefined;
      }
      let response: JsonRpc | undefined;
      if (
        (res.headers.get("content-type") ?? "").includes("text/event-stream")
      ) {
        await readEventStream(
          res,
          "sse",
          (data: JsonRpc) => {
            if (data.id === id) response = data;
          },
          () => !!response,
        );
      } else response = JSON.parse(await boundedText(res));
      if (!response || response.jsonrpc !== "2.0" || response.id !== id)
        throw Error("Invalid MCP JSON-RPC response");
      if (response.error)
        throw Error(
          "MCP error " +
            response.error.code +
            ": " +
            String(response.error.message).slice(0, 200),
        );
      this.audit(method, "ok", "Response accepted");
      return response.result;
    } catch (e) {
      this.audit(method, "error", String(e).slice(0, 200));
      throw e;
    } finally {
      t.done();
    }
  }
  async initialize() {
    const result = await this.post("initialize", {
      protocolVersion: this.version,
      capabilities: {},
      clientInfo: { name: "SVG Studio", version: "0.1.0" },
    });
    if (!result || result.protocolVersion !== "2025-06-18")
      throw Error("Unsupported server protocol version");
    this.capabilities = result.capabilities ?? {};
    this.serverInfo = result.serverInfo;
    await this.post("notifications/initialized", undefined, true);
    this.ready = true;
    return result;
  }
  private check() {
    if (!this.ready) throw Error("MCP session not initialized");
  }
  async discovery(method: "tools/list" | "resources/list" | "prompts/list") {
    this.check();
    const key = method.split("/")[0],
      out: unknown[] = [];
    let cursor: unknown = undefined;
    for (let i = 0; i < 10; i++) {
      const response = await this.post(method, cursor ? { cursor } : {});
      if (!Array.isArray(response?.[key]))
        throw Error("Invalid MCP discovery response");
      out.push(...response[key]);
      if (out.length > 500) throw Error("MCP discovery exceeds limit");
      cursor = response.nextCursor;
      if (!cursor) return out;
    }
    throw Error("MCP discovery pagination limit exceeded");
  }
  async call(name: string, args: Record<string, unknown>) {
    this.check();
    if (name.length > 200 || JSON.stringify(args).length > 100000)
      throw Error("MCP tool input exceeds limit");
    return this.post("tools/call", { name, arguments: args });
  }
  async read(uri: string) {
    this.check();
    if (uri.length > 2000) throw Error("Resource URI exceeds limit");
    return this.post("resources/read", { uri });
  }
  async prompt(name: string, args: Record<string, unknown>) {
    this.check();
    return this.post("prompts/get", { name, arguments: args });
  }
  async disconnect() {
    if (this.session) {
      const t = timeoutSignal(this.timeout);
      try {
        const headers: Record<string, string> = {
          "MCP-Protocol-Version": this.version,
          "Mcp-Session-Id": this.session,
        };
        if (this.token) headers.Authorization = "Bearer " + this.token;
        const res = await fetch(safeEndpoint(this.address), {
          method: "DELETE",
          headers,
          redirect: "error",
          credentials: "omit",
          signal: t.signal,
        });
        await res.body?.cancel();
        this.audit("disconnect", res.ok ? "ok" : "error", "HTTP " + res.status);
      } finally {
        t.done();
      }
    }
    this.ready = false;
    this.session = undefined;
    this.token = "";
  }
}
