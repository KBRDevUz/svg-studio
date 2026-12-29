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

export type KeyAddress = {
  objectId: string;
  property: Track["property"];
  time: number;
};
export type KeyGroupAction =
  | "shift"
  | "duplicate"
  | "delete"
  | "hold"
  | "linear"
  | "ease-in-out";
export function editKeyGroup(
  tracks: readonly Track[],
  addresses: readonly KeyAddress[],
  action: KeyGroupAction,
  delta: number,
  fps: number,
  duration: number,
): Track[] {
  const selected = new Set(
    addresses.map((k) => JSON.stringify([k.objectId, k.property, k.time])),
  );
  if (!selected.size) return [...tracks];
  if (!Number.isFinite(delta)) throw Error("Invalid key offset");
  return tracks.flatMap((t) => {
    const has = (time: number) =>
      selected.has(JSON.stringify([t.objectId, t.property, time]));
    if (!t.keys.some((k) => has(k.time))) return [t];
    const keep = t.keys.filter((k) => !has(k.time) || action === "duplicate");
    if (action === "delete") return keep.length ? [{ ...t, keys: keep }] : [];
    const moved = t.keys
      .filter((k) => has(k.time))
      .map((k) => {
        if (action === "shift" || action === "duplicate") {
          const raw = k.time + delta;
          if (raw < -1e-8 || raw > duration + 1e-8)
            throw Error("Keyframes would leave the timeline");
          return { ...k, time: snapTime(raw, fps, duration) };
        }
        return { ...k, easing: action, bezier: undefined };
      });
    const keys = [...keep, ...moved].sort((a, b) => a.time - b.time);
    if (new Set(keys.map((k) => k.time)).size !== keys.length)
      throw Error("Keyframe collision; choose another offset");
    return [{ ...t, keys }];
  });
}

export type KeyClip = {
  objectId: string;
  property: Track["property"];
  keys: Track["keys"];
}[];
export function copyKeyGroup(
  tracks: readonly Track[],
  addresses: readonly KeyAddress[],
): KeyClip {
  const selected = new Set(
    addresses.map((k) => JSON.stringify([k.objectId, k.property, k.time])),
  );
  const pairs = tracks.flatMap((t) => {
    const keys = normalizeKeys(t.keys).filter((k) =>
      selected.has(JSON.stringify([t.objectId, t.property, k.time])),
    );
    return keys.length
      ? [{ objectId: t.objectId, property: t.property, keys }]
      : [];
  });
  const start = trackSpan(pairs)?.start;
  if (start === undefined) return [];
  return pairs.map((t) => ({
    ...t,
    keys: t.keys.map((k) => ({
      ...k,
      time: k.time - start,
      bezier: k.bezier ? ([...k.bezier] as typeof k.bezier) : undefined,
    })),
  }));
}
/** Paste relative to playhead. A single-source clip can be remapped to one or more selected objects.
 * Abort the whole transaction for collisions, locked targets, or out-of-range keys. */
