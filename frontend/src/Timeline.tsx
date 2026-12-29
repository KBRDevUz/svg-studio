import { studioPrompt } from "./studioDialogs";
import { StudioSelect } from "./StudioControls";
import { useEffect, useState, useRef } from "react";
import {
  Play,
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
import { easings, Easing, presets, Bezier } from "./easing";
type Props = {
  doc: Document;
  time: number;
  setTime: (n: number) => void;
  playing: boolean;
  setPlaying: (b: boolean) => void;
  open: boolean;
  setOpen: (b: boolean) => void;
  loop: boolean;
  setLoop: (b: boolean) => void;
  select: (ids: string[]) => void;
  removeKey: (t: Track, time: number) => void;
  setDuration: (seconds: number) => void;
  setFps: (fps: number) => void;
  editKey: (t: Track, old: number, key: Keyframe) => void;
  setMarkers: (m: NonNullable<Document["markers"]>) => void;
};
export function Timeline({
  doc,
  time,
  setTime,
  playing,
  setPlaying,
  open,
  setOpen,
  loop,
  setLoop,
  select,
  removeKey,
  setDuration,
  setFps,
  editKey,
  setMarkers,
}: Props) {
  const [zoom, setZoom] = useState(1),
    [chosen, setChosen] = useState<{
      id: string;
      property: AnimatedProperty;
      time: number;
    } | null>(null),
    [draft, setDraft] = useState<Keyframe | null>(null);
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
      last = performance.now(),
      t = clock.current;
    function frame(now: number) {
      t += (now - last) / 1000;
      last = now;
      if (t >= doc.duration) {
        if (loop) t %= doc.duration;
        else {
          setTime(doc.duration);
          setPlaying(false);
          return;
        }
      }
      setTime(t);
      id = requestAnimationFrame(frame);
    }
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [playing, doc.duration, loop]);
  useEffect(() => {
    if (currentKey) setDraft({ ...currentKey });
    else setDraft(null);
  }, [currentKey]);
  const objects = activeBoard(doc).objects,
    tracks = doc.tracks.filter((t) => objects.some((s) => s.id === t.objectId)),
    markers = doc.markers ?? [];
  function seek(n: number) {
    setPlaying(false);
    setTime(clamp(n, 0, doc.duration));
  }
  function pick(t: Track, k: Keyframe) {
    setChosen({ id: t.objectId, property: t.property, time: k.time });
    seek(k.time);
    select([t.objectId]);
  }
  function saveKey() {
    if (!draft || !currentTrack || !currentKey) return;
    let value = draft.value;
    if (currentTrack.property === "opacity") value = clamp(value, 0, 1);
    else if (["w", "h", "fontSize"].includes(currentTrack.property))
      value = Math.max(1, value);
    else if (["radius", "strokeWidth"].includes(currentTrack.property))
      value = Math.max(0, value);
    value = clamp(value, -1e7, 1e7);
    const next = {
      ...draft,
      value,
      time: clamp(Math.round(draft.time * doc.fps) / doc.fps, 0, doc.duration),
    };
    editKey(currentTrack, currentKey.time, next);
    setChosen({
      id: currentTrack.objectId,
      property: currentTrack.property,
      time: next.time,
    });
    seek(next.time);
  }
  return (
    <section className={"timeline " + (!open ? "collapsed" : "")}>
      <div className="timeline-toolbar">
        <button className="plain timeline-title" onClick={() => setOpen(!open)}>
          {open ? <ChevronDown size={15} /> : <ChevronUp size={15} />} Timeline
        </button>
        <span className="timeline-divider" />
        <button title="Go to start" onClick={() => seek(0)}>
          <SkipBack size={15} />
        </button>
        <button title="Previous frame" onClick={() => seek(time - 1 / doc.fps)}>
          <StepBack size={15} />
        </button>
        <button
          title={playing ? "Pause" : "Play"}
          onClick={() => {
            if (time >= doc.duration) setTime(0);
            setPlaying(!playing);
          }}
        >
          {playing ? <Pause size={16} /> : <Play size={16} />}
        </button>
        <button title="Next frame" onClick={() => seek(time + 1 / doc.fps)}>
          <StepForward size={15} />
        </button>
        <button
          title="Loop playback"
          className={loop ? "active" : ""}
          onClick={() => setLoop(!loop)}
        >
          <Repeat2 size={15} />
        </button>
        <span className="time-readout">
          {time.toFixed(2)}s / {Math.round(time * doc.fps)}f
        </span>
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
                    time: Math.round(time * doc.fps) / doc.fps,
                    label: label.slice(0, 200),
                  },
                ].slice(0, 1000),
              );
          }}
        >
          <Flag size={14} />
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
            {[12, 15, 24, 25, 30, 48, 50, 60, 120].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </StudioSelect>
        </label>
        <label>
          Duration{" "}
          <input
            aria-label="Duration seconds"
            type="number"
            min={1}
            max={3600}
            value={doc.duration}
            onChange={(e) =>
              setDuration(clamp(e.target.valueAsNumber || 1, 1, 3600))
            }
          />
          s
        </label>
      </div>
      {open && (
        <>
          <div className="timeline-content">
            <div className="track-labels">
              <div className="track-label top">Tracks</div>
              {tracks.map((t) => (
                <button
                  key={t.objectId + t.property}
                  className="track-label"
                  onClick={() => select([t.objectId])}
                >
                  <Diamond size={12} />
                  <span>
                    {objects.find((s) => s.id === t.objectId)?.name} ·{" "}
                    {t.property}
                  </span>
                </button>
              ))}
            </div>
            <div className="track-scroll">
              <div
                className="track-body"
                style={{ minWidth: zoom * 100 + "%" }}
              >
                <div
                  className="ruler"
                  onPointerDown={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    seek(((e.clientX - rect.left) / rect.width) * doc.duration);
                  }}
                >
                  {Array.from({ length: 6 * Math.ceil(zoom) }, (_, i) => (
                    <span
                      key={i}
                      style={{
                        left: (i / (6 * Math.ceil(zoom) - 1)) * 100 + "%",
                      }}
                    >
                      {((i * doc.duration) / (6 * Math.ceil(zoom) - 1)).toFixed(
                        1,
                      )}
                      s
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
                        : seek(m.time)
                    }
                  >
                    <Flag size={12} />
                  </button>
                ))}
                {tracks.map((t) => (
                  <div key={t.objectId + t.property} className="track">
                    {t.keys.map((k) => (
                      <button
                        key={k.time}
                        className={
                          "keyframe " +
                          (chosen?.id === t.objectId &&
                          chosen.property === t.property &&
                          chosen.time === k.time
                            ? "chosen"
                            : "")
                        }
                        style={{ left: (k.time / doc.duration) * 100 + "%" }}
                        title={
                          k.time + "s — click to edit; Alt+click to delete"
                        }
                        onClick={(e) =>
                          e.altKey ? removeKey(t, k.time) : pick(t, k)
                        }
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
                      min={0}
                      max={1}
                      step=".05"
                      value={n}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          bezier: (draft.bezier ?? presets.smooth).map(
                            (v, j) =>
                              i === j
                                ? clamp(e.target.valueAsNumber || 0, 0, 1)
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
                title="Duplicate key at playhead"
                onClick={() => {
                  const next = {
                    ...currentKey,
                    time: Math.round(time * doc.fps) / doc.fps,
                  };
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
                onClick={() => removeKey(currentTrack, currentKey.time)}
              >
                <Trash2 size={13} />
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
