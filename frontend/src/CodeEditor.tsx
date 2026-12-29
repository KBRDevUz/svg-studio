import { useMemo, useRef, useState } from "react";
type Props = {
  label: string;
  value: string;
  change?: (s: string) => void;
  maxLength?: number;
  placeholder?: string;
  onSave?: () => void;
};
/** Native textarea editing (selection, IME, undo) with scroll-synchronized line numbers. */
export function CodeEditor({
  label,
  value,
  change,
  maxLength,
  placeholder,
  onSave,
}: Props) {
  const input = useRef<HTMLTextAreaElement>(null),
    gutter = useRef<HTMLDivElement>(null);
  const [findOpen, setFindOpen] = useState(false),
    [query, setQuery] = useState(""),
    [replacement, setReplacement] = useState(""),
    [message, setMessage] = useState("");
  const findRef = useRef<HTMLInputElement>(null);
  const [caret, setCaret] = useState({ line: 1, column: 1 });
  const lines = useMemo(
    () => Math.min(20000, value.split("\n").length),
    [value],
  );
  function locate() {
    const el = input.current;
    if (!el) return;
    const offset = el.selectionStart ?? 0,
      head = el.value.slice(0, offset),
      line = head.split("\n").length,
      column = offset - head.lastIndexOf("\n");
    setCaret({ line, column });
  }
  const matches = useMemo(() => {
    if (!query) return 0;
    let count = 0,
      at = 0;
    while ((at = value.indexOf(query, at)) >= 0) {
      count++;
      at += query.length;
    }
    return count;
  }, [value, query]);
  function openFind() {
    setFindOpen(true);
    requestAnimationFrame(() => findRef.current?.focus());
  }
  function findNext(back = false) {
    const el = input.current;
    if (!el || !query) return;
    let at = back
      ? el.selectionStart > 0
        ? value.lastIndexOf(query, el.selectionStart - 1)
        : -1
      : value.indexOf(query, el.selectionEnd);
    if (at < 0) at = back ? value.lastIndexOf(query) : value.indexOf(query);
    if (at < 0) {
      setMessage("No match");
      return;
    }
    el.focus();
    el.setSelectionRange(at, at + query.length);
    el.scrollTop = Math.max(
      0,
      (value.slice(0, at).split("\n").length - 3) * 19.2,
    );
    locate();
    setMessage("");
  }
  function replaceAll() {
    if (!change || !query || !matches) return;
    const length = value.length + (replacement.length - query.length) * matches;
    if (maxLength && length > maxLength) {
      setMessage("Replacement exceeds source size limit");
      return;
    }
    change(value.split(query).join(replacement));
    setMessage(matches + " occurrences replaced");
  }
  return (
    <div className="code-editor">
      {findOpen && (
        <div className="code-find advanced-toolbar">
          <input
            ref={findRef}
            aria-label={label + " find"}
            placeholder="Find text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setMessage("");
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                findNext(e.shiftKey);
              }
              if (e.key === "Escape") {
                e.stopPropagation();
                setFindOpen(false);
                input.current?.focus();
              }
            }}
          />
          <button
            className="sub-button"
            disabled={!matches}
            onClick={() => findNext(true)}
          >
            Previous
          </button>
          <button
            className="sub-button"
            disabled={!matches}
            onClick={() => findNext()}
          >
            Next
          </button>
          <span>{matches} matches</span>
          {change && (
            <>
              <input
                aria-label={label + " replacement"}
                placeholder="Replace with"
                value={replacement}
                onChange={(e) => setReplacement(e.target.value)}
              />
              <button
                className="sub-button"
                disabled={!matches}
                onClick={replaceAll}
              >
                Replace all
              </button>
            </>
          )}
          <button
            className="sub-button"
            onClick={() => {
              setFindOpen(false);
              input.current?.focus();
            }}
          >
            Close find
          </button>
          <span role="status">{message}</span>
        </div>
      )}

      <div className="code-editor-body">
        <div className="code-gutter" ref={gutter} aria-hidden="true">
          <pre>{Array.from({ length: lines }, (_, i) => i + 1).join("\n")}</pre>
        </div>
        <textarea
          ref={input}
          className="source-code"
          aria-label={label}
          value={value}
          readOnly={!change}
          maxLength={maxLength}
          placeholder={placeholder}
          spellCheck={false}
          wrap="off"
          onChange={(e) => {
            change?.(e.target.value);
            locate();
          }}
          onSelect={locate}
          onClick={locate}
          onScroll={(e) => {
            if (gutter.current)
              gutter.current.scrollTop = e.currentTarget.scrollTop;
          }}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
              e.preventDefault();
              e.stopPropagation();
              openFind();
              return;
            }
            if (
              (e.ctrlKey || e.metaKey) &&
              e.key.toLowerCase() === "s" &&
              onSave
            ) {
              e.preventDefault();
              e.stopPropagation();
              onSave();
              return;
            }
            if (e.key === "Tab" && change && !e.shiftKey) {
              e.preventDefault();
              e.stopPropagation();
              const el = e.currentTarget,
                start = el.selectionStart,
                end = el.selectionEnd;
              const next = value.slice(0, start) + "  " + value.slice(end);
              if (maxLength && next.length > maxLength) return;
              change(next);
              requestAnimationFrame(() => {
                el.setSelectionRange(start + 2, start + 2);
                locate();
              });
            }
          }}
        />
      </div>
      <div className="code-editor-status">
        <button className="sub-button" onClick={openFind}>
          Find / replace
        </button>
        <span>
          Ln {caret.line}, Col {caret.column}
        </span>
        <span>
          {lines >= 20000 ? "20,000+ lines" : lines + " lines"} ·{" "}
          {value.length.toLocaleString()} chars
        </span>
        {!change && <span>Read-only</span>}
      </div>
    </div>
  );
}
