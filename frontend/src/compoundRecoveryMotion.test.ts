import { describe, expect, it } from "vitest";
import {
  editContour,
  editPathAnchor,
  nodeContours,
  parametric,
  reversePath,
  toEditablePath,
} from "./pathEditing";
import {
  shape,
  newDocument,
  replaceObjects,
  parseDocument,
  setKey,
  updateKey,
  type Document,
  type Track,
} from "./model";
import { rippleTimeline } from "./timelineOps";
import {
  createSourceCheckpoint,
  parseSourceCheckpoint,
  restoreSourceCheckpoint,
  checkReconnect,
} from "./sourceRecovery";
import type { PasteSession } from "./SvgPasteStudio";
const ring = () => ({
  ...shape("path", 40, 60, 100, 100),
  rotation: 25,
  evenOdd: true,
  d: "M0 0 L100 0 L100 100 L0 100 Z M25 25 C25 50 50 75 75 75 L75 25 Z",
});
describe("compound path node editing", () => {
  it("edits a hole while preserving outer contour, layer identity, transform and fill", () => {
    const s = ring(),
      original = nodeContours(s);
    const next = editContour(s, 1, (p) => ({
      ...p,
      points: p.points.map((v, i) => (i === 1 ? { ...v, x: v.x + 4 } : v)),
    }));
    expect(nodeContours(next)[0]).toEqual(original[0]);
    expect(nodeContours(next)[1].points[1].x).toBe(original[1].points[1].x + 4);
    expect(nodeContours(s)[1].points[1].x).toBe(75);
    expect(next).toMatchObject({
      id: s.id,
      x: s.x,
      y: s.y,
      w: s.w,
      h: s.h,
      rotation: s.rotation,
      fill: s.fill,
      evenOdd: true,
    });
    expect(
      parseDocument(JSON.stringify(replaceObjects(newDocument(), [next])))
        .boards[0].objects[0].d,
    ).toBe(next.d);
  });
  it("inserts a cubic anchor and splits a compound contour without creating a second layer", () => {
    const s = ring(),
      start = nodeContours(s);
    const [inserted] = editPathAnchor(s, 1, 0, "Insert");
    expect(nodeContours(inserted)[1].points).toHaveLength(
      start[1].points.length + 1,
    );
    expect(nodeContours(inserted)[0]).toEqual(start[0]);
    const [opened] = editPathAnchor(inserted, 1, 1, "Split");
    expect(nodeContours(opened)[0].closed).toBe(true);
    expect(nodeContours(opened)[1].closed).toBe(false);
    expect(opened.id).toBe(s.id);
    const split = editPathAnchor(opened, 1, 1, "Split");
    expect(split).toHaveLength(1);
    expect(nodeContours(split[0])).toHaveLength(3);
  });
  it("converts polygon-region rings into editable compound paths with even-odd fill", () => {
    const s = parametric("ring", 0, 0, 120, 80);
    const editable = toEditablePath(s),
      reversed = reversePath(editable);
    expect(editable.regions).toBeUndefined();
    expect(editable.evenOdd).toBe(true);
    expect(nodeContours(editable)).toHaveLength(2);
    expect(nodeContours(reversed)[0].points[0]).toEqual(
      nodeContours(editable)[0].points.at(-1),
    );
    expect(reversed.id).toBe(s.id);
  });
  it("rejects out-of-bounds geometry and stale contours atomically", () => {
    const s = ring();
    expect(() => editContour(s, 99, (p) => p)).toThrow(/contour/i);
    expect(() =>
      editContour(s, 0, (p) => ({
        ...p,
        points: [
          { x: Infinity, y: 0 },
          { x: 1, y: 1 },
        ],
      })),
    ).toThrow(/coordinate/i);
    expect(() => editPathAnchor(s, 0, 100, "Remove")).toThrow(/anchor/i);
    expect(nodeContours(s)).toHaveLength(2);
  });
});
const session = (): PasteSession => ({
  source: "<svg>edited</svg>",
  original: "<svg>old</svg>",
  css: "body{color:red}",
  js: "console.log('local')",
  name: "pages/index.html",
  activeKey: "a",
  files: [],
  drafts: [
    {
      key: "b",
      name: "style.css",
      source: "body{color:blue}",
      original: "body{}",
    },
  ],
  draftFiles: [],
  editing: { docId: "doc", span: { start: 0, end: 9, markup: "<svg/>" } },
});
describe("SVG Paste checkpoint", () => {
  it("round-trips code and baselines without serializing file capabilities or visual links", () => {
    const s = session();
    const checkpoint = createSourceCheckpoint(
      {
        ...s,
        file: {
          kind: "file",
          name: "index.html",
          getFile: async () => {
            throw Error("no");
          },
          createWritable: async () => {
            throw Error("no");
          },
        },
        activeFile: { key: "a", name: s.name },
      },
      10,
    );
    expect(Object.keys(checkpoint)).not.toContain("file");
    expect(Object.keys(checkpoint)).not.toContain("editing");
    const restored = restoreSourceCheckpoint(
      JSON.parse(JSON.stringify(checkpoint)),
    );
    expect(restored).toMatchObject({
      source: s.source,
      original: s.original,
      css: s.css,
      js: s.js,
      activeKey: "a",
      drafts: s.drafts,
    });
    expect(restored.file).toBeUndefined();
    expect(restored.editing).toBeUndefined();
    expect(restored.files).toEqual([]);
    expect(restored.draftFiles).toEqual([{ key: "b", name: "style.css" }]);
  });
  it("rejects versions, duplicates and excessive content", () => {
    const cp = createSourceCheckpoint(session());
    expect(() => parseSourceCheckpoint({ ...cp, version: 2 })).toThrow();
    expect(() =>
      parseSourceCheckpoint({ ...cp, drafts: [...cp.drafts, ...cp.drafts] }),
    ).toThrow();
    expect(() =>
      parseSourceCheckpoint({ ...cp, source: "x".repeat(2_000_001) }),
    ).toThrow();
    expect(() =>
      parseSourceCheckpoint({
        ...cp,
        drafts: [{ key: cp.activeKey, name: "bad", source: "x" }],
      }),
    ).toThrow();
  });
  it("requires matching filename and baseline before reconnecting", () => {
    expect(() =>
      checkReconnect("src/index.html", "old", "index.html", "old"),
    ).not.toThrow();
    expect(() =>
      checkReconnect("src/index.html", "old", "index.html", "changed"),
    ).toThrow(/baseline/i);
    expect(() =>
      checkReconnect("src/index.html", "old", "other.html", "old"),
    ).toThrow(/filename/i);
  });
});
function motion(): Document {
  const a = shape("rect", 0, 0, 10, 10),
    b = shape("ellipse", 0, 0, 10, 10);
  const doc = replaceObjects(newDocument(), [a, b]);
  const tracks: Track[] = [
    {
      objectId: a.id,
      property: "x",
      keys: [
        { time: 0, value: 0 },
        { time: 1.013, value: 20, easing: "hold" },
        { time: 2, value: 40 },
        { time: 4, value: 80 },
      ],
    },
    {
      objectId: b.id,
      property: "y",
      keys: [
        { time: 1, value: 2 },
        { time: 2, value: 10 },
        { time: 3, value: 20 },
      ],
    },
  ];
  return {
    ...doc,
    duration: 4,
    fps: 30,
    tracks,
    markers: [
      { id: "marker1", label: "A", time: 1.5 },
      { id: "marker2", label: "B", time: 2 },
    ],
    workArea: [1, 2],
  };
}
describe("global time editing", () => {
  it("inserts time across tracks and markers, preserving sub-frame precision and work area", () => {
    const d = motion(),
      {
        document: next,
        removedKeys,
        removedMarkers,
      } = rippleTimeline(d, 1, 0.5, "insert");
    expect(next.duration).toBe(4.5);
    expect(next.tracks[0].keys.map((k) => k.time)).toEqual([
      0, 1.513, 2.5, 4.5,
    ]);
    expect(next.tracks[0].keys[1].easing).toBe("hold");
    expect(next.tracks[1].keys.map((k) => k.time)).toEqual([1.5, 2.5, 3.5]);
    expect(next.markers?.map((m) => m.time)).toEqual([2, 2.5]);
    expect(next.workArea).toEqual([1.5, 2.5]);
    expect([removedKeys, removedMarkers]).toEqual([0, 0]);
    expect(parseDocument(JSON.stringify(next))).toEqual(next);
    expect(d.duration).toBe(4);
  });
  it("ripple deletes exactly the half-open range and keeps endpoint keys", () => {
    const d = motion(),
      {
        document: next,
        removedKeys,
        removedMarkers,
      } = rippleTimeline(d, 1, 1, "remove");
    expect(next.duration).toBe(3);
    expect(next.tracks[0].keys.map((k) => k.time)).toEqual([0, 1, 3]);
    expect(next.tracks[1].keys.map((k) => k.time)).toEqual([1, 2]);
    expect(next.markers?.map((m) => m.label)).toEqual(["B"]);
    expect(next.markers?.[0].time).toBe(1);
    expect(next.workArea).toBeUndefined();
    expect([removedKeys, removedMarkers]).toEqual([2, 1]);
    expect(parseDocument(JSON.stringify(next)).duration).toBe(3);
  });
  it("rejects invalid edits without damaging the original", () => {
    const d = motion();
    expect(() => rippleTimeline(d, 0, 4, "remove")).toThrow(/duration/i);
    expect(() => rippleTimeline(d, 3, 2, "remove")).toThrow(/beyond/i);
    expect(() => rippleTimeline(d, 0, 3600, "insert")).toThrow(/duration/i);
    expect(() => rippleTimeline(d, NaN, 0.5, "insert")).toThrow();
    expect(d.tracks[0].keys).toHaveLength(4);
  });
  it("preserves keys when moving or duplicating onto an occupied time, but supports auto-key updates", () => {
    const d = motion(),
      t = d.tracks[0];
    const moved = updateKey(d, t.objectId, t.property, 0, {
      time: 2,
      value: 999,
    });
    const duplicated = updateKey(d, t.objectId, t.property, -1, {
      time: 2,
      value: 999,
    });
    expect(moved.tracks).toEqual(d.tracks);
    expect(duplicated.tracks).toEqual(d.tracks);
    const obj = d.boards[0].objects[0];
    const autokey = setKey(d, { ...obj, x: 99 }, "x", 2);
    expect(autokey.tracks[0].keys.find((k) => k.time === 2)?.value).toBe(99);
  });
});
