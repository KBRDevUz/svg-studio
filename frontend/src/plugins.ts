import { PluginPackage, loadPlugin } from "./pluginFormat";
export function executePlugin(
  pkg: PluginPackage,
  input: unknown,
  granted: string[],
  ms = 2000,
): Promise<string> {
  if (pkg.manifest.permissions.some((p) => !granted.includes(p)))
    return Promise.reject(Error("Requested plugin permissions not granted"));
  const encoded = JSON.stringify(
    pkg.manifest.permissions.includes("document.read") ? input : {},
  );
  if (encoded.length > 100000)
    return Promise.reject(Error("Plugin input exceeds limit"));
  return new Promise((res, rej) => {
    const worker = new Worker(new URL("./pluginWorker.ts", import.meta.url), {
      type: "module",
    });
    let timer: ReturnType<typeof setTimeout>;
    const end = () => {
      clearTimeout(timer);
      worker.terminate();
    };
    timer = setTimeout(() => {
      end();
      rej(Error("Plugin exceeded execution time limit"));
    }, ms);
    worker.onmessage = (e) => {
      end();
      e.data.ok ? res(String(e.data.text)) : rej(Error(String(e.data.error)));
    };
    worker.onerror = () => {
      end();
      rej(Error("Plugin worker failed"));
    };
    worker.postMessage({ wasm: pkg.wasm, input: encoded });
  });
}
const dbName = "svg-studio.plugins.v1";
async function db(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const req = indexedDB.open(dbName, 1);
    req.onupgradeneeded = () => req.result.createObjectStore("plugins");
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
}
export async function storedPlugins(): Promise<PluginPackage[]> {
  const store = await db();
  try {
    return await new Promise((res, rej) => {
      const r = store.transaction("plugins").objectStore("plugins").getAll();
      r.onsuccess = () => {
        const packages: PluginPackage[] = [];
        for (const raw of r.result.slice(0, 20))
          try {
            packages.push(loadPlugin(new Uint8Array(raw)));
          } catch {}
        res(packages);
      };
      r.onerror = () => rej(r.error);
    });
  } finally {
    store.close();
  }
}
export async function savePlugin(pkg: PluginPackage) {
  const store = await db();
  try {
    await new Promise<void>((res, rej) => {
      const t = store.transaction("plugins", "readwrite");
      t.objectStore("plugins").put(pkg.archive, pkg.manifest.id);
      t.oncomplete = () => res();
      t.onerror = () => rej(t.error);
    });
  } finally {
    store.close();
  }
}
export async function removePlugin(id: string) {
  const store = await db();
  try {
    await new Promise<void>((res, rej) => {
      const t = store.transaction("plugins", "readwrite");
      t.objectStore("plugins").delete(id);
      t.oncomplete = () => res();
      t.onerror = () => rej(t.error);
    });
  } finally {
    store.close();
  }
}
