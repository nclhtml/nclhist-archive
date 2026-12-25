import { useRef } from "react";

/** An edge that can be dragged, or moved with the arrow keys. onMove gets the distance in pixels. */
export default function DragEdge({ label, value, vertical = false, className, style, onMove }) {
  const last = useRef(null);
  const at = event => vertical ? event.clientX : event.clientY;
  const step = { [vertical ? "ArrowLeft" : "ArrowUp"]: -8, [vertical ? "ArrowRight" : "ArrowDown"]: 8 };

  return <span role="separator" tabIndex={0} aria-orientation={vertical ? "vertical" : "horizontal"} aria-label={label}
    aria-valuenow={Math.round(value)} title={`${label}: drag, or use the arrow keys`} className={`pv-drag ${className}`} style={style}
    onPointerDown={event => {
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      last.current = at(event);
    }}
    onPointerMove={event => {
      if (last.current === null) return;
      const moved = at(event) - last.current;
      if (!moved) return;
      last.current = at(event);
      // Shrunken pages move less on the page than the pointer moves on the screen.
      const parent = event.currentTarget.parentElement;
      const scale = parent.getBoundingClientRect().width / parent.offsetWidth || 1;
      onMove(moved / scale, parent);
    }}
    onClick={event => event.stopPropagation()}
    onLostPointerCapture={() => { last.current = null; }}
    onKeyDown={event => {
      if (!step[event.key]) return;
      event.preventDefault();
      onMove(step[event.key], event.currentTarget.parentElement);
    }} />;
}
