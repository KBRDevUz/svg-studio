import type { Keyframe, Track, AnimatedProperty } from "./model";
import { ease } from "./easing";

/** Frame zero and the exact endpoint are always legal, including fractional FPS. */
export function snapTime(time: number, fps: number, duration: number) {
  if (!Number.isFinite(time) || time <= 0) return 0;
  if (time >= duration) return duration;
  return Math.min(duration, Math.round(time * fps) / fps);
}
export function frameCount(duration: number, fps: number) {
  return Math.max(1, Math.ceil(duration * fps - 1e-9));
}
export function stepTime(
  time: number,
  delta: number,
  fps: number,
  duration: number,
) {
  const index =
    delta < 0 ? Math.ceil(time * fps - 1e-8) : Math.floor(time * fps + 1e-8);
  return Math.max(0, Math.min(duration, (index + delta) / fps));
}
export function normalizeKeys(keys: readonly Keyframe[]): Keyframe[] {
  const unique = new Map<number, Keyframe>();
  for (const key of keys)
    if (Number.isFinite(key.time) && Number.isFinite(key.value))
      unique.set(key.time, key);
  return [...unique.values()].sort((a, b) => a.time - b.time);
}
export function sampleKeys(
  keys: readonly Keyframe[],
  time: number,
): number | undefined {
  if (!keys.length) return undefined;
  if (!Number.isFinite(time) || time <= keys[0].time) return keys[0].value;
  if (time >= keys[keys.length - 1].time) return keys[keys.length - 1].value;
  let lo = 0,
    hi = keys.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (keys[mid].time <= time) lo = mid;
    else hi = mid;
  }
  const a = keys[lo],
    b = keys[hi];
  return (
    a.value +
    (b.value - a.value) *
      ease((time - a.time) / (b.time - a.time), a.easing, a.bezier)
  );
}
const cache = new WeakMap<
  Track[],
  Map<string, Map<AnimatedProperty, Keyframe[]>>
>();
/** Documents update tracks immutably; compile them once, not once per shape per frame. */
export function animationIndex(tracks: Track[]) {
  let index = cache.get(tracks);
  if (!index) {
    index = new Map();
    const merged = new Map<string, Map<AnimatedProperty, Keyframe[]>>();
    for (const track of tracks) {
      const properties =
        merged.get(track.objectId) ?? new Map<AnimatedProperty, Keyframe[]>();
      merged.set(track.objectId, properties);
      const keys = properties.get(track.property) ?? [];
      for (const k of track.keys) keys.push(k);
      properties.set(track.property, keys);
    }
    for (const [id, props] of merged) {
      const result = new Map<AnimatedProperty, Keyframe[]>();
      for (const [property, keys] of props)
        result.set(property, normalizeKeys(keys));
      index.set(id, result);
    }
    cache.set(tracks, index);
  }
  return index;
}
export function clampAnimatedValue(property: AnimatedProperty, value: number) {
  if (!Number.isFinite(value)) return undefined;
  if (property === "opacity") return Math.min(1, Math.max(0, value));
  const min = ["w", "h", "fontSize"].includes(property)
    ? 1
    : ["radius", "strokeWidth"].includes(property)
      ? 0
      : -1e7;
  return Math.min(1e7, Math.max(min, value));
}

/** Total cycles; 0 means unbounded. Explicit non-looping export always plays once. */
export function effectiveRepeats(
  saved: number | undefined,
  loop?: boolean,
): number {
  if (loop === false) return 1;
  if (loop === true && saved === 1) return 0;
  return saved ?? 0;
}
export type PlaybackDirection = "forward" | "reverse" | "pingpong";
export function playbackSample(
  initial: number,
  elapsed: number,
  start: number,
  end: number,
  fps: number,
  direction: PlaybackDirection,
  repeats: number,
): { time: number; done: boolean; cycle: number } {
  const span = end - start;
  if (!(span > 0) || !(fps > 0)) return { time: start, done: true, cycle: 0 };
  const at = Math.max(start, Math.min(end, initial)),
    reverse = direction === "reverse";
  const period = direction === "pingpong" ? span * 2 : span;
  const offset = reverse ? end - at : at - start;
  const travel = Math.max(0, elapsed) + offset;
  if (repeats > 0 && travel >= period * repeats)
    return {
      time: direction === "forward" ? end : start,
      done: true,
      cycle: repeats,
    };
  const cycle = Math.floor(travel / period);
  const phase = travel % period;
  const backwards = reverse || (direction === "pingpong" && phase > span);
  const raw =
    direction === "pingpong"
      ? start + (phase <= span ? phase : 2 * span - phase)
      : reverse
        ? end - phase
        : start + phase;
  const eps = 1e-8;
  const time =
    raw >= end - eps
      ? end
      : raw <= start + eps
        ? start
        : Math.max(
            start,
            Math.min(
              end,
              start +
                (backwards
                  ? Math.ceil((raw - start) * fps - eps)
                  : Math.floor((raw - start) * fps + eps)) /
                  fps,
            ),
          );
  return { time, done: false, cycle: cycle + 1 };
}
