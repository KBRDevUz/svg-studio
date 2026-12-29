import {
  endpoint,
  safeEndpoint,
  boundedText,
  jsonResponse,
  readEventStream,
  timeoutSignal,
} from "./network";
export type Protocol = "openai" | "anthropic" | "gemini" | "cohere" | "ollama";
export type Provider = {
  id: string;
  name: string;
  protocol: Protocol;
  baseUrl: string;
  key: string;
  model: string;
  temperature: number;
  maxTokens: number;
  timeout: number;
  stream: boolean;
  enabled: boolean;
};
export const providerCatalog: {
  name: string;
  protocol: Protocol;
  baseUrl: string;
}[] = [
  { name: "OpenAI", protocol: "openai", baseUrl: "https://api.openai.com/v1" },
  {
    name: "Anthropic",
    protocol: "anthropic",
    baseUrl: "https://api.anthropic.com/v1",
  },
  {
    name: "Google Gemini",
    protocol: "gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
  },
  {
    name: "OpenRouter",
    protocol: "openai",
    baseUrl: "https://openrouter.ai/api/v1",
  },
  {
    name: "DeepSeek",
    protocol: "openai",
    baseUrl: "https://api.deepseek.com/v1",
  },
  { name: "Mistral", protocol: "openai", baseUrl: "https://api.mistral.ai/v1" },
  {
    name: "Groq",
    protocol: "openai",
    baseUrl: "https://api.groq.com/openai/v1",
  },
  { name: "xAI", protocol: "openai", baseUrl: "https://api.x.ai/v1" },
  { name: "Cohere", protocol: "cohere", baseUrl: "https://api.cohere.com/v2" },
  {
    name: "Together AI",
    protocol: "openai",
    baseUrl: "https://api.together.xyz/v1",
  },
  {
    name: "Fireworks AI",
    protocol: "openai",
    baseUrl: "https://api.fireworks.ai/inference/v1",
  },
  { name: "Ollama", protocol: "ollama", baseUrl: "http://127.0.0.1:11434" },
  {
    name: "LM Studio",
    protocol: "openai",
    baseUrl: "http://127.0.0.1:1234/v1",
  },
  {
    name: "llama.cpp",
    protocol: "openai",
    baseUrl: "http://127.0.0.1:8080/v1",
  },
  {
    name: "Custom OpenAI-compatible",
    protocol: "openai",
    baseUrl: "https://example.com/v1",
  },
];
export const newProvider = (p: (typeof providerCatalog)[number]): Provider => ({
  ...p,
  id: crypto.randomUUID(),
  key: "",
  model: "",
  temperature: 0.5,
  maxTokens: 2048,
  timeout: 60000,
  stream: true,
  enabled: true,
});
function headers(p: Provider): Record<string, string> {
  const h: Record<string, string> = { "Content-Type": "application/json" };
  if (p.protocol === "anthropic") {
    h["anthropic-version"] = "2023-06-01";
    h["anthropic-dangerous-direct-browser-access"] = "true";
    if (p.key) h["x-api-key"] = p.key;
  } else if (p.protocol === "gemini") {
    if (p.key) h["x-goog-api-key"] = p.key;
  } else if (p.key) h.Authorization = "Bearer " + p.key;
  return h;
}
function options(
  p: Provider,
  signal: AbortSignal,
  method = "GET",
  body?: unknown,
): RequestInit {
  return {
    method,
    headers: headers(p),
    signal,
    redirect: "error",
    credentials: "omit",
    cache: "no-store",
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  };
}
export async function listModels(
  p: Provider,
  external?: AbortSignal,
): Promise<string[]> {
  if (!p.enabled) throw Error("Provider disabled");
  safeEndpoint(p.baseUrl);
  const t = timeoutSignal(p.timeout, external);
  try {
    const data = await jsonResponse(
      await fetch(
        endpoint(p.baseUrl, p.protocol === "ollama" ? "api/tags" : "models"),
        options(p, t.signal),
      ),
    );
    const entries =
      p.protocol === "ollama" ||
      p.protocol === "gemini" ||
      p.protocol === "cohere"
        ? data.models
        : data.data;
    if (!Array.isArray(entries))
      throw Error("Provider returned an unsupported model-list format");
    return [
      ...new Set(
        entries
          .map((m: any) =>
            String(m.id ?? m.name ?? m.model ?? "").replace(/^models\//, ""),
          )
          .filter(Boolean),
      ),
    ].slice(0, 1000) as string[];
  } finally {
    t.done();
  }
}
export type Message = { role: "user" | "assistant"; content: string };
export async function generate(
  p: Provider,
  system: string,
  history: Message[],
  onChunk: (text: string) => void,
  signal?: AbortSignal,
): Promise<{ text: string; usage?: unknown }> {
  if (!p.enabled || !p.model.trim())
    throw Error("Enable a provider and choose a model");
  safeEndpoint(p.baseUrl);
  const t = timeoutSignal(p.timeout, signal);
  let path = "",
    body: any,
    mode: "sse" | "ndjson" = "sse";
  const stream = p.stream;
  switch (p.protocol) {
    case "openai":
      path = "chat/completions";
      body = {
        model: p.model,
        messages: [{ role: "system", content: system }, ...history],
        temperature: p.temperature,
        max_tokens: p.maxTokens,
        stream,
      };
      break;
    case "anthropic":
      path = "messages";
      body = {
        model: p.model,
        system,
        messages: history,
        max_tokens: p.maxTokens,
        temperature: p.temperature,
        stream,
      };
      break;
    case "gemini":
      path =
        "models/" +
        encodeURIComponent(p.model) +
        (stream ? ":streamGenerateContent?alt=sse" : ":generateContent");
      body = {
        systemInstruction: { parts: [{ text: system }] },
        contents: history.map((m) => ({
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text: m.content }],
        })),
        generationConfig: {
          temperature: p.temperature,
          maxOutputTokens: p.maxTokens,
        },
      };
      break;
    case "cohere":
      path = "chat";
      body = {
        model: p.model,
        messages: [{ role: "system", content: system }, ...history],
        temperature: p.temperature,
        max_tokens: p.maxTokens,
        stream,
      };
      break;
    case "ollama":
      path = "api/chat";
      body = {
        model: p.model,
        messages: [{ role: "system", content: system }, ...history],
        stream,
        options: { temperature: p.temperature, num_predict: p.maxTokens },
      };
      mode = "ndjson";
      break;
  }
  try {
    const url =
      p.protocol === "gemini" && stream
        ? endpoint(p.baseUrl, path.split("?")[0]) + "?alt=sse"
        : endpoint(p.baseUrl, path);
    const res = await fetch(url, options(p, t.signal, "POST", body));
    let text = "",
      usage: unknown;
    const accept = (v: any) => {
      if (v?.error) throw Error("Provider returned a request error");
      let chunk = "";
      if (p.protocol === "openai") {
        chunk =
          v.choices?.[0]?.delta?.content ??
          v.choices?.[0]?.message?.content ??
          "";
        usage = v.usage ?? usage;
      } else if (p.protocol === "anthropic") {
        chunk =
          v.delta?.text ??
          v.content
            ?.filter((c: any) => c.type === "text")
            .map((c: any) => c.text)
            .join("") ??
          "";
        usage = v.usage ?? v.message?.usage ?? usage;
      } else if (p.protocol === "gemini") {
        chunk =
          v.candidates?.[0]?.content?.parts
            ?.map((c: any) => c.text ?? "")
            .join("") ?? "";
        usage = v.usageMetadata ?? usage;
      } else if (p.protocol === "cohere") {
        chunk =
          v.delta?.message?.content?.text ??
          v.message?.content?.map((c: any) => c.text ?? "").join("") ??
          "";
        usage = v.usage ?? v.delta?.usage ?? usage;
      } else {
        chunk = v.message?.content ?? "";
        if (v.done)
          usage = {
            inputTokens: v.prompt_eval_count,
            outputTokens: v.eval_count,
          };
      }
      if (typeof chunk === "string") {
        text += chunk;
        if (text.length > 500000) throw Error("Response text exceeds limit");
        onChunk(text);
      }
    };
    if (stream) {
      const type = res.headers.get("content-type") ?? "";
      if (type.includes("application/json") && p.protocol !== "ollama")
        accept(await jsonResponse(res));
      else await readEventStream(res, mode, accept);
    } else accept(await jsonResponse(res));
    if (!text.trim()) throw Error("Provider returned no text");
    return { text, usage };
  } finally {
    t.done();
  }
}
