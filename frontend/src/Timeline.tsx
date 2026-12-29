import { CurveEditor, RetimeEditor } from "./MotionEditors";
import { studioPrompt, studioConfirm } from "./studioDialogs";
import { StudioSelect } from "./StudioControls";
import { useEffect, useState, useRef, type PointerEvent } from "react";
import {
  Play,
  X,
  Pause,
  SkipBack,
  Repeat2,
  Diamond,
  ChevronDown,
  ChevronUp,
  Trash2,
  Flag,
  Copy,
  Minus,
  Plus,
  StepBack,
  StepForward,
  Spline,
  ArrowLeftRight,
} from "lucide-react";
import {
  Document,
  Track,
  Keyframe,
  AnimatedProperty,
  activeBoard,
  clamp,
  uid,
} from "./model";
import {
  editKeyGroup,
  rippleTimeline,
  copyKeyGroup,
  pasteKeyGroup,
  type KeyClip,
  type KeyAddress,
  type KeyGroupAction,
} from "./timelineOps";
import {
  snapTime,
  stepTime,
  clampAnimatedValue,
  playbackSample,
  effectiveRepeats,
} from "./timelineMath";
import { easings, Easing, presets, Bezier } from "./easing";
type Props = {
  doc: Document;
  time: number;
  setTime: (n: number) => void;
  playing: boolean;
  setPlaying: (b: boolean) => void;
  open: boolean;
  close?: () => void;
  setOpen: (b: boolean) => void;
  loop: boolean;
  setLoop: (b: boolean) => void;
  setRepeatCount?: (count: number) => void;
  select: (ids: string[]) => void;
  removeKey: (t: Track, time: number) => void;
  setDuration: (seconds: number) => void;
  autoKey: boolean;
  setAutoKey: (value: boolean) => void;
  setFps: (fps: number) => void;
  editKey: (t: Track, old: number, key: Keyframe) => void;
  setMarkers: (m: NonNullable<Document["markers"]>) => void;
  replaceTracks: (old: Track[], next: Track[]) => void;
  setWorkArea: (range: Document["workArea"]) => void;
  setTracks?: (tracks: Track[]) => void;
  setTimingDocument?: (next: Document, original: Document) => boolean;
  selectedObjects?: string[];
};
export function Timeline({
  doc,
  time,
  setTime,
  playing,
  setPlaying,
  open,
  close,
  setOpen,
  loop,
  setLoop,
  setRepeatCount,
  select,
  removeKey,
  setDuration,
  autoKey,
  setAutoKey,
  setFps,
  editKey,
  setMarkers,
  replaceTracks,
  setWorkArea,
  setTracks,
  setTimingDocument,
  selectedObjects = [],
}: Props) {
  const [zoom, setZoom] = useState(1),
    [chosen, setChosen] = useState<{
      id: string;
      property: AnimatedProperty;
      time: number;
    } | null>(null),
    [draft, setDraft] = useState<Keyframe | null>(null),
    [speed, setSpeed] = useState(1),
    [direction, setDirection] = useState<"forward" | "reverse" | "pingpong">(
      "forward",
    ),
    [durationDraft, setDurationDraft] = useState(String(doc.duration)),
    [drag, setDrag] = useState<{
      track: Track;
      key: Keyframe;
      time: number;
      startX: number;
    } | null>(null);
  const dragRef = useRef(drag);
  const [repeatDraft, setRepeatDraft] = useState(String(doc.repeatCount ?? 0));
  useEffect(
    () => setRepeatDraft(String(doc.repeatCount ?? 0)),
    [doc.repeatCount],
  );
  const [keyClipboard, setKeyClipboard] = useState<KeyClip>([]);
  const [multi, setMulti] = useState<KeyAddress[]>([]);
  const [filter, setFilter] = useState("");
  const [onlySelected, setOnlySelected] = useState(false);
  const [batchOffset, setBatchOffset] = useState(1);
  const [batchError, setBatchError] = useState("");
  const [rippleFrames, setRippleFrames] = useState(12);
  const [rippleBusy, setRippleBusy] = useState(false);

  const [curveOpen, setCurveOpen] = useState(false),
    [retimeOpen, setRetimeOpen] = useState(false);
  const [focusTrack, setFocusTrack] = useState<{
    id: string;
    property: AnimatedProperty;
  } | null>(null);
  useEffect(() => {
    setChosen(null);
    setMulti([]);
    setKeyClipboard([]);
    setFocusTrack(null);
    setCurveOpen(false);
    setRetimeOpen(false);
  }, [doc.id, doc.activeBoard]);

  const range = doc.workArea;
  const start = range ? clamp(range[0], 0, doc.duration) : 0;
  const end = range ? clamp(range[1], start, doc.duration) : doc.duration;
  const rangeStart = end > start ? start : 0,
    rangeEnd = end > start ? end : doc.duration;
  useEffect(() => setDurationDraft(String(doc.duration)), [doc.duration]);
  const currentTrack = doc.tracks.find(
      (t) =>
        chosen && t.objectId === chosen.id && t.property === chosen.property,
    ),
    currentKey = currentTrack?.keys.find((k) => k.time === chosen?.time);
  const clock = useRef(time);
  clock.current = time;
  useEffect(() => {
    if (!playing) return;
    let id = 0,
      lastShown = -1;
    const begin = performance.now();
    const initial =
      clock.current > rangeEnd ||
      clock.current < rangeStart ||
      (direction === "reverse"
        ? clock.current <= rangeStart
        : clock.current >= rangeEnd)
        ? direction === "reverse"
          ? rangeEnd
          : rangeStart
        : clock.current;
    function frame(now: number) {
      const sample = playbackSample(
        initial,
        ((now - begin) / 1000) * speed,
        rangeStart,
        rangeEnd,
        doc.fps,
        direction,
        effectiveRepeats(doc.repeatCount, loop),
      );
      const shown = sample.time;
      if (sample.done) {
        setTime(shown);
        setPlaying(false);
        return;
      }
      if (shown !== lastShown) {
        setTime(shown);
        lastShown = shown;
      }
      id = requestAnimationFrame(frame);
    }
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [
    playing,
    doc.duration,
    doc.fps,
    doc.repeatCount,
    loop,
    speed,
    direction,
    rangeStart,
    rangeEnd,
  ]);
  useEffect(() => {
    if (currentKey) setDraft({ ...currentKey });
    else setDraft(null);
  }, [currentKey]);
  const objects = activeBoard(doc).objects,
    names = new Map(objects.map((s) => [s.id, s.name])),
    tracks = doc.tracks.filter(
      (t) =>
        names.has(t.objectId) &&
        t.keys.length &&
        (!onlySelected || selectedObjects.includes(t.objectId)) &&
        (!filter ||
          (names.get(t.objectId) + " " + t.property)
            .toLowerCase()
            .includes(filter.toLowerCase())),
    ),
    markers = doc.markers ?? [];
  const focused = tracks.find(
    (t) => focusTrack?.id === t.objectId && focusTrack.property === t.property,
  );
  const nextCurve = currentTrack?.keys
    .filter((k) => currentKey && k.time > currentKey.time)
    .sort((a, b) => a.time - b.time)[0];
  function seek(n: number, exact = false) {
    setPlaying(false);
    setTime(
      exact ? clamp(n, 0, doc.duration) : snapTime(n, doc.fps, doc.duration),
    );
  }
  function pick(t: Track, k: Keyframe) {
    setFocusTrack({ id: t.objectId, property: t.property });
    setChosen({ id: t.objectId, property: t.property, time: k.time });
    seek(k.time, true);
    select([t.objectId]);
  }
  const inGroup = (t: Track, k: Keyframe) =>
    multi.some(
      (x) =>
        x.objectId === t.objectId &&
        x.property === t.property &&
        x.time === k.time,
    );
  function toggleKey(t: Track, k: Keyframe) {
    const addr = { objectId: t.objectId, property: t.property, time: k.time };
    setMulti((old) =>
      old.some(
        (x) =>
          x.objectId === addr.objectId &&
          x.property === addr.property &&
          x.time === addr.time,
      )
        ? old.filter(
            (x) =>
              x.objectId !== addr.objectId ||
              x.property !== addr.property ||
              x.time !== addr.time,
          )
        : [...old, addr],
    );
  }
  function captureKeys() {
    const addresses = multi.length
      ? multi
      : chosen
        ? [
            {
              objectId: chosen.id,
              property: chosen.property,
              time: chosen.time,
            },
          ]
        : [];
    const clip = copyKeyGroup(doc.tracks, addresses);
    if (!clip.length) {
      setBatchError("Select one or more keyframes");
      return;
    }
    setKeyClipboard(clip);
    setBatchError("");
  }
  function pasteKeys(remap: boolean) {
    if (!setTracks) return;
    try {
      const result = pasteKeyGroup(
        doc.tracks,
        keyClipboard,
        objects,
        time,
        doc.fps,
        doc.duration,
        remap ? selectedObjects : undefined,
      );
      setPlaying(false);
      setTracks(result.tracks);
      setMulti(result.addresses);
      setChosen(null);
      setBatchError("");
    } catch (e) {
      setBatchError(String(e));
    }
  }
  function batch(action: KeyGroupAction) {
    if (!setTracks) return;
    try {
      if (multi.some((a) => objects.find((s) => s.id === a.objectId)?.locked))
        throw Error("Unlock selected layers before changing keyframes");
      const next = editKeyGroup(
        doc.tracks,
        multi,
        action,
        batchOffset / doc.fps,
        doc.fps,
        doc.duration,
      );
      setPlaying(false);
      setTracks(next);
      setMulti([]);
      setChosen(null);
      setBatchError("");
    } catch (e) {
      setBatchError(String(e));
    }
  }
  function keyDestination(t: Track, old: number, next: number) {
    if (objects.find((s) => s.id === t.objectId)?.locked) {
      setBatchError("Unlock the layer before changing keyframes.");
      return false;
    }
    if (t.keys.some((k) => k.time !== old && Math.abs(k.time - next) < 1e-8)) {
      setBatchError(
        "Another keyframe already occupies this time. Move it first.",
      );
      return false;
    }
    setBatchError("");
    return true;
  }
  async function ripple(operation: "insert" | "remove") {
    if (!setTimingDocument || rippleBusy) return;
    try {
      if (
        operation === "insert" &&
        (!Number.isSafeInteger(rippleFrames) || rippleFrames < 1)
      )
        throw Error("Enter a positive number of frames");
      if (operation === "remove" && !doc.workArea)
        throw Error("Set a work area first");
      const at = operation === "insert" ? time : rangeStart;
      const length =
        operation === "insert" ? rippleFrames / doc.fps : rangeEnd - rangeStart;
      const result = rippleTimeline(doc, at, length, operation);
      setPlaying(false);
      setRippleBusy(true);
      if (
        !(await studioConfirm(
          operation === "insert"
            ? `Insert ${length.toFixed(3)}s at the playhead? Keys and markers on all artboards, including locked layers, move together. This can change interpolation and is undoable.`
            : `Remove the work area (${length.toFixed(3)}s), deleting ${result.removedKeys} keyframes and ${result.removedMarkers} markers on all artboards, including locked layers? Later keys move left. This can change interpolation and is undoable.`,
        ))
      )
        return;
      if (!setTimingDocument(result.document, doc))
        throw Error("Document changed. Repeat the time edit.");
      setMulti([]);
      setChosen(null);
      setTime(Math.min(at, result.document.duration));
      setBatchError("");
    } catch (e) {
      setBatchError(String(e));
    } finally {
      setRippleBusy(false);
    }
  }
  function saveKey() {
    if (!draft || !currentTrack || !currentKey) return;
    const value = clampAnimatedValue(currentTrack.property, draft.value);
    if (value === undefined) return;
    const next = {
      ...draft,
      value,
      time:
        draft.time === currentKey.time
          ? currentKey.time
          : snapTime(draft.time, doc.fps, doc.duration),
    };
    if (!keyDestination(currentTrack, currentKey.time, next.time)) return;
    editKey(currentTrack, currentKey.time, next);
    setChosen({
      id: currentTrack.objectId,
      property: currentTrack.property,
      time: next.time,
    });
    seek(next.time, true);
  }
  function pointerTime(
    e: PointerEvent<HTMLElement>,
    element = e.currentTarget,
  ) {
    const rect = element.getBoundingClientRect();
    return snapTime(
      ((e.clientX - rect.left) / rect.width) * doc.duration,
      doc.fps,
      doc.duration,
    );
  }
  function moveKey(t: Track, k: Keyframe, nextTime: number) {
    if (!keyDestination(t, k.time, nextTime)) return;
    editKey(t, k.time, { ...k, time: nextTime });
    setChosen({ id: t.objectId, property: t.property, time: nextTime });
    select([t.objectId]);
    seek(nextTime);
  }
  function commitDuration() {
    const v = Number(durationDraft);
    setDurationDraft(String(doc.duration));
    if (Number.isFinite(v) && v > 0 && v !== doc.duration)
      setDuration(clamp(v, 0.01, 3600));
  }
  const allTimes = [
    ...new Set(tracks.flatMap((t) => t.keys.map((k) => k.time))),
  ].sort((a, b) => a - b);
  const prevKey = allTimes.findLast((v) => v < time - 1e-8),
    nextKey = allTimes.find((v) => v > time + 1e-8);
  const tickCount = Math.min(80, 6 * Math.ceil(zoom));
  return (
    <section className={"timeline " + (!open ? "collapsed" : "")}>
      <div className="timeline-toolbar">
        <button
          className="plain timeline-title"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? <ChevronDown size={15} /> : <ChevronUp size={15} />} Timeline
        </button>
        {close && (
          <button title="Close Timeline panel" onClick={close}>
            <X size={14} />
          </button>
        )}
        <span className="timeline-divider" />
        <button title="Go to start" onClick={() => seek(0)}>
          <SkipBack size={15} />
        </button>
        <button
          title="Previous frame"
          onClick={() => seek(stepTime(time, -1, doc.fps, doc.duration))}
        >
          <StepBack size={15} />
        </button>
        <button
          title={playing ? "Pause" : "Play"}
          onClick={() => {
            if (
              !playing &&
              (time >= rangeEnd ||
                time < rangeStart ||
                (direction === "reverse" && time <= rangeStart))
            )
              setTime(direction === "reverse" ? rangeEnd : rangeStart);
            setPlaying(!playing);
          }}
        >
          {playing ? <Pause size={16} /> : <Play size={16} />}
        </button>
        <button
          title="Next frame"
          onClick={() => seek(stepTime(time, 1, doc.fps, doc.duration))}
        >
          <StepForward size={15} />
        </button>
        <button
          title="Loop playback"
          aria-pressed={loop}
          className={loop ? "active" : ""}
          onClick={() => setLoop(!loop)}
        >
          <Repeat2 size={15} />
        </button>
        {setRepeatCount && (
          <label>
            Cycles{" "}
            <input
              type="number"
              aria-label="Animation repeat count"
              title="0 = infinite, 1 = once, 2+ = total playback cycles"
              min={0}
              max={65536}
              step={1}
              value={repeatDraft}
              onChange={(e) => setRepeatDraft(e.target.value)}
              onBlur={() => {
                const n = Number(repeatDraft);
                if (
                  repeatDraft.trim() &&
                  Number.isInteger(n) &&
                  n >= 0 &&
                  n <= 65536
                ) {
                  if (n !== (doc.repeatCount ?? 0)) setRepeatCount(n);
                } else setRepeatDraft(String(doc.repeatCount ?? 0));
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
            />
          </label>
        )}
        <span className="time-readout">
          {time.toFixed(3)}s · {Math.round(time * doc.fps)}f
        </span>
        {range && (
          <span className="work-area-readout" title="Saved work area">
            {rangeStart.toFixed(3)}–{rangeEnd.toFixed(3)}s
          </span>
        )}
        <button
          title="Previous keyframe"
          aria-label="Previous keyframe"
          disabled={prevKey === undefined}
          onClick={() => seek(prevKey ?? 0, true)}
        >
          ◇‹
        </button>
        <button
          title="Next keyframe"
          aria-label="Next keyframe"
          disabled={nextKey === undefined}
          onClick={() => seek(nextKey ?? doc.duration, true)}
        >
          ›◇
        </button>
        <button
          title="Auto-key inspector changes"
          aria-label="Auto-key inspector changes"
          aria-pressed={autoKey}
          className={autoKey ? "active" : ""}
          onClick={() => setAutoKey(!autoKey)}
        >
          <Diamond size={13} fill={autoKey ? "currentColor" : "none"} /> Auto
        </button>
        <label>
          Speed{" "}
          <StudioSelect
            aria-label="Playback speed"
            value={speed}
            onChange={(e) => setSpeed(Number(e.target.value))}
          >
            {[0.25, 0.5, 1, 1.5, 2, 4].map((v) => (
              <option key={v} value={v}>
                {v}×
              </option>
            ))}
          </StudioSelect>
        </label>
        <StudioSelect
          aria-label="Playback direction"
          value={direction}
          onChange={(e) => setDirection(e.target.value as typeof direction)}
        >
          <option value="forward">Forward</option>
          <option value="reverse">Reverse</option>
          <option value="pingpong">Ping-pong</option>
        </StudioSelect>
        <button
          title="Set work area start"
          aria-label="Set work area start"
          disabled={time >= doc.duration}
          onClick={() => {
            setPlaying(false);
            setWorkArea([time, time < rangeEnd ? rangeEnd : doc.duration]);
          }}
        >
          In
        </button>
        <button
          title="Set work area end"
          aria-label="Set work area end"
          disabled={time <= 0}
          onClick={() => {
            setPlaying(false);
            setWorkArea([time > rangeStart ? rangeStart : 0, time]);
          }}
        >
          Out
        </button>
        <button
          title="Reset work area"
          aria-label="Reset work area"
          disabled={!range}
          onClick={() => {
            setPlaying(false);
            setWorkArea(undefined);
          }}
        >
          Reset
        </button>
        <button
          title="Add marker"
          onClick={async () => {
            const label = await studioPrompt(
              "Marker label",
              "Marker " + (markers.length + 1),
            );
            if (label)
              setMarkers(
                [
                  ...markers,
                  {
                    id: uid(),
                    time: snapTime(time, doc.fps, doc.duration),
                    label: label.slice(0, 200),
                  },
                ].slice(0, 1000),
              );
          }}
        >
          <Flag size={14} />
        </button>
        <button
          title="Retime animation"
          aria-label="Retime animation"
          disabled={!tracks.length}
          onClick={() => {
            setPlaying(false);
            setRetimeOpen(true);
          }}
        >
          <ArrowLeftRight size={15} /> Retime
        </button>
        <div className="spacer" />
        <button
          title="Zoom timeline out"
          onClick={() => setZoom((v) => Math.max(1, v - 0.5))}
        >
          <Minus size={14} />
        </button>
        <button
          title="Zoom timeline in"
          onClick={() => setZoom((v) => Math.min(8, v + 0.5))}
        >
          <Plus size={14} />
        </button>
        <label>
          FPS{" "}
          <StudioSelect
            aria-label="Frame rate"
            value={doc.fps}
            onChange={(e) => setFps(Number(e.target.value))}
          >
            {[...new Set([12, 15, 24, 25, 30, 48, 50, 60, 100, 120, doc.fps])]
              .sort((a, b) => a - b)
              .map((v) => (
                <option key={v}>{v}</option>
              ))}
          </StudioSelect>
        </label>
        <label>
          Duration{" "}
          <input
            aria-label="Duration seconds"
            type="number"
            min={0.01}
            max={3600}
            step="any"
            value={durationDraft}
            onChange={(e) => setDurationDraft(e.target.value)}
            onBlur={commitDuration}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                e.stopPropagation();
                e.currentTarget.blur();
              }
            }}
          />
          s
        </label>
      </div>
      {open && setTracks && (
        <div className="timeline-batch advanced-toolbar">
          <input
            aria-label="Filter animation tracks"
            placeholder="Filter layers / properties"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          <button
            className={onlySelected ? "active" : ""}
            aria-pressed={onlySelected}
            onClick={() => setOnlySelected(!onlySelected)}
          >
            Selected layers
          </button>
          <button
            onClick={() =>
              setMulti(
                tracks.flatMap((t) =>
                  t.keys.map((k) => ({
                    objectId: t.objectId,
                    property: t.property,
                    time: k.time,
                  })),
                ),
              )
            }
          >
            Select visible keys
          </button>
          <button
            disabled={!doc.workArea}
            onClick={() =>
              setMulti(
                tracks.flatMap((t) =>
                  t.keys
                    .filter((k) => k.time >= rangeStart && k.time <= rangeEnd)
                    .map((k) => ({
                      objectId: t.objectId,
                      property: t.property,
                      time: k.time,
                    })),
                ),
              )
            }
          >
            Select work area keys
          </button>
          <button disabled={!multi.length} onClick={() => setMulti([])}>
            Clear ({multi.length})
          </button>
          <label>
            Offset frames{" "}
            <input
              aria-label="Key group offset frames"
              type="number"
              step={1}
              value={batchOffset}
              onChange={(e) => setBatchOffset(e.target.valueAsNumber || 0)}
            />
          </label>
          <button disabled={!multi.length && !chosen} onClick={captureKeys}>
            Copy keys
          </button>
          <button
            disabled={!keyClipboard.length}
            onClick={() => pasteKeys(false)}
          >
            Paste at playhead
          </button>
          <button
            disabled={!keyClipboard.length || !selectedObjects.length}
            onClick={() => pasteKeys(true)}
          >
            Paste to selection
          </button>
          <button disabled={!multi.length} onClick={() => batch("shift")}>
            Shift
          </button>
          <button disabled={!multi.length} onClick={() => batch("duplicate")}>
            Duplicate
          </button>
          <button disabled={!multi.length} onClick={() => batch("hold")}>
            Hold
          </button>
          <button disabled={!multi.length} onClick={() => batch("linear")}>
            Linear
          </button>
          <button disabled={!multi.length} onClick={() => batch("ease-in-out")}>
            Ease
          </button>
          <button disabled={!multi.length} onClick={() => batch("delete")}>
            Delete keys
          </button>
          {setTimingDocument && (
            <>
              <span className="timeline-divider" />
              <label>
                Insert frames{" "}
                <input
                  aria-label="Insert timeline frames"
                  type="number"
                  min={1}
                  step={1}
                  value={rippleFrames}
                  onChange={(e) => setRippleFrames(e.target.valueAsNumber || 0)}
                />
              </label>
              <button
                disabled={rippleBusy || rippleFrames < 1}
                onClick={() => void ripple("insert")}
              >
                Insert time
              </button>
              <button
                disabled={rippleBusy || !doc.workArea}
                onClick={() => void ripple("remove")}
              >
                Ripple delete work area
              </button>
            </>
          )}
          {batchError && <span role="alert">{batchError}</span>}
        </div>
      )}
      {open && (
        <>
          <div className="timeline-content">
            <div
              className="timeline-grid"
              style={{ width: `calc(${zoom * 100}% - ${175 * (zoom - 1)}px)` }}
            >
              <div className="track-labels">
                <div className="track-label top">Tracks</div>
                {tracks.map((t) => (
                  <button
                    key={t.objectId + t.property}
                    className={
                      "track-label " + (focused === t ? "selected-track" : "")
                    }
                    onClick={() => {
                      setFocusTrack({ id: t.objectId, property: t.property });
                      select([t.objectId]);
                    }}
                  >
                    <Diamond size={12} />
                    <span>
                      {names.get(t.objectId)} · {t.property}
                    </span>
                  </button>
                ))}
              </div>
              <div className="track-body">
                <div
                  className="ruler"
                  role="slider"
                  tabIndex={0}
                  aria-label="Timeline playhead"
                  aria-valuemin={0}
                  aria-valuemax={doc.duration}
                  aria-valuenow={time}
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    seek(pointerTime(e));
                  }}
                  onPointerMove={(e) => {
                    if (e.currentTarget.hasPointerCapture(e.pointerId))
                      seek(pointerTime(e));
                  }}
                  onKeyDown={(e) => {
                    if (
                      ["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)
                    ) {
                      e.stopPropagation();
                      e.preventDefault();
                      seek(
                        e.key === "Home"
                          ? 0
                          : e.key === "End"
                            ? doc.duration
                            : stepTime(
                                time,
                                e.key === "ArrowLeft" ? -1 : 1,
                                doc.fps,
                                doc.duration,
                              ),
                      );
                    }
                  }}
                >
                  {range && (
                    <div
                      className="work-range"
                      style={{
                        left: (rangeStart / doc.duration) * 100 + "%",
                        width:
                          ((rangeEnd - rangeStart) / doc.duration) * 100 + "%",
                      }}
                    />
                  )}
                  {Array.from({ length: tickCount }, (_, i) => (
                    <span
                      key={i}
                      style={{
                        left: (i / (tickCount - 1)) * 100 + "%",
                      }}
                    >
                      {((i * doc.duration) / (tickCount - 1)).toFixed(1)}s
                    </span>
                  ))}
                </div>
                <div
                  className="playhead"
                  style={{ left: (time / doc.duration) * 100 + "%" }}
                />
                {markers.map((m) => (
                  <button
                    key={m.id}
                    className="timeline-marker"
                    title={m.label + " — click to seek; Alt+click to delete"}
                    style={{ left: (m.time / doc.duration) * 100 + "%" }}
                    onClick={(e) =>
                      e.altKey
                        ? setMarkers(markers.filter((v) => v.id !== m.id))
                        : seek(m.time, true)
                    }
                  >
                    <Flag size={12} />
                  </button>
                ))}
                {tracks.map((t) => (
                  <div
                    key={t.objectId + t.property}
                    className="track"
                    onPointerDown={(e) => {
                      if (e.target === e.currentTarget && e.button === 0)
                        seek(pointerTime(e));
                    }}
                  >
                    {t.keys.length > 1 && (
                      <div
                        className="key-segment"
                        style={{
                          left:
                            (Math.min(...t.keys.map((k) => k.time)) /
                              doc.duration) *
                              100 +
                            "%",
                          width:
                            ((Math.max(...t.keys.map((k) => k.time)) -
                              Math.min(...t.keys.map((k) => k.time))) /
                              doc.duration) *
                              100 +
                            "%",
                        }}
                      />
                    )}
                    {t.keys.map((k) => (
                      <button
                        key={k.time}
                        className={
                          "keyframe " +
                          (chosen?.id === t.objectId &&
                          chosen.property === t.property &&
                          chosen.time === k.time
                            ? "chosen"
                            : "") +
                          (multi.some(
                            (x) =>
                              x.objectId === t.objectId &&
                              x.property === t.property &&
                              x.time === k.time,
                          )
                            ? " multi-chosen"
                            : "")
                        }
                        style={{
                          left:
                            ((drag?.track === t && drag.key === k
                              ? drag.time
                              : drag &&
                                  inGroup(drag.track, drag.key) &&
                                  inGroup(t, k)
                                ? clamp(
                                    k.time + drag.time - drag.key.time,
                                    0,
                                    doc.duration,
                                  )
                                : k.time) /
                              doc.duration) *
                              100 +
                            "%",
                        }}
                        title={
                          k.time +
                          "s — click to edit; Shift+click multi-select; Alt+click delete"
                        }
                        aria-label={`${t.property} keyframe at ${k.time}s`}
                        onPointerDown={(e) => {
                          if (e.button !== 0 || e.altKey || e.shiftKey) return;
                          e.stopPropagation();
                          e.currentTarget.setPointerCapture(e.pointerId);
                          const next = {
                            track: t,
                            key: k,
                            time: k.time,
                            startX: e.clientX,
                          };
                          dragRef.current = next;
                          setDrag(next);
                        }}
                        onPointerMove={(e) => {
                          const d = dragRef.current;
                          if (
                            !d ||
                            !e.currentTarget.hasPointerCapture(e.pointerId) ||
                            Math.abs(e.clientX - d.startX) < 3
                          )
                            return;
                          const parent = e.currentTarget.parentElement!;
                          const next = { ...d, time: pointerTime(e, parent) };
                          dragRef.current = next;
                          setDrag(next);
                        }}
                        onPointerUp={(e) => {
                          const d = dragRef.current;
                          dragRef.current = null;
                          setDrag(null);
                          if (d && d.time !== k.time) {
                            e.preventDefault();
                            if (
                              setTracks &&
                              inGroup(t, k) &&
                              multi.length > 1
                            ) {
                              try {
                                if (
                                  multi.some(
                                    (a) =>
                                      objects.find((s) => s.id === a.objectId)
                                        ?.locked,
                                  )
                                )
                                  throw Error(
                                    "Unlock selected layers before moving keyframes",
                                  );
                                setTracks(
                                  editKeyGroup(
                                    doc.tracks,
                                    multi,
                                    "shift",
                                    d.time - k.time,
                                    doc.fps,
                                    doc.duration,
                                  ),
                                );
                                setMulti([]);
                                setChosen(null);
                                seek(d.time, true);
                                setBatchError("");
                              } catch (e) {
                                setBatchError(String(e));
                              }
                            } else moveKey(t, k, d.time);
                          } else if (d) pick(t, k);
                        }}
                        onPointerCancel={() => {
                          dragRef.current = null;
                          setDrag(null);
                        }}
                        onClick={(e) => {
                          if (e.shiftKey) {
                            e.stopPropagation();
                            toggleKey(t, k);
                          } else if (
                            e.altKey &&
                            keyDestination(t, k.time, k.time)
                          )
                            removeKey(t, k.time);
                          else if (e.detail === 0) pick(t, k);
                        }}
                        onKeyDown={(e) => {
                          if (
                            [
                              "Delete",
                              "Backspace",
                              "ArrowLeft",
                              "ArrowRight",
                              "Home",
                              "End",
                            ].includes(e.key)
                          ) {
                            e.stopPropagation();
                            e.preventDefault();
                            if (["Delete", "Backspace"].includes(e.key)) {
                              if (keyDestination(t, k.time, k.time))
                                removeKey(t, k.time);
                            } else
                              moveKey(
                                t,
                                k,
                                e.key === "Home"
                                  ? 0
                                  : e.key === "End"
                                    ? doc.duration
                                    : stepTime(
                                        k.time,
                                        e.key === "ArrowLeft" ? -1 : 1,
                                        doc.fps,
                                        doc.duration,
                                      ),
                              );
                          }
                        }}
                      >
                        <Diamond size={13} fill="currentColor" />
                      </button>
                    ))}
                  </div>
                ))}
                {!tracks.length && (
                  <div className="timeline-empty">
                    Add a keyframe from the inspector to start animating.
                  </div>
                )}
              </div>
            </div>
          </div>
          {draft && currentTrack && currentKey && (
            <div className="key-editor">
              <span>{currentTrack.property} key</span>
              <label>
                Time{" "}
                <input
                  type="number"
                  aria-label="Keyframe time"
                  min={0}
                  max={doc.duration}
                  step={1 / doc.fps}
                  value={draft.time}
                  onChange={(e) =>
                    setDraft({ ...draft, time: e.target.valueAsNumber || 0 })
                  }
                />
              </label>
              <label>
                Value{" "}
                <input
                  type="number"
                  aria-label="Keyframe value"
                  step=".1"
                  value={draft.value}
                  onChange={(e) =>
                    setDraft({ ...draft, value: e.target.valueAsNumber || 0 })
                  }
                />
              </label>
              <StudioSelect
                aria-label="Keyframe easing"
                value={draft.easing ?? "linear"}
                onChange={(e) =>
                  setDraft({ ...draft, easing: e.target.value as Easing })
                }
              >
                {easings.map((e) => (
                  <option key={e}>{e}</option>
                ))}
              </StudioSelect>
              {draft.easing === "custom" && (
                <div className="bezier-fields">
                  {(draft.bezier ?? presets.smooth).map((n, i) => (
                    <input
                      key={i}
                      type="number"
                      title={"Bezier " + (i + 1)}
                      min={i % 2 ? -1 : 0}
                      max={i % 2 ? 2 : 1}
                      step=".05"
                      value={n}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          bezier: (draft.bezier ?? presets.smooth).map(
                            (v, j) =>
                              i === j
                                ? clamp(
                                    e.target.valueAsNumber || 0,
                                    i % 2 ? -1 : 0,
                                    i % 2 ? 2 : 1,
                                  )
                                : v,
                          ) as Bezier,
                        })
                      }
                    />
                  ))}
                </div>
              )}
              <button onClick={saveKey} className="sub-button">
                Apply
              </button>
              <button
                title="Edit easing curve"
                aria-label="Edit easing curve"
                disabled={!nextCurve}
                onClick={() => {
                  setPlaying(false);
                  setCurveOpen(true);
                }}
              >
                <Spline size={15} /> Curve
              </button>
              <button
                title="Duplicate key at playhead"
                onClick={() => {
                  const next = {
                    ...currentKey,
                    time: snapTime(time, doc.fps, doc.duration),
                  };
                  if (!keyDestination(currentTrack, -1, next.time)) return;
                  editKey(currentTrack, -1, next);
                  setChosen({
                    id: currentTrack.objectId,
                    property: currentTrack.property,
                    time: next.time,
                  });
                }}
              >
                <Copy size={13} />
              </button>
              <button
                title="Delete keyframe"
                onClick={() => {
                  if (
                    keyDestination(
                      currentTrack,
                      currentKey.time,
                      currentKey.time,
                    )
                  )
                    removeKey(currentTrack, currentKey.time);
                }}
              >
                <Trash2 size={13} />
              </button>
            </div>
          )}
        </>
      )}
      {curveOpen && currentKey && currentTrack && nextCurve && (
        <CurveEditor
          value={currentKey}
          next={nextCurve}
          property={currentTrack.property}
          close={() => setCurveOpen(false)}
          apply={(key) => {
            if (!keyDestination(currentTrack, currentKey.time, key.time))
              return;
            editKey(currentTrack, currentKey.time, key);
            setCurveOpen(false);
          }}
        />
      )}
      {retimeOpen && tracks.length > 0 && (
        <RetimeEditor
          tracks={focused ? [focused] : []}
          allTracks={tracks}
          duration={doc.duration}
          fps={doc.fps}
          time={time}
          close={() => setRetimeOpen(false)}
          apply={(old, next) => {
            if (
              old.some((t) => objects.find((s) => s.id === t.objectId)?.locked)
            ) {
              setBatchError("Unlock layers before retiming.");
              setRetimeOpen(false);
              return;
            }
            replaceTracks(old, next);
            setChosen(null);
            setRetimeOpen(false);
          }}
        />
      )}
    </section>
  );
}
