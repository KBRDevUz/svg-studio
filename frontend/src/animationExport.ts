import { zipSync } from "fflate";
import {
  activeBoard,
  Document,
  interpolated,
  replaceObjects,
  type Shape,
} from "./model";
import { svgMarkup, download, rasterizePng, rasterizeCanvas } from "./format";
import { animationIndex, frameCount, effectiveRepeats } from "./timelineMath";

export function frameDocument(d: Document, time: number): Document {
  return replaceObjects(
    d,
    activeBoard(d).objects.map((s) =>
      interpolated(s, d.tracks, Math.max(0, Math.min(d.duration, time))),
    ),
  );
}
function fmt(n: number) {
  return Number(n.toFixed(8));
}
/** Matches translate + center rotation + local flip used on the editing canvas. */
export function motionMatrix(s: Shape) {
  const rad = (s.rotation * Math.PI) / 180;
  const fx = s.appearance?.flipX ? -1 : 1,
    fy = s.appearance?.flipY ? -1 : 1;
  const a = Math.cos(rad) * fx,
    b = Math.sin(rad) * fx,
    c = -Math.sin(rad) * fy,
    d = Math.cos(rad) * fy;
  const cx = s.w / 2,
    cy = s.h / 2;
  return [a, b, c, d, s.x + cx - a * cx - c * cy, s.y + cy - b * cx - d * cy];
}
const MAX_SVG_BYTES = 32 * 1024 * 1024;
const transformProperties = new Set(["x", "y", "rotation", "opacity"]);

