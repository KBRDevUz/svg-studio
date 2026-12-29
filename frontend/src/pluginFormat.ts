import { unzipSync, strFromU8 } from "fflate";
export type Permission = "document.read" | "document.propose";
export type PluginManifest = {
  format: 1;
  id: string;
  name: string;
  version: string;
  apiVersion: 1;
  author: string;
  description: string;
  entry: "module.wasm";
  permissions: Permission[];
  dependencies?: string[];
};
export type PluginPackage = {
  manifest: PluginManifest;
  wasm: Uint8Array;
  archive: Uint8Array;
};
export function validateMemory(bytes: Uint8Array) {
  if (
    bytes.length > 2_000_000 ||
    bytes.length < 8 ||
    [0, 97, 115, 109, 1, 0, 0, 0].some((b, i) => bytes[i] !== b)
  )
    throw Error("Invalid or oversized Wasm module");
  let i = 8,
    memories = 0;
  function leb(limit: number) {
    let value = 0,
      m = 1;
    for (let n = 0; n < 5; n++) {
      if (i >= limit) throw Error("Truncated Wasm section");
      const b = bytes[i++];
      value += (b & 127) * m;
      if (!(b & 128)) return value;
      m *= 128;
    }
    throw Error("Invalid LEB128");
  }
  while (i < bytes.length) {
    const id = bytes[i++],
      size = leb(bytes.length),
      end = i + size;
    if (end > bytes.length) throw Error("Truncated Wasm section");
    if (id === 5) {
      const count = leb(end);
      if (count !== 1) throw Error("Exactly one internal memory is required");
      memories += count;
      const flags = leb(end);
      if (flags !== 1)
        throw Error("Memory must declare a finite, non-shared maximum");
      const min = leb(end),
        max = leb(end);
      if (min > max || max > 256)
        throw Error("Wasm memory exceeds 16 MB limit");
      if (i !== end) throw Error("Invalid memory section");
    }
    i = end;
  }
  if (memories !== 1)
    throw Error("Plugin must provide an internal bounded memory");
}
export function loadPlugin(archive: Uint8Array): PluginPackage {
  if (archive.length > 2_200_000) throw Error("Plugin package exceeds 2.2 MB");
  const seen = new Set<string>();
  const files = unzipSync(archive, {
    filter: (f) => {
      if (
        !["manifest.json", "module.wasm", "README.md"].includes(f.name) ||
        seen.has(f.name)
      )
        throw Error("Unexpected plugin archive member");
      seen.add(f.name);
      const max = f.name === "module.wasm" ? 2_000_000 : 50000;
      if (f.originalSize > max)
        throw Error("Plugin archive member exceeds limit");
      return true;
    },
  });
  if (!files["manifest.json"] || !files["module.wasm"])
    throw Error("Plugin requires manifest.json and module.wasm");
  const m = JSON.parse(strFromU8(files["manifest.json"]));
  if (
    m.format !== 1 ||
    m.apiVersion !== 1 ||
    m.entry !== "module.wasm" ||
    typeof m.id !== "string" ||
    !/^[a-z0-9][a-z0-9.-]{2,79}$/.test(m.id) ||
    typeof m.version !== "string" ||
    !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(m.version) ||
    typeof m.name !== "string" ||
    m.name.length > 100 ||
    typeof m.author !== "string" ||
    m.author.length > 100 ||
    typeof m.description !== "string" ||
    m.description.length > 1000 ||
    !Array.isArray(m.permissions) ||
    m.permissions.some(
      (p: unknown) =>
        !["document.read", "document.propose"].includes(String(p)),
    ) ||
    (m.dependencies !== undefined &&
      (!Array.isArray(m.dependencies) || m.dependencies.length))
  )
    throw Error("Invalid or incompatible plugin manifest");
  const manifest: PluginManifest = {
    format: 1,
    id: m.id,
    name: m.name,
    version: m.version,
    apiVersion: 1,
    author: m.author,
    description: m.description,
    entry: "module.wasm",
    permissions: [...new Set(m.permissions)] as Permission[],
  };
  validateMemory(files["module.wasm"]);
  return { manifest, wasm: files["module.wasm"], archive };
}
