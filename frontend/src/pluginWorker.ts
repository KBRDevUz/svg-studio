import { validateMemory } from "./pluginFormat";
const ctx = self as unknown as {
  onmessage: ((e: MessageEvent) => void) | null;
  postMessage: (o: unknown) => void;
};
ctx.onmessage = async (event) => {
  try {
    const { wasm, input } = event.data as { wasm: Uint8Array; input: string };
    if (input.length > 100000) throw Error("Plugin input exceeds limit");
    validateMemory(wasm);
    const module = await WebAssembly.compile(
      wasm.slice().buffer as ArrayBuffer,
    );
    if (WebAssembly.Module.imports(module).length)
      throw Error("Host imports are forbidden");
    const instance = await WebAssembly.instantiate(module, {}),
      exports = instance.exports as Record<string, unknown>;
    if (
      !(exports.memory instanceof WebAssembly.Memory) ||
      typeof exports.alloc !== "function" ||
      typeof exports.run !== "function" ||
      typeof exports.result_len !== "function"
    )
      throw Error("Missing plugin ABI exports");
    const memory = exports.memory,
      encoder = new TextEncoder(),
      bytes = encoder.encode(input),
      ptr = Number((exports.alloc as (n: number) => number)(bytes.length));
    if (
      !Number.isInteger(ptr) ||
      ptr < 0 ||
      ptr + bytes.length > memory.buffer.byteLength
    )
      throw Error("Invalid plugin allocation");
    new Uint8Array(memory.buffer, ptr, bytes.length).set(bytes);
    const result = Number(
        (exports.run as (p: number, n: number) => number)(ptr, bytes.length),
      ),
      len = Number((exports.result_len as () => number)());
    if (
      !Number.isInteger(result) ||
      !Number.isInteger(len) ||
      result < 0 ||
      len < 0 ||
      len > 100000 ||
      result + len > memory.buffer.byteLength ||
      memory.buffer.byteLength > 16 * 1024 * 1024
    )
      throw Error("Invalid plugin result bounds");
    const text = new TextDecoder("utf8", { fatal: true }).decode(
      new Uint8Array(memory.buffer, result, len),
    );
    JSON.parse(text);
    ctx.postMessage({ ok: true, text });
  } catch (err) {
    ctx.postMessage({ ok: false, error: String(err).slice(0, 300) });
  }
};
