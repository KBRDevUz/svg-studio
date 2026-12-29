import { afterEach, describe, expect, it, vi } from "vitest";
import {
  generate,
  listModels,
  providerCatalog,
  type Provider,
} from "./aiProviders";
import { McpClient } from "./mcp";
import { safeEndpoint } from "./network";
const provider = (name: string): Provider => ({
  ...providerCatalog.find((p) => p.name === name)!,
  id: "test",
  model: "test-model",
  key: "synthetic",
  enabled: true,
  temperature: 0.4,
  maxTokens: 100,
  timeout: 2000,
  stream: true,
});
afterEach(() => vi.unstubAllGlobals());
describe("provider protocols", () => {
  it("discovers OpenAI models and assembles SSE deltas without redirecting secrets", async () => {
    const mock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [{ id: "test-model" }, { id: "test-model" }],
          }),
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          'data: {"choices":[{"delta":{"content":"Hello"}}]}\n\ndata: {"choices":[{"delta":{"content":" world"}}]}\n\ndata: [DONE]\n\n',
          { headers: { "content-type": "text/event-stream" } },
        ),
      );
    vi.stubGlobal("fetch", mock);
    expect(await listModels(provider("OpenAI"))).toEqual(["test-model"]);
    const chunks: string[] = [];
    expect(
      (
        await generate(
          provider("OpenAI"),
          "system",
          [{ role: "user", content: "test" }],
          (t) => chunks.push(t),
        )
      ).text,
    ).toBe("Hello world");
    expect(chunks).toEqual(["Hello", "Hello world"]);
    expect(mock.mock.calls[1][1].redirect).toBe("error");
  });
  it("handles local Ollama NDJSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(
            '{"message":{"content":"a"},"done":false}\n{"message":{"content":"b"},"done":true,"eval_count":2}\n',
          ),
        ),
    );
    expect(
      (
        await generate(
          provider("Ollama"),
          "system",
          [{ role: "user", content: "test" }],
          () => {},
        )
      ).text,
    ).toBe("ab");
  });
  it("rejects credential-bearing or insecure remote endpoints", () => {
    expect(() => safeEndpoint("http://example.org/mcp")).toThrow();
    expect(() => safeEndpoint("https://user:pass@example.org")).toThrow();
    expect(() => safeEndpoint("https://example.org/?key=secret")).toThrow();
    expect(safeEndpoint("http://127.0.0.1:11434").hostname).toBe("127.0.0.1");
  });
});
describe("MCP lifecycle", () => {
  it("initializes, acknowledges, lists and calls with session ID", async () => {
    const methods: string[] = [];
    const mock = vi.fn(async (_url: string, opts: RequestInit) => {
      const req = JSON.parse(String(opts.body));
      methods.push(req.method);
      if (req.method === "notifications/initialized")
        return new Response(null, { status: 202 });
      let result: unknown;
      if (req.method === "initialize")
        result = {
          protocolVersion: "2025-06-18",
          capabilities: { tools: {} },
          serverInfo: { name: "mock" },
        };
      else {
        expect((opts.headers as Record<string, string>)["Mcp-Session-Id"]).toBe(
          "mock-session",
        );
        result =
          req.method === "tools/list"
            ? { tools: [{ name: "inspect", inputSchema: { type: "object" } }] }
            : { content: [{ type: "text", text: "ok" }] };
      }
      return new Response(
        JSON.stringify({ jsonrpc: "2.0", id: req.id, result }),
        {
          headers: {
            "content-type": "application/json",
            "Mcp-Session-Id": "mock-session",
          },
        },
      );
    });
    vi.stubGlobal("fetch", mock);
    const c = new McpClient("https://example.org/mcp");
    await expect(c.discovery("tools/list")).rejects.toThrow();
    await c.initialize();
    expect(await c.discovery("tools/list")).toHaveLength(1);
    expect(await c.call("inspect", {})).toEqual({
      content: [{ type: "text", text: "ok" }],
    });
    expect(methods).toEqual([
      "initialize",
      "notifications/initialized",
      "tools/list",
      "tools/call",
    ]);
    expect(c.logs).toHaveLength(4);
  });
});
