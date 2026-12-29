import type { Document } from "./model";
import { validColor } from "./model";
import { rasterizeCanvas } from "./format";
import { frameDocument } from "./animationExport";
import { frameCount } from "./timelineMath";
import { muxMp4, muxWebm, type VideoSample } from "./videoMux";
export type VideoFormat = "webm" | "mp4";
export type VideoOptions = {
  format: VideoFormat;
  width: number;
  height: number;
  fps: number;
  bitrate: number;
  start: number;
  end: number;
  matte: string;
};
export const VIDEO_LIMITS = {
  frames: 1800,
  pixels: 1_800_000_000,
  framePixels: 8_400_000,
  bytes: 128 * 1024 * 1024,
};
export type ScheduledFrame = {
  time: number;
  timestamp: number;
  duration: number;
};

/** Calculate each boundary independently to avoid accumulated floating-point
 * drift at fractional rates (e.g. 29.97 fps). Last frame uses remaining duration. */
export function videoSchedule(
  start: number,
  end: number,
  fps: number,
): ScheduledFrame[] {
  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    end <= start ||
    !Number.isFinite(fps) ||
    fps < 1 ||
    fps > 120
  )
    throw Error("Invalid frame range or FPS");
  const duration = end - start,
    totalUs = Math.round(duration * 1_000_000),
    count = frameCount(duration, fps);
  if (totalUs < 1 || count > VIDEO_LIMITS.frames)
    throw Error("Video exceeds the 1,800-frame limit or range is too short");
  const out: ScheduledFrame[] = [];
  for (let i = 0; i < count; i++) {
    const timestamp = Math.round((i * 1_000_000) / fps),
      next = Math.min(totalUs, Math.round(((i + 1) * 1_000_000) / fps));
    if (timestamp >= totalUs) break;
    out.push({
      time: Math.min(end, start + i / fps),
      timestamp,
      duration: next - timestamp,
    });
  }
  return out;
}
export function validateVideoOptions(doc: Document, o: VideoOptions) {
  if (o.format !== "webm" && o.format !== "mp4")
    throw Error("Invalid video format");
  if (
    !Number.isInteger(o.width) ||
    !Number.isInteger(o.height) ||
    o.width < 2 ||
    o.height < 2 ||
    o.width > 4096 ||
    o.height > 4096 ||
    o.width % 2 ||
    o.height % 2 ||
    o.width * o.height > VIDEO_LIMITS.framePixels
  )
    throw Error(
      "Video dimensions must be even integers, at most 4096 px and 8.4 megapixels",
    );
  if (
    !Number.isFinite(o.bitrate) ||
    o.bitrate < 100_000 ||
    o.bitrate > 50_000_000
  )
    throw Error("Bitrate must be between 0.1 and 50 Mbps");
  if (o.end > doc.duration || !validColor(o.matte) || o.matte === "none")
    throw Error("Video range or background color is invalid");
  const schedule = videoSchedule(o.start, o.end, o.fps);
  if (schedule.length * o.width * o.height > VIDEO_LIMITS.pixels)
    throw Error(
      "Video exceeds the total render pixel budget. Reduce resolution, FPS or range.",
    );
  return schedule;
}
type AvcConfig = VideoEncoderConfig & { avc?: { format: "avc" } };
export async function videoConfig(o: VideoOptions): Promise<AvcConfig> {
  if (typeof VideoEncoder === "undefined" || typeof VideoFrame === "undefined")
    throw Error(
      "WebCodecs video encoding is unavailable in this runtime. Use SVG, PNG sequence or GIF.",
    );
  // VP9 first for efficient WebM, VP8 as a broadly available fallback. MP4
  // is offered only if the system exposes actual H.264 encoding.
  const codecs =
    o.format === "webm"
      ? ["vp09.00.40.08", "vp8"]
      : ["avc1.420033", "avc1.420028", "avc1.42001f", "avc1.640033"];
  for (const codec of codecs) {
    const config: AvcConfig = {
      codec,
      width: o.width,
      height: o.height,
      bitrate: o.bitrate,
      framerate: o.fps,
      latencyMode: "realtime",
      hardwareAcceleration: "no-preference",
      alpha: "discard",
      ...(o.format === "mp4" ? { avc: { format: "avc" as const } } : {}),
    };
    try {
      const support = await VideoEncoder.isConfigSupported(config);
      if (support.supported) return config;
    } catch {
      /* Try the next actual codec, not another file format. */
    }
  }
  throw Error(
    o.format === "mp4"
      ? "H.264 encoding is not available for these settings in this runtime. Try a supported resolution or select WebM."
      : "No VP8/VP9 encoder supports these settings.",
  );
}
function cancelled(signal?: AbortSignal) {
  if (signal?.aborted) throw Error("Export cancelled");
}
const pause = (ms = 0) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));
function copyDescription(
  source: AllowSharedBufferSource,
): Uint8Array<ArrayBuffer> {
  if (ArrayBuffer.isView(source))
    return new Uint8Array(
      new Uint8Array(source.buffer, source.byteOffset, source.byteLength),
    );
  return new Uint8Array(new Uint8Array(source));
}
export async function renderVideo(
  doc: Document,
  o: VideoOptions,
  onProgress: (n: number, total: number) => void,
  signal?: AbortSignal,
): Promise<{ blob: Blob; codec: string; frames: number }> {
  const schedule = validateVideoOptions(doc, o);
  cancelled(signal);
  const config = await videoConfig(o);
  cancelled(signal);
  const received = new Map<number, VideoSample>(),
    expected = new Map(schedule.map((frame) => [frame.timestamp, frame]));
  let description: Uint8Array<ArrayBuffer> | undefined,
    bytes = 0,
    previous = -1,
    failure: Error | undefined;
  const encoder = new VideoEncoder({
    output(chunk, metadata) {
      try {
        const frame = expected.get(chunk.timestamp);
        if (
          !frame ||
          received.has(chunk.timestamp) ||
          chunk.timestamp <= previous
        )
          throw Error(
            "Encoder returned missing, duplicate or reordered timestamps; cannot mux a reliable video",
          );
        previous = chunk.timestamp;
        bytes += chunk.byteLength;
        if (bytes > VIDEO_LIMITS.bytes)
          throw Error("Video exceeds the 128 MiB encoded budget");
        if (metadata?.decoderConfig?.description) {
          const next = copyDescription(metadata.decoderConfig.description);
          if (
            description &&
            (description.length !== next.length ||
              description.some((v, i) => v !== next[i]))
          )
            throw Error("Encoder configuration changed mid-stream");
          description = next;
        }
        const data = new Uint8Array(chunk.byteLength);
        chunk.copyTo(data);
        received.set(chunk.timestamp, {
          timestamp: frame.timestamp,
          duration: frame.duration,
          key: chunk.type === "key",
          data,
        });
      } catch (e) {
        failure = e instanceof Error ? e : Error(String(e));
      }
    },
    error(error) {
      failure = error instanceof Error ? error : Error(String(error));
    },
  });
  const abort = () => {
    try {
      if (encoder.state !== "closed") encoder.close();
    } catch {
      /* closed by encoder */
    }
  };
  signal?.addEventListener("abort", abort, { once: true });
  try {
    encoder.configure(config);
    const canvas = document.createElement("canvas");
    let lastKey = -Infinity;
    for (let i = 0; i < schedule.length; i++) {
      cancelled(signal);
      if (failure) throw failure;
      const frame = schedule[i];
      await rasterizeCanvas(frameDocument(doc, frame.time), canvas, {
        width: o.width,
        height: o.height,
        matte: o.matte,
      });
      cancelled(signal);
      if (failure) throw failure;
      // Bound encoder in-flight frames to avoid retaining an entire project in GPU memory.
      const began = performance.now();
      while (encoder.encodeQueueSize >= 8) {
        cancelled(signal);
        if (failure) throw failure;
        if (performance.now() - began > 15_000)
          throw Error("Video encoder stopped draining frames");
        await pause(8);
      }
      const videoFrame = new VideoFrame(canvas, {
        timestamp: frame.timestamp,
        duration: frame.duration,
      });
      try {
        const keyFrame = frame.timestamp - lastKey >= 2_000_000;
        encoder.encode(videoFrame, { keyFrame });
        if (keyFrame) lastKey = frame.timestamp;
      } finally {
        videoFrame.close();
      }
      onProgress(i + 1, schedule.length);
      await pause();
    }
    cancelled(signal);
    if (failure) throw failure;
    let watchdog: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        encoder.flush(),
        new Promise<never>((_, reject) => {
          watchdog = setTimeout(
            () => reject(Error("Video encoder timed out while finalizing")),
            30_000,
          );
        }),
      ]);
    } finally {
      clearTimeout(watchdog);
    }
    cancelled(signal);
    if (failure) throw failure;
    const samples = schedule.map((f) => received.get(f.timestamp));
    if (samples.some((s) => !s))
      throw Error("Encoder dropped one or more project frames");
    const track = {
      width: o.width,
      height: o.height,
      codec: config.codec,
      description,
      samples: samples as VideoSample[],
    };
    return {
      blob: o.format === "mp4" ? muxMp4(track) : muxWebm(track),
      codec: config.codec,
      frames: samples.length,
    };
  } catch (error) {
    cancelled(signal);
    throw failure ?? error;
  } finally {
    signal?.removeEventListener("abort", abort);
    if (encoder.state !== "closed") encoder.close();
  }
}
