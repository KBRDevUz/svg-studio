import { describe, it, expect } from "vitest";
import { zipSync, strToU8 } from "fflate";
import { validateMemory, loadPlugin } from "./pluginFormat";
const module = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 5, 4, 1, 1, 1, 4]);
const manifest = {
  format: 1,
  id: "example.test",
  name: "Plugin",
  version: "1.0.0",
  apiVersion: 1,
  author: "Test",
  description: "Fixture",
  entry: "module.wasm",
  permissions: ["document.propose"],
};
describe("plugin sandbox package", () => {
  it("requires bounded internal memory", () => {
    expect(() => validateMemory(module)).not.toThrow();
    expect(() =>
      validateMemory(
        new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 5, 3, 1, 0, 1]),
      ),
    ).toThrow(/finite/);
    expect(() =>
      validateMemory(
        new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 5, 5, 1, 1, 1, 129, 2]),
      ),
    ).toThrow(/limit/);
  });
  it("accepts manifest with declared safe capability", () => {
    const p = loadPlugin(
      zipSync({
        "manifest.json": strToU8(JSON.stringify(manifest)),
        "module.wasm": module,
      }),
    );
    expect(p.manifest.id).toBe("example.test");
  });
  it("rejects file traversal and network permission", () => {
    expect(() =>
      loadPlugin(
        zipSync({ "../manifest.json": strToU8("{}"), "module.wasm": module }),
      ),
    ).toThrow();
    expect(() =>
      loadPlugin(
        zipSync({
          "manifest.json": strToU8(
            JSON.stringify({ ...manifest, permissions: ["network"] }),
          ),
          "module.wasm": module,
        }),
      ),
    ).toThrow();
  });
});
