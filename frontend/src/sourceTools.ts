/** Source-only tools. Script content is never evaluated in the editor. */
export const MAX_SOURCE = 2_000_000;
export const MAX_SVG_SCRIPT = 64_000;
export function withSvgScript(markup: string, script: string) {
  if (!script.trim()) return markup;
  if (
    script.length > MAX_SVG_SCRIPT ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(script)
  )
    throw Error("Invalid or oversized SVG JavaScript");
  if (!/<\/svg>\s*$/.test(markup)) throw Error("Invalid generated SVG");
  // Split CDATA terminators without changing a single character of the script.
  return markup.replace(
    /<\/svg>\s*$/,
    () =>
      `<script type="application/ecmascript"><![CDATA[${script.replaceAll("]]>", "]]]]><![CDATA[>")}]]></script></svg>`,
  );
}
export type SvgSpan = { start: number; end: number; markup: string };
/** Scan literal inline SVG between markup tags (including nested SVG), respecting quoted
 * attributes and comments. Ignore HTML script/style/raw-text bodies. No HTML execution. */
export function findSvgSpans(source: string): SvgSpan[] {
  if (source.length > MAX_SOURCE) throw Error("Source file exceeds 2 MB");
  const spans: SvgSpan[] = [];
  let depth = 0,
    start = 0,
    i = 0;
  while (i < source.length) {
    const at = source.indexOf("<", i);
    if (at < 0) break;
    if (source.startsWith("<!--", at)) {
      const end = source.indexOf("-->", at + 4);
      if (end < 0) break;
      i = end + 3;
      continue;
    }
    if (source.startsWith("<![CDATA[", at)) {
      const end = source.indexOf("]]>", at + 9);
      if (end < 0) break;
      i = end + 3;
      continue;
    }
    const m = /^<\s*(\/?)\s*([\w:-]+)\b/.exec(source.slice(at, at + 100));
    if (!m) {
      i = at + 1;
      continue;
    }
    let j = at + m[0].length,
      quote = "";
    for (; j < source.length; j++) {
      const c = source[j];
      if (quote) {
        if (c === quote) quote = "";
      } else if (c === '"' || c === "'") quote = c;
      else if (c === ">") break;
    }
    if (j === source.length) break;
    const tag = m[2].toLowerCase(),
      close = !!m[1],
      self = /\/\s*>$/.test(source.slice(at, j + 1));
    if (
      !close &&
      !self &&
      ["script", "style", "textarea", "title"].includes(tag)
    ) {
      const re = new RegExp("<\\/\\s*" + tag + "\\s*>", "ig");
      re.lastIndex = j + 1;
      const end = re.exec(source);
      i = end ? re.lastIndex : source.length;
      continue;
    }
    if (tag === "svg") {
      if (!close) {
        if (depth === 0) start = at;
        if (!self) depth++;
        else if (depth === 0)
          spans.push({ start, end: j + 1, markup: source.slice(start, j + 1) });
      } else if (depth > 0 && --depth === 0)
        spans.push({ start, end: j + 1, markup: source.slice(start, j + 1) });
    }
    i = j + 1;
  }
  return spans;
}
export function replaceSvgSpan(
  source: string,
  span: SvgSpan,
  replacement: string,
) {
  if (source.slice(span.start, span.end) !== span.markup)
    throw Error("Source changed; select the SVG again.");
  if (!replacement.trim().startsWith("<svg"))
    throw Error("Replacement must be SVG");
  const result =
    source.slice(0, span.start) + replacement + source.slice(span.end);
  if (result.length > MAX_SOURCE) throw Error("Updated source exceeds 2 MB");
  return result;
}
export const escapeHtml = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export async function copySource(source: string) {
  if (!navigator.clipboard?.writeText)
    throw Error("Clipboard unavailable. Select and copy the source manually.");
  await navigator.clipboard.writeText(source);
}

/** Recover an unchanged SVG that moved because code before it was edited. Ambiguity is an error. */
export function rebaseSvgSpan(source: string, original: SvgSpan): SvgSpan {
  if (source.slice(original.start, original.end) === original.markup)
    return original;
  const matches = findSvgSpans(source).filter(
    (s) => s.markup === original.markup,
  );
  if (matches.length !== 1)
    throw Error(
      matches.length
        ? "SVG source is ambiguous; select and link it again."
        : "Linked SVG has changed; select and link it again.",
    );
  return matches[0];
}

/** Resolve a reference only within the explicitly selected folder inventory.
 * Never resolves URLs, absolute paths, drive paths or directory escapes.
 */
export function relativeSourcePath(file: string, href: string): string | null {
  let ref: string;
  try {
    ref = decodeURIComponent(href.split(/[?#]/, 1)[0]).trim();
  } catch {
    return null;
  }
  if (
    !ref ||
    /^(?:[a-z][a-z0-9+.-]*:|\/|\\)/i.test(ref) ||
    /[\\\u0000-\u001f]/.test(ref)
  )
    return null;
  const base = file.split("/").slice(0, -1);
  for (const part of ref.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (!base.length) return null;
      base.pop();
    } else base.push(part);
  }
  return base.join("/");
}
