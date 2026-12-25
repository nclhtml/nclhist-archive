import { useEffect, useId, useRef, useState } from "react";

/**
 * A button that opens a small panel under itself.
 * keepFocus leaves the caret on the page, so Insert knows where it was.
 */
export default function Popover({ label, title, className = "", keepFocus = false, closeOnPick = false, field, children }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const button = useRef(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    if (!keepFocus) root.current.querySelector(".pv-popover :is(input, select, button)")?.focus();
    const closeOutside = event => { if (!root.current.contains(event.target)) setOpen(false); };
    // With keepFocus the caret is still on the page, so Escape does not reach this panel.
    const closeOnEscape = event => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open, keepFocus]);

  function close() {
    setOpen(false);
    if (!keepFocus) button.current.focus();
  }

  return (
    <span
      ref={root}
      className="pv-popover-root"
      onMouseDown={keepFocus ? event => event.preventDefault() : undefined}
      onBlur={event => {
        if (open && event.relatedTarget && !root.current.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={event => {
        if (!open) return;
        if (event.key === "Escape" || (event.key === "Enter" && event.target.tagName === "INPUT")) {
          event.preventDefault();
          event.stopPropagation();
          close();
        }
      }}
    >
      <button ref={button} type="button" className={className} title={title}
        aria-expanded={open} aria-controls={open ? id : undefined} data-opens={field}
        onClick={() => setOpen(!open)}>
        {label}
      </button>
      {open && <span id={id} className="pv-popover" role="group" aria-label={title}
        onClick={closeOnPick ? event => { if (event.target.closest("button")) setOpen(false); } : undefined}>
        {children}
      </span>}
    </span>
  );
}
