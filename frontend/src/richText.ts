import { Shape, TextRun, defaultTypography } from "./model";
import { escapeXml } from "./renderStyle";
export type StyledSpan = TextRun & { text: string };
export function baseRun(s: Shape, start = 0, end = s.text.length): TextRun {
  const t = s.typography ?? defaultTypography;
  return {
    start,
    end,
    family: t.family,
    fontSize: s.fontSize,
    weight: t.weight,
    italic: t.italic,
    color: s.fill.kind === "solid" ? s.fill.color : s.fill.stops[0].color,
    opacity: s.appearance?.fillOpacity ?? 1,
    letterSpacing: t.letterSpacing,
    underline: t.underline,
    strike: t.strike,
  };
}
// Complete, non-overlapping coverage including gaps in the optional styled ranges.
export function styledSpans(
  s: Shape,
  start = 0,
  end = s.text.length,
): StyledSpan[] {
  const spans: StyledSpan[] = [];
  let cursor = start;
  const add = (r: TextRun, a: number, b: number) => {
    if (b > a) spans.push({ ...r, start: a, end: b, text: s.text.slice(a, b) });
  };
  for (const r of s.textRuns ?? []) {
    if (r.end <= start || r.start >= end) continue;
    const a = Math.max(start, r.start),
      b = Math.min(end, r.end);
    if (a > cursor) add(baseRun(s), cursor, a);
    add(r, a, b);
    cursor = b;
  }
  if (cursor < end) add(baseRun(s), cursor, end);
  return spans;
}
export function richLines(s: Shape): StyledSpan[][] {
  const lines: StyledSpan[][] = [];
  let start = 0;
  const re = /\r?\n/g;
  for (const m of s.text.matchAll(re)) {
    lines.push(styledSpans(s, start, m.index));
    start = m.index + m[0].length;
  }
  lines.push(styledSpans(s, start, s.text.length));
  return lines;
}
export const runDecoration = (r: TextRun) =>
  [r.underline ? "underline" : "", r.strike ? "line-through" : ""]
    .filter(Boolean)
    .join(" ") || "none";
export function spanMarkup(r: StyledSpan) {
  return `<tspan font-family="${escapeXml(r.family)}" font-size="${r.fontSize}" font-weight="${r.weight}" font-style="${r.italic ? "italic" : "normal"}" fill="${escapeXml(r.color)}" fill-opacity="${r.opacity}" letter-spacing="${r.letterSpacing}" text-decoration="${runDecoration(r)}">${escapeXml(r.text)}</tspan>`;
}
