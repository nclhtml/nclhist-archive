import { useEffect, useLayoutEffect, useRef } from "react";
import {
  changedEnd, isCurrent, placeCaret, plainText, readSelection, readText, writeText
} from "./editableText.js";
import {
  automaticMarks, isRichCurrent, parseRich, pastedMarks, pastedTable, readRich, saveRich, styleMark, toggleBold, writeRich
} from "./richText.js";

const NO_LABELS = [];
// Lets bold wording be moved between places on the page.
const OWN_FORMAT = "application/x-paper-wording";
export const BOLD_EVENT = "pv-bold";
// Switches marking scheme wording between red and black.
export const INK_EVENT = "pv-ink";

const readContent = (element, { rich, token }) =>
  rich ? readRich(element) : { text: readText(element, token), marks: "" };
const savedForm = (content, rich) => rich ? saveRich(content) : content.text;
const part = ({ text, marks }, start, end) => ({ text: text.slice(start, end), marks: marks.slice(start, end) });
const joined = (...parts) => ({ text: parts.map(item => item.text).join(""), marks: parts.map(item => item.marks).join("") });
const overLimit = (content, { rich, maxLength }) => savedForm(content, rich).length - maxLength;

function focusNeighbour(element, step) {
  const fields = [...element.closest("[data-paper]").querySelectorAll("[data-field]")];
  const next = fields[fields.indexOf(element) + step];
  if (!next) return false;
  next.focus();
  placeCaret(next, step > 0 ? 0 : readText(next, next.dataset.tokenText).length, next.dataset.tokenText);
  next.scrollIntoView({ block: "nearest" });
  return true;
}

function isEdgeLine(element, direction, offset, length) {
  if (offset === (direction < 0 ? 0 : length)) return true;
  const caret = window.getSelection().getRangeAt(0).getClientRects()[0];
  if (!caret) return false;
  const lines = element.getClientRects();
  const box = element.getBoundingClientRect();
  const lineHeight = caret.height * 0.75;
  return direction < 0
    ? caret.top - Math.min(box.top, lines[0].top) < lineHeight
    : Math.max(box.bottom, lines[lines.length - 1].bottom) - caret.bottom < lineHeight;
}

/**
 * One typing area on the page, holding the plain wording of one saved field.
 *
 * onSplit(before, after): Enter was pressed. Without it, Enter adds a line
 * (multiline) or moves to the next area.
 * onJoin(-1 | 1): Backspace at the start, or Delete at the end.
 * rich: see richText.js. automatic: also show the bold Word gives "one" and "two".
 * onTab(-1 | 1) returns true when it has moved the caret. onPasteTable(rows) is for table cells.
 */
