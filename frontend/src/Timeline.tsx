import { useEffect } from "react";
import {
  Play,
  Pause,
  SkipBack,
  Repeat2,
  Diamond,
  ChevronDown,
  ChevronUp,
  Trash2,
} from "lucide-react";
import { Document, Shape, Track, clamp, activeBoard } from "./model";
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
}: {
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
}) {
  useEffect(() => {
    if (!playing) return;
    let id = 0,
      last = performance.now(),
      t = time;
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
  const objects = activeBoard(doc).objects,
    tracks = doc.tracks.filter((t) => objects.some((s) => s.id === t.objectId));
  return (
    <section className={"timeline " + (!open ? "collapsed" : "")}>
      <div className="timeline-toolbar">
        <button className="plain timeline-title" onClick={() => setOpen(!open)}>
          {open ? <ChevronDown size={15} /> : <ChevronUp size={15} />} Timeline
        </button>
        <span className="timeline-divider" />
        <button title="Go to start" onClick={() => setTime(0)}>
          <SkipBack size={16} />
        </button>
        <button
          title={playing ? "Pause" : "Play"}
          onClick={() => {
            if (time >= doc.duration) setTime(0);
            setPlaying(!playing);
          }}
        >
          {playing ? <Pause size={17} /> : <Play size={17} />}
        </button>
        <button
          title="Loop playback"
          className={loop ? "active" : ""}
          onClick={() => setLoop(!loop)}
        >
          <Repeat2 size={16} />
        </button>
        <span className="time-readout">{time.toFixed(2)}s</span>
        <div className="spacer" />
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
          />{" "}
          s
        </label>
      </div>
      {open && (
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
          <div className="track-body">
            <div
              className="ruler"
              onPointerDown={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                setPlaying(false);
                setTime(
                  clamp(
                    ((e.clientX - rect.left) / rect.width) * doc.duration,
                    0,
                    doc.duration,
                  ),
                );
              }}
            >
              {Array.from({ length: 6 }, (_, i) => (
                <span key={i} style={{ left: i * 20 + "%" }}>
                  {((i * doc.duration) / 5).toFixed(1)}s
                </span>
              ))}
            </div>
            <div
              className="playhead"
              style={{ left: (time / doc.duration) * 100 + "%" }}
            />
            {tracks.map((t) => (
              <div className="track" key={t.objectId + t.property}>
                {t.keys.map((k) => (
                  <button
                    key={k.time}
                    className="keyframe"
                    style={{ left: (k.time / doc.duration) * 100 + "%" }}
                    title={k.time + "s — click to seek; Alt+click to delete"}
                    onClick={(e) => {
                      if (e.altKey) removeKey(t, k.time);
                      else {
                        setPlaying(false);
                        setTime(k.time);
                        select([t.objectId]);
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
      )}
    </section>
  );
}
