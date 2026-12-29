import { traceArtwork, type TraceOptions } from "./vectorTrace";
import type { Pixels } from "./rasterImport";
import type { Shape } from "./model";
export function traceInWorker(
  pixels: Pixels,
  name: string,
  width: number,
  height: number,
  options: TraceOptions,
  signal?: AbortSignal,
): Promise<Shape[]> {
  if (signal?.aborted) return Promise.reject(Error("Trace cancelled"));
  if (typeof Worker === "undefined")
    return Promise.resolve().then(() =>
      traceArtwork(pixels, name, width, height, options),
    );
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./traceWorker.ts", import.meta.url), {
      type: "module",
    });
    let finished = false;
    const timer = setTimeout(
      () =>
        finish(
          undefined,
          Error("Trace exceeded 30 seconds; reduce resolution"),
        ),
      30000,
    );
    const abort = () => finish(undefined, Error("Trace cancelled"));
    function finish(layers?: Shape[], error?: Error) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      worker.terminate();
      signal?.removeEventListener("abort", abort);
      if (error) reject(error);
      else resolve(layers ?? []);
    }
    signal?.addEventListener("abort", abort, { once: true });
    worker.onmessage = (e) => {
      if (e.data.id !== 1) return;
      if (e.data.error) finish(undefined, Error(e.data.error));
      else finish(e.data.layers);
    };
    worker.onerror = (e) =>
      finish(undefined, Error(e.message || "Trace worker failed"));
    try {
      worker.postMessage({ id: 1, pixels, name, width, height, options });
    } catch (e) {
      finish(undefined, Error(String(e)));
    }
    if (signal?.aborted) abort();
  });
}
