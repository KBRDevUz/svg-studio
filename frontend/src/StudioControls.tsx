import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type InputHTMLAttributes,
  type SelectHTMLAttributes,
} from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, X } from "lucide-react";
import { channels, fromChannels } from "./color";

const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n));

/** The real form control retains its value, label, keyboard focus and change event.
 * The popover is portalled so it never clips inside a scrolling inspector. */
function usePopover(width: number, height: number) {
  const anchor = useRef<HTMLSpanElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<CSSProperties>({});
  useLayoutEffect(() => {
    if (!open) return;
    const update = () => {
      const r = anchor.current?.getBoundingClientRect();
      if (!r) return;
      const w = Math.min(Math.max(width, r.width), innerWidth - 16);
      const below = innerHeight - r.bottom - 8;
      const above = r.top - 8;
      const up = below < Math.min(height, 220) && above > below;
      const maxHeight = Math.max(80, Math.min(height, up ? above : below));
      setPosition({
        left: clamp(r.left, 8, innerWidth - w - 8),
        width: w,
        maxHeight,
        ...(up ? { bottom: innerHeight - r.top + 4 } : { top: r.bottom + 4 }),
      });
    };
    update();
    const outside = (e: PointerEvent) => {
      if (
        !anchor.current?.contains(e.target as Node) &&
        !popup.current?.contains(e.target as Node)
      )
        setOpen(false);
    };
    const scroll = (e: Event) => {
      if (!popup.current?.contains(e.target as Node)) update();
    };
    document.addEventListener("pointerdown", outside, true);
    window.addEventListener("resize", update);
    document.addEventListener("scroll", scroll, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("resize", update);
      document.removeEventListener("scroll", scroll, true);
    };
  }, [open, width, height]);
  return { anchor, popup, open, setOpen, position };
}

export function StudioSelect({
  children,
  className = "",
  style,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  const p = usePopover(180, 320);
  const select = useRef<HTMLSelectElement>(null);
  const id = useId();
  const [items, setItems] = useState<
    { label: string; value: string; disabled: boolean; group: string }[]
  >([]);
  const [current, setCurrent] = useState("");
  const [active, setActive] = useState(-1);
  useLayoutEffect(() => {
    const el = select.current;
    if (!el) return;
    const next = [...el.options].map((o) => ({
      label: o.label,
      value: o.value,
      disabled:
        o.disabled ||
        !!(
          o.parentElement instanceof HTMLOptGroupElement &&
          o.parentElement.disabled
        ),
      group:
        o.parentElement instanceof HTMLOptGroupElement
          ? o.parentElement.label
          : "",
    }));
    setItems((old) =>
      JSON.stringify(old) === JSON.stringify(next) ? old : next,
    );
    setCurrent(el.value);
  }, [children, props.value, props.defaultValue]);
  const selected = items.findIndex((i) => i.value === current);
  const show = () => {
    if (!props.disabled) {
      setActive(Math.max(0, selected));
      p.setOpen(true);
    }
  };
  const choose = (index: number) => {
    const el = select.current,
      item = items[index];
    if (el && item && !item.disabled) {
      el.value = item.value;
      el.dispatchEvent(new Event("change", { bubbles: true }));
      setCurrent(el.value);
      p.setOpen(false);
      el.focus();
    }
  };
  useEffect(() => {
    if (p.open && active >= 0)
      document
        .getElementById(id + "-" + active)
        ?.scrollIntoView({ block: "nearest" });
  }, [p.open, active, id]);
  const step = (dir: number) => {
    let index = active;
    do {
      index += dir;
    } while (items[index]?.disabled);
    if (items[index]) setActive(index);
  };
  return (
    <span className={"studio-select " + className} style={style} ref={p.anchor}>
      <span className="select-caption" aria-hidden="true">
        {items[selected]?.label ?? String(props.value ?? "")}
        <ChevronDown size={13} />
      </span>
      <select
        {...props}
        ref={select}
        aria-expanded={p.open}
        aria-controls={p.open ? id : undefined}
        aria-activedescendant={
          p.open && active >= 0 ? id + "-" + active : undefined
        }
        onChange={(e) => {
          setCurrent(e.currentTarget.value);
          props.onChange?.(e);
        }}
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.focus();
          if (p.open) p.setOpen(false);
          else show();
        }}
        onClick={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          props.onKeyDown?.(e);
          if (e.defaultPrevented) return;
          if (e.key === "Tab") {
            p.setOpen(false);
            return;
          }
          if (e.key === "Escape" && p.open) {
            e.preventDefault();
            e.stopPropagation();
            p.setOpen(false);
            return;
          }
          if (
            ["ArrowDown", "ArrowUp", "Enter", " ", "Home", "End"].includes(
              e.key,
            )
          ) {
            e.preventDefault();
            e.stopPropagation();
            if (!p.open) {
              show();
              return;
            }
            if (e.key === "Enter" || e.key === " ") choose(active);
            else if (e.key === "Home")
              setActive(items.findIndex((i) => !i.disabled));
            else if (e.key === "End")
              setActive(items.findLastIndex((i) => !i.disabled));
            else step(e.key === "ArrowDown" ? 1 : -1);
          } else if (p.open && e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
            const index = items.findIndex(
              (i) =>
                !i.disabled &&
                i.label.toLowerCase().startsWith(e.key.toLowerCase()),
            );
            if (index >= 0) setActive(index);
            e.preventDefault();
            e.stopPropagation();
          }
        }}
      >
        {children}
      </select>
      {p.open &&
        createPortal(
          <div
            ref={p.popup}
            style={p.position}
            id={id}
            className="studio-popover select-popover"
            role="listbox"
            onPointerDown={(e) => e.preventDefault()}
          >
            {items.map((item, i) => (
              <div key={i}>
                {item.group && items[i - 1]?.group !== item.group && (
                  <div className="select-group">{item.group}</div>
                )}
                <button
                  type="button"
                  tabIndex={-1}
                  role="option"
                  aria-selected={selected === i}
                  disabled={item.disabled}
                  id={id + "-" + i}
                  className={active === i ? "highlighted" : ""}
                  onPointerMove={() => !item.disabled && setActive(i)}
                  onClick={() => choose(i)}
                >
                  <span>{item.label}</span>
                  {selected === i && <Check size={14} />}
                </button>
              </div>
            ))}
          </div>,
          p.anchor.current?.closest("dialog[open]") ?? document.body,
        )}
    </span>
  );
}

