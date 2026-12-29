import { traceArtwork, type TraceOptions } from "./vectorTrace";
import { type Pixels } from "./rasterImport";
type Request = {
  id: number;
  pixels: Pixels;
  name: string;
  width: number;
  height: number;
  options: TraceOptions;
};
self.onmessage = (event: MessageEvent<Request>) => {
  const { id, pixels, name, width, height, options } = event.data;
  try {
    const layers = traceArtwork(pixels, name, width, height, options);
    self.postMessage({ id, layers });
  } catch (e) {
    self.postMessage({ id, error: String(e) });
  }
};
