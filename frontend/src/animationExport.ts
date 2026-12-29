import { zipSync } from "fflate";
import { activeBoard, Document, interpolated, replaceObjects } from "./model";
import { svgMarkup, download, rasterizePng } from "./format";
export function frameDocument(d: Document, time: number): Document {
  return replaceObjects(
    d,
    activeBoard(d).objects.map((s) => interpolated(s, d.tracks, time)),
  );
}
export function animatedSvg(d: Document): {
  markup: string;
  warnings: string[];
} {
  const objects = activeBoard(d).objects.filter((s) => !s.hidden),
    warnings: string[] = [],
    unsupported = d.tracks.filter(
      (t) =>
        objects.some((s) => s.id === t.objectId) &&
        !["x", "y", "rotation", "opacity"].includes(t.property),
    );
  if (unsupported.length)
    warnings.push(
      "Animated SVG only supports position, rotation and opacity; use PNG sequence for geometry and typography animation.",
    );
  const fps = Math.min(d.fps, 60),
    frames = Math.min(600, Math.max(2, Math.ceil(d.duration * fps) + 1));
  if (d.duration * fps + 1 > 600)
    warnings.push("Long animation sampled to 600 frames.");
  let markup = svgMarkup(d),
    index = 0,
    css = "";
  // Each object uses an internally generated class and a sampled transform matrix.
  markup = markup.replace(/<g data-name=/g, () => {
    const i = index++,
      s = objects[i],
      tracks = d.tracks.filter(
        (t) =>
          t.objectId === s.id &&
          ["x", "y", "rotation", "opacity"].includes(t.property),
      );
    if (tracks.some((t) => t.keys.length)) {
      const id = "ss-motion-" + i,
        keyframes = Array.from({ length: frames }, (_, j) => {
          const t = j / (frames - 1),
            v = interpolated(s, tracks, d.duration * t),
            a = (v.rotation * Math.PI) / 180,
            c = Math.cos(a),
            sn = Math.sin(a),
            x = v.x + v.w / 2 - (c * v.w) / 2 + (sn * v.h) / 2,
            y = v.y + v.h / 2 - (sn * v.w) / 2 - (c * v.h) / 2;
          const fmt = (n: number) => Number(n.toFixed(5));
          return (
            (t * 100).toFixed(5) +
            "%{transform:matrix(" +
            [c, sn, -sn, c, x, y].map(fmt).join(",") +
            ");opacity:" +
            fmt(v.opacity) +
            "}"
          );
        }).join("");
      css +=
        "@keyframes " +
        id +
        "{" +
        keyframes +
        "}." +
        id +
        "{transform-box:view-box;transform-origin:0 0;animation:" +
        id +
        " " +
        d.duration +
        "s linear infinite}";
      return '<g class="' + id + '" data-name=';
    }
    return "<g data-name=";
  });
  const at = markup.indexOf(">") + 1;
  markup =
    markup.slice(0, at) + "<style>" + css + "</style>" + markup.slice(at);
  return { markup, warnings };
}
export async function exportPngSequence(
  d: Document,
  onProgress: (n: number, total: number) => void,
  signal?: AbortSignal,
) {
  const b = activeBoard(d),
    total = Math.ceil(d.duration * d.fps);
  if (
    total > 300 ||
    b.width * b.height > 4_000_000 ||
    total * b.width * b.height > 500_000_000
  )
    throw Error(
      "PNG sequence exceeds 300 frames or the local memory/pixel budget. Shorten duration or resolution.",
    );
  const files: Record<string, Uint8Array> = {};
  let bytes = 0;
  for (let i = 0; i < total; i++) {
    if (signal?.aborted) throw Error("Export cancelled");
    const frame = await rasterizePng(frameDocument(d, i / d.fps));
    bytes += frame.size;
    if (bytes > 128_000_000) throw Error("PNG sequence exceeds 128 MB");
    files["frame-" + String(i + 1).padStart(5, "0") + ".png"] = new Uint8Array(
      await frame.arrayBuffer(),
    );
    onProgress(i + 1, total);
  }
  const zip = zipSync(files, { level: 0 });
  download(
    d.name + "-frames.zip",
    new Blob([zip as Uint8Array<ArrayBuffer>], { type: "application/zip" }),
  );
}
