import type { PasteSession } from "./SvgPasteStudio";
import { MAX_DRAFTS, MAX_DRAFT_CHARS, type SourceDraft } from "./sourceDrafts";
import { MAX_SOURCE } from "./sourceTools";

export type SourceCheckpoint = {
  version: 1;
  updated: number;
  source: string;
  original?: string;
  css: string;
  js: string;
  name: string;
  activeKey: string;
  drafts: SourceDraft[];
};
const record = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const string = (v: unknown, max: number): v is string =>
  typeof v === "string" && v.length <= max;

export function parseSourceCheckpoint(raw: unknown): SourceCheckpoint {
  if (
    !record(raw) ||
    raw.version !== 1 ||
    typeof raw.updated !== "number" ||
    !Number.isFinite(raw.updated) ||
    !string(raw.activeKey, 200) ||
    !raw.activeKey ||
    !string(raw.name, 2048) ||
    !raw.name ||
    !string(raw.source, MAX_SOURCE) ||
    !string(raw.css, MAX_SOURCE) ||
    !string(raw.js, MAX_SOURCE) ||
    (raw.original !== undefined && !string(raw.original, MAX_SOURCE)) ||
    !Array.isArray(raw.drafts) ||
    raw.drafts.length > MAX_DRAFTS
  )
    throw Error("Invalid or unsupported source recovery checkpoint");
  const seen = new Set([raw.activeKey]);
  let size = 0;
  const drafts: SourceDraft[] = [];
  for (const d of raw.drafts) {
    if (
      !record(d) ||
      !string(d.key, 200) ||
      !d.key ||
      seen.has(d.key) ||
      !string(d.name, 2048) ||
      !d.name ||
      !string(d.source, MAX_SOURCE) ||
      (d.original !== undefined && !string(d.original, MAX_SOURCE))
    )
      throw Error("Invalid source recovery draft");
    seen.add(d.key);
    size += d.source.length + (d.original?.length ?? 0);
    if (size > MAX_DRAFT_CHARS)
      throw Error("Source recovery draft budget exceeded");
    drafts.push({
      key: d.key,
      name: d.name,
      source: d.source,
      original: d.original,
    });
  }
  return {
    version: 1,
    updated: raw.updated,
    source: raw.source,
    original: raw.original,
    css: raw.css,
    js: raw.js,
    name: raw.name,
    activeKey: raw.activeKey,
    drafts,
  };
}

/** Deliberate local backup: never serialize filesystem handles, File objects, or visual document links. */
export function createSourceCheckpoint(
  s: PasteSession,
  updated = Date.now(),
): SourceCheckpoint {
  return parseSourceCheckpoint({
    version: 1,
    updated,
    source: s.source,
    original: s.original,
    css: s.css,
    js: s.js,
    name: s.name,
    activeKey: s.activeKey,
    drafts: s.drafts.filter((d) => d.key !== s.activeKey),
  });
}
export function restoreSourceCheckpoint(raw: unknown): PasteSession {
  const { source, original, css, js, name, activeKey, drafts } =
    parseSourceCheckpoint(raw);
  return {
    source,
    original,
    css,
    js,
    name,
    activeKey,
    files: [],
    activeFile: { key: activeKey, name },
    drafts,
    draftFiles: drafts.map((d) => ({ key: d.key, name: d.name })),
  };
}

/** Reconnecting deliberately requires identical baseline content and an explicit local file selection. */
export function checkReconnect(
  name: string,
  original: string | undefined,
  selectedName: string,
  disk: string,
) {
  if (name.split("/").pop() !== selectedName)
    throw Error(
      "Choose the original source filename; use Download for a different file.",
    );
  if (original === undefined || disk !== original)
    throw Error(
      "The selected file differs from the saved baseline. Keep your draft and download a copy instead.",
    );
}
