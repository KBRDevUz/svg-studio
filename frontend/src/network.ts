export function safeEndpoint(value: string): URL {
  const url = new URL(value.trim());
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    url.username ||
    url.password ||
    url.hash ||
    url.search ||
    !(url.protocol === "https:" || (local && url.protocol === "http:"))
  )
    throw Error(
      "Use an HTTPS endpoint or explicit loopback HTTP endpoint, without credentials/query/fragment.",
    );
  return url;
}
export function endpoint(base: string, path: string): string {
  const u = safeEndpoint(base);
  u.pathname = u.pathname.replace(/\/$/, "") + "/" + path.replace(/^\//, "");
  return u.toString();
}
export async function boundedText(
  res: Response,
  max = 2_000_000,
): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader(),
    decode = new TextDecoder();
  let output = "",
    size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) {
        await reader.cancel();
        throw Error("Endpoint response exceeds limit");
      }
      output += decode.decode(value, { stream: true });
    }
    return output + decode.decode();
  } finally {
    reader.releaseLock();
  }
}
export async function jsonResponse(res: Response): Promise<any> {
  if (!res.ok) {
    await res.body?.cancel();
    throw Error(
      "Endpoint returned HTTP " +
        res.status +
        "; verify credentials, model and permissions.",
    );
  }
  return JSON.parse(await boundedText(res));
}
export async function readEventStream(
  res: Response,
  mode: "sse" | "ndjson",
  accept: (data: any) => void,
  stop?: () => boolean,
) {
  if (!res.ok) {
    await res.body?.cancel();
    throw Error("Endpoint returned HTTP " + res.status);
  }
  if (!res.body) throw Error("No response stream");
  const reader = res.body.getReader(),
    decoder = new TextDecoder();
  let buffer = "",
    bytes = 0;
  function emit(raw: string) {
    const value =
      mode === "sse"
        ? raw
            .split(/\r?\n/)
            .filter((l) => l.startsWith("data:"))
            .map((l) => l.slice(5).trimStart())
            .join("\n")
        : raw.trim();
    if (value && value !== "[DONE]") accept(JSON.parse(value));
  }
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 2_000_000) throw Error("Stream exceeds response limit");
      buffer += decoder.decode(value, { stream: true });
      const separator = mode === "sse" ? /\r?\n\r?\n/ : /\r?\n/;
      let m: RegExpExecArray | null;
      while ((m = separator.exec(buffer))) {
        const part = buffer.slice(0, m.index);
        buffer = buffer.slice(m.index + m[0].length);
        emit(part);
        if (stop?.()) {
          await reader.cancel();
          return;
        }
      }
    }
    if (buffer.trim()) emit(buffer + decoder.decode());
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
export function timeoutSignal(
  ms: number,
  external?: AbortSignal,
): { signal: AbortSignal; done: () => void } {
  const ctrl = new AbortController(),
    timer = setTimeout(() => ctrl.abort(), ms);
  const stop = () => ctrl.abort();
  if (external?.aborted) ctrl.abort();
  else external?.addEventListener("abort", stop, { once: true });
  return {
    signal: ctrl.signal,
    done: () => {
      clearTimeout(timer);
      external?.removeEventListener("abort", stop);
    },
  };
}