export default function EditableText({
  fieldKey, value, onChange, label, placeholder = "", placeholderPrints = false, multiline = false, inline = false,
  maxLength = 2000, token, tokenLabels = NO_LABELS, rich, automatic = false,
  onSplit, onJoin, onTab, onPasteTable, onUndo, onRedo, onLimit, className = ""
}) {
  const root = useRef(null);
  const composing = useRef(false);
  const nextCaret = useRef(null);
  const latest = useRef(null);
  // Bold switched on or off with nothing selected: { at, mark } for the next typing there.
  const nextMark = useRef(null);
  const saved = plainText(value);
  const { text, marks } = rich ? parseRich(saved, rich) : { text: saved, marks: "" };
  const kinds = automatic ? automaticMarks({ text, marks }, rich) : marks;

  useLayoutEffect(() => {
    latest.current = {
      onChange, onSplit, onJoin, onPasteTable, onUndo, onRedo, onLimit, multiline, maxLength, token, rich, text
    };
    const element = root.current;
    // Redrawing would cancel a Chinese character that is still being composed.
    if (composing.current) return;
    const focused = document.activeElement === element;
    let caret = nextCaret.current;
    nextCaret.current = null;
    const current = rich ? isRichCurrent(element, text, kinds) : isCurrent(element, text, token, tokenLabels);
    if (!current) {
      const before = readText(element, token);
      caret ??= before === text ? readSelection(element, token)?.[1] ?? text.length : changedEnd(before, text);
      if (rich) writeRich(element, text, kinds);
      else writeText(element, text, token, tokenLabels);
    }
    if (focused && caret !== null) {
      const [start, end] = [caret].flat().map(offset => Math.min(offset, text.length));
      placeCaret(element, start, token, end);
    }
  });

  useEffect(() => {
    const element = root.current;

    function commit() {
      const { onChange, maxLength, onLimit, token, rich, text } = latest.current;
      let next = readContent(element, latest.current);
      if (!next.text) element.replaceChildren();
      const typing = nextMark.current;
      nextMark.current = null;
      if (typing) {
        const caret = readSelection(element, token)?.[1];
        const start = caret - (next.text.length - text.length);
        if (start === typing.at && caret > start) {
          next = joined(part(next, 0, start), { text: next.text.slice(start, caret), marks: typing.mark.repeat(caret - start) },
            part(next, caret));
        }
      }
      const extra = overLimit(next, latest.current);
      if (extra > 0) {
        next = part(next, 0, next.text.length - extra);
        onLimit(maxLength);
      }
      onChange(savedForm(next, rich));
    }

    function replace(start, end, inserted) {
      const { onChange, maxLength, onLimit, rich } = latest.current;
      const current = readContent(element, latest.current);
      const place = added => joined(part(current, 0, start), added, part(current, end));
      let added = typeof inserted === "string" ? { text: inserted, marks: "0".repeat(inserted.length) } : inserted;
      const extra = overLimit(place(added), latest.current);
      if (extra > 0) {
        added = part(added, 0, Math.max(0, added.text.length - extra));
        onLimit(maxLength);
      }
      nextCaret.current = start + added.text.length;
      onChange(savedForm(place(added), rich));
    }

    function bold() {
      const { onChange, token, rich } = latest.current;
      const range = readSelection(element, token);
      if (!rich || !range || composing.current) return;
      const [start, end] = range;
      const current = readContent(element, latest.current);
      const on = styleMark(rich);
      if (start === end) {
        const here = nextMark.current?.at === start ? nextMark.current.mark : current.marks[start - 1] ?? "0";
        nextMark.current = { at: start, mark: here === "0" ? on : "0" };
        return;
      }
      nextCaret.current = range;
      onChange(saveRich({ text: current.text, marks: toggleBold(current.marks, current.text, start, end, on) }));
    }
    // Ctrl+B is for bold only, not for the colour of marking scheme wording.
    const boldKey = () => { if (latest.current.rich !== "ink") bold(); };
    const ink = () => { if (latest.current.rich === "ink") bold(); };

    function beforeInput(event) {
      const { onSplit, onJoin, onUndo, onRedo, onLimit, multiline, maxLength, token } = latest.current;
      const type = event.inputType;
      if (type.startsWith("history")) {
        event.preventDefault();
        (type === "historyUndo" ? onUndo : onRedo)();
        return;
      }
      if (type === "formatBold" || type === "formatItalic") {
        event.preventDefault();
        boldKey();
        return;
      }
      if (type.startsWith("format") || type === "insertFromDrop" || type === "deleteByDrag") {
        event.preventDefault();
        return;
      }
      if (event.isComposing || type === "insertCompositionText") return;

      const [start, end] = readSelection(element, token) ?? [0, 0];
      const current = readText(element, token);
      if (type === "insertParagraph" || type === "insertLineBreak") {
        event.preventDefault();
        if (onSplit) onSplit(current.slice(0, start), current.slice(end));
        else if (multiline) replace(start, end, "\n");
        else focusNeighbour(element, 1);
      } else if (type.startsWith("delete") && start === end) {
        const backward = type.endsWith("Backward");
        if (start === (backward ? 0 : current.length)) {
          event.preventDefault();
          onJoin?.(backward ? -1 : 1);
        } else if (token && backward && current.endsWith(token, start)) {
          event.preventDefault();
          replace(start - token.length, start, "");
        } else if (token && !backward && current.startsWith(token, start)) {
          event.preventDefault();
          replace(start, start + token.length, "");
        }
      } else if (type === "insertText" && start === end &&
          overLimit(readContent(element, latest.current), latest.current) + (event.data?.length ?? 0) > 0) {
        event.preventDefault();
        onLimit(maxLength);
      }
    }

    function paste(event) {
      event.preventDefault();
      const { multiline, token, rich, onPasteTable } = latest.current;
      const clipboard = event.clipboardData;
      const table = onPasteTable && pastedTable(clipboard);
      if (table) {
        onPasteTable(table);
        return;
      }
      const [start, end] = readSelection(element, token) ?? [0, 0];
      const own = rich && rich !== "ink" && clipboard.getData(OWN_FORMAT);
      if (own) {
        const content = parseRich(own, "exam");
        if (!multiline) content.text = content.text.replaceAll("\n", " ");
        replace(start, end, { ...content, marks: rich === "exam" ? content.marks : content.marks.replaceAll("2", "3") });
        return;
      }
      let pasted = plainText(clipboard.getData("text/plain"));
      pasted = multiline ? pasted.replace(/\n+$/, "") : pasted.replace(/\s*\n\s*/g, " ").trim();
      replace(start, end, rich && rich !== "ink"
        ? { text: pasted, marks: pastedMarks(clipboard.getData("text/html"), pasted, rich) } : pasted);
    }

    function copy(event) {
      const { token, rich } = latest.current;
      const [start, end] = readSelection(element, token) ?? [0, 0];
      event.preventDefault();
      if (start === end) return;
      const copied = part(readContent(element, latest.current), start, end);
      event.clipboardData.setData("text/plain", copied.text);
      if (rich) event.clipboardData.setData(OWN_FORMAT, saveRich(copied));
      if (event.type === "cut") replace(start, end, "");
    }

    const startComposing = () => { composing.current = true; };
    const finishComposing = () => {
      composing.current = false;
      commit();
    };
    const input = () => { if (!composing.current) commit(); };
    const drop = event => event.preventDefault();

    const listeners = {
      beforeinput: beforeInput, input, paste, copy, cut: copy, drop,
      compositionstart: startComposing, compositionend: finishComposing, [BOLD_EVENT]: boldKey, [INK_EVENT]: ink
    };
    for (const [name, listener] of Object.entries(listeners)) element.addEventListener(name, listener);
    return () => {
      for (const [name, listener] of Object.entries(listeners)) element.removeEventListener(name, listener);
    };
  }, []);

  function moveBetweenAreas(event) {
    if (event.key === "Tab" && onTab?.(event.shiftKey ? -1 : 1)) {
      event.preventDefault();
      return;
    }
    const step = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[event.key];
    if (!step || event.nativeEvent.isComposing || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return;
    const selection = readSelection(root.current, token);
    if (!selection || selection[0] !== selection[1]) return;
    const vertical = event.key === "ArrowUp" || event.key === "ArrowDown";
    const atEdge = vertical
      ? isEdgeLine(root.current, step, selection[0], text.length)
      : selection[0] === (step < 0 ? 0 : text.length);
    if (atEdge && focusNeighbour(root.current, step)) event.preventDefault();
  }

  return (
    <span
      ref={root}
      role="textbox"
      tabIndex={0}
      contentEditable
      suppressContentEditableWarning
      spellCheck
      aria-label={label}
      aria-multiline={multiline}
      data-field={fieldKey}
      data-token-text={token}
      data-rich={rich}
      data-placeholder={placeholder}
      className={`pv-text${inline ? " is-inline" : ""}${placeholderPrints ? " prints-placeholder" : ""} ${className}`}
      onKeyDown={moveBetweenAreas}
    />
  );
}
