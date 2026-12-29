export type SourceDraft = {
  key: string;
  name: string;
  source: string;
  original: string | undefined;
};
export const MAX_DRAFTS = 24,
  MAX_DRAFT_CHARS = 8_000_000;
export function rememberDraft(
  drafts: readonly SourceDraft[],
  current: SourceDraft,
): SourceDraft[] {
  const next = drafts.filter((d) => d.key !== current.key);
  if (current.source !== current.original) next.push({ ...current });
  if (
    next.length > MAX_DRAFTS ||
    next.reduce((n, d) => n + d.source.length + (d.original?.length ?? 0), 0) >
      MAX_DRAFT_CHARS
  )
    throw Error(
      "Unsaved source draft budget reached. Save or discard a draft before switching files.",
    );
  return next;
}
export function restoreDraft(
  drafts: readonly SourceDraft[],
  key: string,
  disk: string,
): { source: string; original: string; conflict: boolean } {
  const draft = drafts.find((d) => d.key === key);
  if (!draft) return { source: disk, original: disk, conflict: false };
  return {
    source: draft.source,
    original: draft.original ?? disk,
    conflict: draft.original !== undefined && draft.original !== disk,
  };
}
