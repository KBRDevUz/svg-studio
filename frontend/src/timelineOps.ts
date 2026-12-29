import type { Track, Shape } from "./model";
import { normalizeKeys, snapTime, clampAnimatedValue } from "./timelineMath";
import { reverseEasing } from "./easing";
export function trackSpan(tracks: readonly Track[]) {
  let start = Infinity,
    end = -Infinity,
    count = 0;
  for (const t of tracks)
    for (const k of t.keys) {
      start = Math.min(start, k.time);
      end = Math.max(end, k.time);
      count++;
    }
  return count ? { start, end, count } : null;
}
/** Scale/shift/reverse a shared time span in one undo step. Reject quantization collisions. */
export function retimeTracks(
  tracks: readonly Track[],
  start: number,
  end: number,
  fps: number,
  duration: number,
  reverse: boolean,
): Track[] {
  const span = trackSpan(tracks);
  if (!span) return [...tracks];
  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    end < start ||
    end > duration
  )
    throw Error("Target range must be inside the project duration");
  const length = span.end - span.start;
  if (length > 0 && end === start)
    throw Error("Target range must have a positive length");
  return tracks.map((t) => {
    const sorted = normalizeKeys(t.keys);
    const keys = sorted
      .map((k, i) => {
        let normalized = length ? (k.time - span.start) / length : 0;
        if (reverse && length) normalized = 1 - normalized;
        const time = snapTime(
          start + normalized * (end - start),
          fps,
          duration,
        );
        const timing =
          reverse && i > 0
            ? reverseEasing(sorted[i - 1].easing, sorted[i - 1].bezier)
            : reverse
              ? { easing: "linear" as const, bezier: undefined }
              : { easing: k.easing, bezier: k.bezier };
        return { ...k, ...timing, time };
      })
      .sort((a, b) => a.time - b.time);
    if (new Set(keys.map((k) => k.time)).size !== keys.length)
      throw Error(
        "Some keys would land on the same frame. Increase duration or FPS.",
      );
    return { ...t, keys };
  });
}

// Copy animation with an object's translated position, preserving key times and curves.
export function cloneAnimationTracks(
  tracks: readonly Track[],
  original: readonly Shape[],
  copies: readonly Shape[],
): Track[] {
  const map = new Map(
    original.map((s, i) => [s.id, { source: s, target: copies[i] }]),
  );
  return tracks.flatMap((t) => {
    const item = map.get(t.objectId);
    if (!item?.target) return [];
    const delta =
      t.property === "x"
        ? item.target.x - item.source.x
        : t.property === "y"
          ? item.target.y - item.source.y
          : 0;
    return [
      {
        ...t,
        objectId: item.target.id,
        keys: t.keys.map((k) => ({
          ...k,
          value: clampAnimatedValue(t.property, k.value + delta) ?? k.value,
          bezier: k.bezier ? ([...k.bezier] as typeof k.bezier) : undefined,
        })),
      },
    ];
  });
}