function normalizeColor(value: string) {
  try {
    return fromChannels("RGB", channels(value, "RGB"));
  } catch {
    return "#000000";
  }
}
const recentColors = [
  "#111318",
  "#ffffff",
  "#ff526f",
  "#f5a524",
  "#f5e65b",
  "#45c58a",
  "#37a9e9",
  "#9373ef",
];
export function ColorPicker({
  value,
  onChange,
  label = "Color",
  compact = false,
}: {
  value: string;
  onChange: (v: string) => void;
  label?: string;
  compact?: boolean;
}) {
  const normalized = normalizeColor(value);
  const [hue, setHue] = useState(() => channels(normalized, "HSV")[0]);
  const [draft, setDraft] = useState(normalized);
  const [history, setHistory] = useState<string[]>(() => {
    try {
      const list = JSON.parse(
        localStorage.getItem("svg-studio.recent-colors") || "[]",
      );
      return Array.isArray(list)
        ? list
            .filter(
              (v: unknown) => typeof v === "string" && /^#[\da-f]{6}$/i.test(v),
            )
            .slice(0, 12)
        : [];
    } catch {
      return [];
    }
  });
  const [h, s, v] = channels(normalized, "HSV");
  const effectiveHue = s > 0.2 && v > 0.2 ? h : hue;
  useEffect(() => {
    setDraft(normalized);
    if (s > 0.2 && v > 0.2) setHue(h);
  }, [normalized, h, s, v]);
  const commit = (color: string, remember = false) => {
    const next = normalizeColor(color);
    onChange(next);
    setDraft(next);
    if (remember) {
      const list = [next, ...history.filter((c) => c !== next)].slice(0, 12);
      setHistory(list);
      try {
        localStorage.setItem("svg-studio.recent-colors", JSON.stringify(list));
      } catch {}
    }
  };
  const hsv = (hh: number, ss: number, vv: number) => {
    setHue(hh);
    commit(fromChannels("HSV", [hh, ss, vv]));
  };
  const point = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    hsv(
      effectiveHue,
      clamp((e.clientX - r.left) / r.width, 0, 1) * 100,
      (1 - clamp((e.clientY - r.top) / r.height, 0, 1)) * 100,
    );
  };
  const applyHex = () => {
    if (/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(draft)) commit(draft, true);
    else setDraft(normalized);
  };
  return (
    <div
      className={"studio-color-picker" + (compact ? " compact" : "")}
      aria-label={label + " picker"}
    >
      <div
        className="saturation-plane"
        style={{
          backgroundColor: fromChannels("HSV", [effectiveHue, 100, 100]),
        }}
        aria-label="Saturation and brightness (arrow keys)"
        role="group"
        tabIndex={0}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          point(e);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) point(e);
        }}
        onPointerUp={(e) => {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }}
        onKeyDown={(e) => {
          const increment = e.shiftKey ? 10 : 1;
          if (!e.key.startsWith("Arrow")) return;
          e.preventDefault();
          e.stopPropagation();
          hsv(
            effectiveHue,
            clamp(
              s +
                (e.key === "ArrowRight"
                  ? increment
                  : e.key === "ArrowLeft"
                    ? -increment
                    : 0),
              0,
              100,
            ),
            clamp(
              v +
                (e.key === "ArrowUp"
                  ? increment
                  : e.key === "ArrowDown"
                    ? -increment
                    : 0),
              0,
              100,
            ),
          );
        }}
      >
        <i
          style={{ left: s + "%", top: 100 - v + "%", background: normalized }}
        />
      </div>
      <input
        className="hue-slider"
        type="range"
        min={0}
        max={359}
        step={1}
        aria-label="Hue"
        value={Math.round(effectiveHue) % 360}
        onChange={(e) => hsv(e.target.valueAsNumber, s, v)}
      />
      <div className="color-value-row">
        <span className="current-color" style={{ background: normalized }} />
        <input
          aria-label={label + " HEX value"}
          value={draft}
          maxLength={7}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={applyHex}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              applyHex();
            }
          }}
        />
        <button
          type="button"
          title="Remember color"
          onClick={() => commit(normalized, true)}
        >
          <Check size={16} />
        </button>
      </div>
      <div className="picker-swatches">
        {[...new Set([...history, ...recentColors])].map((c) => (
          <button
            type="button"
            title={c}
            aria-label={"Pick " + c}
            key={c}
            style={{ background: c }}
            onClick={() => commit(c, true)}
          />
        ))}
      </div>
    </div>
  );
}
export function StudioColor({
  className = "",
  style,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  const p = usePopover(252, 370);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const value = normalizeColor(
    String(props.value ?? props.defaultValue ?? "#000000"),
  );
  const label = props["aria-label"] || props.title || "Color";
  useEffect(() => {
    if (p.open)
      p.popup.current?.querySelector<HTMLElement>(".saturation-plane")?.focus();
  }, [p.open]);
  const change = (color: string) => {
    const el = input.current;
    if (!el) return;
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!.call(el, color);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  };
  return (
    <span className={"studio-color " + className} ref={p.anchor} style={style}>
      <span
        className="color-chip"
        style={{ background: value }}
        aria-hidden="true"
      />
      <input
        {...props}
        type="color"
        ref={input}
        value={value}
        onClick={(e) => {
          e.preventDefault();
          if (!props.disabled) p.setOpen(!p.open);
        }}
        onKeyDown={(e) => {
          if (e.key === " " || e.key === "Enter") {
            e.preventDefault();
            e.stopPropagation();
            p.setOpen(!p.open);
          } else if (e.key === "Escape" && p.open) {
            e.stopPropagation();
            p.setOpen(false);
          }
        }}
        aria-expanded={p.open}
        aria-controls={p.open ? id : undefined}
      />
      {p.open &&
        createPortal(
          <div
            className="studio-popover color-popover"
            role="dialog"
            aria-label={label + " picker"}
            ref={p.popup}
            style={p.position}
            id={id}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.stopPropagation();
                p.setOpen(false);
                input.current?.focus();
              }
            }}
          >
            <div className="popover-heading">
              <strong>{label}</strong>
              <button
                type="button"
                title="Close color picker"
                onClick={() => {
                  p.setOpen(false);
                  input.current?.focus();
                }}
              >
                <X size={14} />
              </button>
            </div>
            <ColorPicker
              value={value}
              onChange={change}
              label={label}
              compact
            />
          </div>,
          p.anchor.current?.closest("dialog[open]") ?? document.body,
        )}
    </span>
  );
}