export function pasteKeyGroup(
  tracks: readonly Track[],
  clip: KeyClip,
  objects: readonly Shape[],
  at: number,
  fps: number,
  duration: number,
  targets?: readonly string[],
): { tracks: Track[]; addresses: KeyAddress[] } {
  if (!clip.length || !Number.isFinite(at) || at < 0 || at > duration)
    throw Error("Select a valid key clipboard and playhead");
  const sources = new Set(clip.map((t) => t.objectId));
  if (targets?.length && sources.size !== 1)
    throw Error(
      "Only a single-layer clipboard can be mapped to selected layers",
    );
  const allowed = new Map(objects.map((s) => [s.id, s]));
  const next = tracks.map((t) => ({ ...t, keys: [...t.keys] })),
    index = new Map(
      next.map((t, i) => [JSON.stringify([t.objectId, t.property]), i]),
    );
  const addresses: KeyAddress[] = [];
  for (const t of clip)
    for (const objectId of targets?.length
      ? [...new Set(targets)]
      : [t.objectId]) {
      const object = allowed.get(objectId);
      if (!object || object.locked)
        throw Error("Clipboard target missing or locked");
      const id = JSON.stringify([objectId, t.property]);
      let i = index.get(id);
      if (i === undefined) {
        i = next.length;
        index.set(id, i);
        next.push({ objectId, property: t.property, keys: [] });
      }
      const keys = next[i].keys;
      for (const k of t.keys) {
        const raw = at + k.time;
        if (raw < -1e-8 || raw > duration + 1e-8)
          throw Error("Clipboard keys would leave the timeline");
        const time = snapTime(raw, fps, duration);
        if (keys.some((k) => k.time === time))
          throw Error("Keyframe collision; choose a different playhead");
        keys.push({
          ...k,
          time,
          bezier: k.bezier ? ([...k.bezier] as typeof k.bezier) : undefined,
        });
        addresses.push({ objectId, property: t.property, time });
      }
      keys.sort((a, b) => a.time - b.time);
      if (keys.length > 10000) throw Error("Track keyframe limit exceeded");
    }
  return { tracks: next, addresses };
}

/** A global ripple edit changes all artboards, markers and the work area together.
 * The interval is half-open: deleting [at,end) does not delete the boundary key at end.
 * Preserve sub-frame timing (for imported GIFs) instead of quantizing every key.
 * This is structural timing, not a curve splice: surrounding interpolation can change.
 */
export function rippleTimeline(
  doc: import("./model").Document,
  at: number,
  seconds: number,
  operation: "insert" | "remove",
): {
  document: import("./model").Document;
  removedKeys: number;
  removedMarkers: number;
} {
  const eps = 1e-8;
  if (
    !Number.isFinite(at) ||
    !Number.isFinite(seconds) ||
    at < 0 ||
    at > doc.duration ||
    seconds <= eps
  )
    throw Error("Choose a valid time range");
  const end = at + seconds;
  if (operation === "remove" && end > doc.duration + eps)
    throw Error("Removal extends beyond the project");
  const delta = operation === "insert" ? seconds : -seconds;
  const duration = doc.duration + delta;
  if (duration < 0.01 - eps || duration > 3600 + eps)
    throw Error("Resulting duration must be between 0.01s and 3600s");
  const newDuration = Math.min(3600, Math.max(0.01, duration));
  const clean = (t: number) => Math.max(0, Math.min(newDuration, t));
  const deleted = (t: number) =>
    operation === "remove" && t >= at - eps && t < end - eps;
  const shifted = (t: number) =>
    clean(t >= (operation === "insert" ? at : end) - eps ? t + delta : t);
  const boundary = (t: number) => {
    if (operation === "remove" && deleted(t)) return clean(at);
    return shifted(t);
  };
  let removedKeys = 0,
    removedMarkers = 0;
  const tracks = doc.tracks.flatMap((t) => {
    const keys = t.keys
      .filter((k) => {
        if (!deleted(k.time)) return true;
        removedKeys++;
        return false;
      })
      .map((k) => ({ ...k, time: shifted(k.time) }))
      .sort((a, b) => a.time - b.time);
    if (keys.some((k, i) => i > 0 && Math.abs(k.time - keys[i - 1].time) < eps))
      throw Error("Ripple edit would collide with another keyframe");
    return keys.length ? [{ ...t, keys }] : [];
  });
  const markers = doc.markers
    ?.filter((m) => {
      if (!deleted(m.time)) return true;
      removedMarkers++;
      return false;
    })
    .map((m) => ({ ...m, time: shifted(m.time) }));
  let workArea: typeof doc.workArea;
  if (doc.workArea) {
    const start = boundary(doc.workArea[0]),
      finish = boundary(doc.workArea[1]);
    if (finish > start + eps) workArea = [start, finish];
  }
  return {
    document: { ...doc, duration: newDuration, tracks, markers, workArea },
    removedKeys,
    removedMarkers,
  };
}