export type ExportRange = readonly [number, number];
export function exportRange(d: Document, range?: ExportRange) {
  const [start, end] = range ?? [0, d.duration];
  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    end <= start ||
    end > d.duration
  )
    throw Error("Invalid animation export range");
  return { start, end, duration: end - start };
}
/** Use the actual FPS, including endpoint; retain key boundaries where budget allows. */
function sampleTimes(
  d: Document,
  cap: number,
  keys: number[],
  warnings: string[],
  range: ReturnType<typeof exportRange>,
) {
  const { start, end, duration } = range;
  const total = frameCount(duration, d.fps);
  const frames = Math.min(total, cap - 1);
  if (total + 1 > cap)
    warnings.push(
      `Long animation sampled to at most ${cap} SVG frames. PNG sequence uses exact project FPS.`,
    );
  const regular = Array.from({ length: frames + 1 }, (_, i) =>
    i === frames
      ? end
      : Math.min(
          end,
          start + (total + 1 > cap ? (duration * i) / frames : i / d.fps),
        ),
  );
  const merged = [
    ...new Set([...regular, ...keys.filter((t) => t >= start && t <= end)]),
  ].sort((a, b) => a - b);
  if (merged.length <= cap) return merged;
  if (keys.length && total + 1 <= cap)
    warnings.push(
      "Some extra sub-frame key boundaries exceed the SVG sampling budget.",
    );
  return regular;
}
function prefixRefs(markup: string, prefix: string) {
  // Only generated XML attributes and local fragment references, never external URLs.
  const ids = new Map<string, string>();
  for (const match of markup.matchAll(/\sid="([^"]+)"/g))
    ids.set(match[1], prefix + match[1]);
  return markup
    .replace(
      /(\sid=")([^"]+)(")/g,
      (_, a, id, b) => a + (ids.get(id) ?? id) + b,
    )
    .replace(/url\(#([^)]+)\)/g, (all, id) =>
      ids.has(id) ? `url(#${ids.get(id)})` : all,
    )
    .replace(
      /(\s(?:xlink:)?href="#)([^"]+)(")/g,
      (_, a, id, b) => a + (ids.get(id) ?? id) + b,
    );
}

export function animatedSvg(
  d: Document,
  options: { loop?: boolean; range?: ExportRange } = {},
): { markup: string; warnings: string[] } {
  const repeats = effectiveRepeats(d.repeatCount, options.loop),
    infinite = repeats === 0;
  const repeatText = infinite ? "indefinite" : String(repeats);
  const range = exportRange(d, options.range),
    { start, end: rangeEnd, duration } = range;
  const fraction = (t: number) => (t - start) / duration;
  const board = activeBoard(d),
    objects = board.objects.filter((s) => !s.hidden);
  const ids = new Set(objects.map((s) => s.id));
  const tracks = d.tracks.filter((t) => ids.has(t.objectId) && t.keys.length);
  const warnings: string[] = [];
  if (!tracks.length) return { markup: svgMarkup(d), warnings };
  const index = animationIndex(d.tracks);
  // Exact discrete opacity is ideal for GIF-derived frame layers: no sampling
  // or duplicate bitmap payloads, and no approximation between frame boundaries.
  if (
    tracks.every(
      (t) =>
        t.property === "opacity" &&
        (index.get(t.objectId)?.get("opacity") ?? [])
          .slice(0, -1)
          .every((k) => k.easing === "hold"),
    )
  ) {
    let i = 0;
    const markup = svgMarkup(frameDocument(d, start)).replace(
      /<g data-name=[^>]*>/g,
      (tag) => {
        const s = objects[i++];
        const keys = index.get(s.id)?.get("opacity");
        if (!keys?.length) return tag;
        const times = [
          ...new Set([
            start,
            ...keys.map((k) => k.time).filter((t) => t > start && t < rangeEnd),
            rangeEnd,
          ]),
        ];
        const values = times.map((t) =>
          fmt(interpolated(s, d.tracks, t).opacity),
        );
        return (
          tag +
          `<animate attributeName="opacity" calcMode="discrete" values="${values.join(";")}" keyTimes="${times.map((t) => fmt(fraction(t))).join(";")}" dur="${fmt(duration)}s" repeatCount="${repeatText}" fill="freeze"/>`
        );
      },
    );
    if (new TextEncoder().encode(markup).length > MAX_SVG_BYTES)
      throw Error("Animated SVG exceeds the 32 MiB vector budget.");
    return { markup, warnings };
  }
  const geometry = tracks.some((t) => !transformProperties.has(t.property));
  const boundaries = tracks.flatMap((t) => t.keys.map((k) => k.time));
  if (geometry) {
    // A frame-sampled, self-contained SVG preserves all renderable geometry, paints,
    // masks and typography. Discrete display avoids partial blends between layers.
    const times = sampleTimes(d, 300, boundaries, warnings, range);
    if (infinite && times[times.length - 1] === rangeEnd) times.pop();
    const groups: string[] = [];
    let bytes = 0;
    const encoder = new TextEncoder();
    for (let i = 0; i < times.length; i++) {
      const t = times[i],
        end = times[i + 1] ?? rangeEnd;
      const frame = svgMarkup(frameDocument(d, t));
      const body = prefixRefs(
        frame.slice(frame.indexOf(">") + 1, -6),
        `f${i}-`,
      );
      const values =
        i === 0
          ? times.length === 1
            ? "inline"
            : "inline;none"
          : i === times.length - 1
            ? "none;inline"
            : "none;inline;none";
      const keyTimes =
        i === 0
          ? times.length === 1
            ? "0"
            : `0;${fmt(fraction(end))}`
          : i === times.length - 1
            ? `0;${fmt(fraction(t))}`
            : `0;${fmt(fraction(t))};${fmt(fraction(end))}`;
      const animation =
        times.length === 1
          ? ""
          : `<animate attributeName="display" calcMode="discrete" values="${values}" keyTimes="${keyTimes}" dur="${fmt(duration)}s" repeatCount="${repeatText}" fill="freeze"/>`;
      const group = `<g data-frame="${i}" display="${i === 0 ? "inline" : "none"}">${animation}${body}</g>`;
      bytes += encoder.encode(group).length;
      if (bytes > MAX_SVG_BYTES)
        throw Error(
          "Animated SVG exceeds the 32 MiB vector budget. Shorten the project, simplify layers or export PNG frames.",
        );
      groups.push(group);
    }
    return {
      markup: `<svg xmlns="http://www.w3.org/2000/svg" width="${board.width}" height="${board.height}" viewBox="0 0 ${board.width} ${board.height}">${groups.join("")}</svg>`,
      warnings,
    };
  }
  // Matrix animation is much smaller for transform-only projects. Sample extra
  // points just before hold jumps rather than interpolating across the whole hold.
  const holdBoundaries: number[] = [];
  for (const properties of index.values())
    for (const keys of properties.values())
      for (let i = 1; i < keys.length; i++)
        if (keys[i - 1].easing === "hold") {
          const jump = keys[i].time;
          holdBoundaries.push(
            jump - Math.min(1e-5, (jump - keys[i - 1].time) / 1000),
          );
        } else if (keys[i - 1].easing === "hold-start") {
          holdBoundaries.push(
            keys[i - 1].time +
              Math.min(1e-5, (keys[i].time - keys[i - 1].time) / 1000),
          );
        }
  const times = sampleTimes(
    d,
    600,
    [...boundaries, ...holdBoundaries],
    warnings,
    range,
  );
  let markup = svgMarkup(frameDocument(d, start)),
    i = 0,
    css = "";
  markup = markup.replace(/<g data-name=/g, () => {
    const n = i++,
      s = objects[n],
      properties = index.get(s.id);
    if (!properties || ![...properties.values()].some((k) => k.length))
      return "<g data-name=";
    const id = "ss-motion-" + n;
    const keys = times
      .map((t) => {
        const v = interpolated(s, d.tracks, t);
        return `${fmt(fraction(t) * 100)}%{transform:matrix(${motionMatrix(v).map(fmt).join(",")});opacity:${fmt(v.opacity)}}`;
      })
      .join("");
    css += `@keyframes ${id}{${keys}}.${id}{transform-box:view-box;transform-origin:0 0;animation:${id} ${fmt(duration)}s linear ${infinite ? "infinite" : repeats + " forwards"}}`;
    if (css.length > MAX_SVG_BYTES)
      throw Error("Animated SVG exceeds the 32 MiB vector budget.");
    return '<g class="' + id + '" data-name=';
  });
  const at = markup.indexOf(">") + 1;
  return {
    markup:
      markup.slice(0, at) + "<style>" + css + "</style>" + markup.slice(at),
    warnings,
  };
}

export async function exportPngSequence(
  d: Document,
  onProgress: (n: number, total: number) => void,
  signal?: AbortSignal,
  range?: ExportRange,
) {
  const { start, end, duration } = exportRange(d, range);
  const b = activeBoard(d),
    total = frameCount(duration, d.fps);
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
  const manifest: {
    fps: number;
    duration: number;
    width: number;
    height: number;
    start: number;
    end: number;
    frames: { file: string; time: number; offset: number; duration: number }[];
  } = {
    fps: d.fps,
    duration,
    start,
    end,
    width: Math.max(1, Math.round(b.width)),
    height: Math.max(1, Math.round(b.height)),
    frames: [],
  };
  for (let i = 0; i < total; i++) {
    if (signal?.aborted) throw Error("Export cancelled");
    const offset = i / d.fps,
      time = start + offset,
      frame = await rasterizePng(frameDocument(d, time));
    if (signal?.aborted) throw Error("Export cancelled");
    bytes += frame.size;
    if (bytes > 128_000_000) throw Error("PNG sequence exceeds 128 MB");
    const name = "frame-" + String(i + 1).padStart(5, "0") + ".png";
    files[name] = new Uint8Array(await frame.arrayBuffer());
    manifest.frames.push({
      file: name,
      time,
      offset,
      duration: Math.max(0, Math.min(1 / d.fps, end - time)),
    });
    onProgress(i + 1, total);
  }
  if (signal?.aborted) throw Error("Export cancelled");
  files["animation.json"] = new TextEncoder().encode(
    JSON.stringify(manifest, null, 2),
  );
  const zip = zipSync(files, { level: 0 });
  download(
    d.name + (range ? "-work-frames.zip" : "-frames.zip"),
    new Blob([zip as Uint8Array<ArrayBuffer>], { type: "application/zip" }),
  );
}

/** GIF viewers commonly clamp sub-20ms delays; use <=50 fps and cumulative rounding. */
export function gifTiming(duration: number, fps: number) {
  const rate = Math.min(fps, 50),
    total = frameCount(duration, rate);
  return {
    rate,
    total,
    time: (i: number) => i / rate,
    delay: (i: number) =>
      Math.max(
        2,
        Math.round(Math.min(duration, (i + 1) / rate) * 100) -
          Math.round((i / rate) * 100),
      ),
  };
}
export async function exportGif(
  d: Document,
  loop: boolean,
  onProgress: (n: number, total: number) => void,
  signal?: AbortSignal,
  range?: ExportRange,
) {
  const { start, duration } = exportRange(d, range);
  const { GifEncoder } = await import("./gifEncoder");
  const board = activeBoard(d),
    timing = gifTiming(duration, d.fps);
  if (
    timing.total > 300 ||
    board.width * board.height > 2_000_000 ||
    timing.total * board.width * board.height > 60_000_000
  )
    throw Error(
      "GIF exceeds 300 frames or the 60 million pixel budget. Shorten duration or resolution.",
    );
  const canvas = document.createElement("canvas"),
    encoder = new GifEncoder(
      Math.max(1, Math.round(board.width)),
      Math.max(1, Math.round(board.height)),
      effectiveRepeats(d.repeatCount, loop),
    );
  for (let i = 0; i < timing.total; i++) {
    if (signal?.aborted) throw Error("Export cancelled");
    await rasterizeCanvas(frameDocument(d, start + timing.time(i)), canvas);
    if (signal?.aborted) throw Error("Export cancelled");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error("GIF rasterizer unavailable");
    encoder.addFrame(
      ctx.getImageData(0, 0, canvas.width, canvas.height).data,
      timing.delay(i),
    );
    onProgress(i + 1, timing.total);
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
  if (signal?.aborted) throw Error("Export cancelled");
  download(
    d.name + (range ? "-work-animated.gif" : "-animated.gif"),
    encoder.finish(),
  );
}
