import { useRef } from "react";
type Props = {
  label: string;
  axis: "x" | "y";
  side: 1 | -1;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  reset: number;
};
export function DockResize({
  label,
  axis,
  side,
  value,
  min,
  max,
  onChange,
  reset,
}: Props) {
  const drag = useRef<{ start: number; size: number; id: number } | null>(null);
  const bound = (v: number) => Math.round(Math.min(max, Math.max(min, v)));
  return (
    <div
      className={"dock-resizer axis-" + axis}
      role="separator"
      aria-label={label}
      aria-orientation={axis === "x" ? "vertical" : "horizontal"}
      aria-valuenow={value}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      title={label + " · drag or arrow keys · double-click reset"}
      onPointerDown={(e) => {
        if (e.button !== 0 || drag.current) return;
        e.preventDefault();
        e.currentTarget.focus();
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = {
          start: axis === "x" ? e.clientX : e.clientY,
          size: value,
          id: e.pointerId,
        };
        e.currentTarget.dataset.dragging = "true";
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        onChange(
          bound(
            d.size + side * ((axis === "x" ? e.clientX : e.clientY) - d.start),
          ),
        );
      }}
      onPointerUp={(e) => {
        if (drag.current?.id !== e.pointerId) return;
        drag.current = null;
        delete e.currentTarget.dataset.dragging;
        if (e.currentTarget.hasPointerCapture(e.pointerId))
          e.currentTarget.releasePointerCapture(e.pointerId);
      }}
      onLostPointerCapture={(e) => {
        drag.current = null;
        delete e.currentTarget.dataset.dragging;
      }}
      onPointerCancel={(e) => {
        drag.current = null;
        delete e.currentTarget.dataset.dragging;
      }}
      onDoubleClick={() => onChange(bound(reset))}
      onKeyDown={(e) => {
        const key = e.key;
        let next: number | undefined;
        if (key === "Home") next = min;
        else if (key === "End") next = max;
        else if (key === "Enter") next = reset;
        else if (axis === "x" && (key === "ArrowLeft" || key === "ArrowRight"))
          next =
            value +
            (key === "ArrowRight" ? 1 : -1) * side * (e.shiftKey ? 40 : 10);
        else if (axis === "y" && (key === "ArrowUp" || key === "ArrowDown"))
          next =
            value +
            (key === "ArrowDown" ? 1 : -1) * side * (e.shiftKey ? 40 : 10);
        if (next !== undefined) {
          e.preventDefault();
          e.stopPropagation();
          onChange(bound(next));
        }
      }}
    />
  );
}
