import EditableText from "./EditableText.jsx";
import Popover from "./Popover.jsx";
import { richRuns, parseRich } from "./richText.js";
import { placeKey, usePaper } from "./paperContext.js";
import { writtenMarksLabel } from "../../../../functions/marking-scheme/juniorWritten.mjs";

/** An editable field of one item. set() is only needed when the field is not saved under its own name. */
export function Words({ sectionId, id, field, set, ...props }) {
  const page = usePaper();
  const key = placeKey({ id, field });
  return <EditableText
    {...props}
    fieldKey={key}
    onChange={text => page.edit(draft => set ? set(draft, text) : page.patch(draft, { sectionId, id }, { [field]: text }), key)}
    onUndo={page.undo}
    onRedo={page.redo}
    onLimit={limit => page.notify(`This box holds at most ${limit.toLocaleString("en-US")} characters.`)}
  />;
}

/** Automatic wording that contains **bold** or ***bold italic***. */
export function Bold({ children }) {
  const { text, marks } = parseRich(children, "exam");
  return richRuns(text, marks).map((run, i) =>
    run.mark === "0" ? run.text : <strong key={i} data-mark={run.mark}>{run.text}</strong>);
}

/** A value on the paper that opens a small form when it is clicked. */
export function ValueButton({ id, field, title, value, hint, children }) {
  return <Popover field={placeKey({ id, field })} title={title} className={`pv-value${value ? "" : " is-missing"}`}
    label={value || hint}>{children}</Popover>;
}

/** Wording the paper works out for itself. */
export function Locked({ children, why = "This is filled in automatically.", className = "" }) {
  return <span className={`pv-locked ${className}`} data-locked={why} title={why}>{children}</span>;
}

export function PhotoSpace({ figure = false }) {
  return <span className="pv-photo" data-locked="Paste your picture here after downloading the Word file.">
    {figure ? "Space for a figure or map." : "Space for a photo."} Paste your picture here in Word.
  </span>;
}

export function MarksButton({
  sectionId, id, value, name, required = true, format = writtenMarksLabel, maxLength = 120, example = "3",
  help = "Type a number, or a breakdown such as: Similarity: 1 mark; Difference: 2 marks"
}) {
  const page = usePaper();
  const shown = format(value);
  const key = placeKey({ id, field: "marks" });
  if (!shown && !required && page.selection?.id !== id) return null;
  return <Popover field={key} title={`Marks for ${name}`}
    className={`pv-value pv-marks${shown ? "" : " is-missing"}`} label={shown || "(add marks)"}>
    <label>Marks for {name}
      <input value={value} maxLength={maxLength} placeholder={example} onChange={event => {
        const marks = event.target.value;
        page.edit(draft => page.patch(draft, { sectionId, id }, { marks }), key);
      }} />
    </label>
    <span className="pv-hint">{help}</span>
  </Popover>;
}

export function SectionMarksButton({ section, name }) {
  const page = usePaper();
  const key = placeKey({ id: section.id, field: "marks" });
  return <Popover field={key} title={`Marks for ${name}`}
    className={`pv-value${section.marks ? "" : " is-missing"}`}
    label={section.marks ? `(${section.marks} ${Number(section.marks) === 1 ? "mark" : "marks"})` : "(add marks)"}>
    <label>Total marks for {name}
      <input type="number" min={1} max={1000} step={1} value={section.marks} onChange={event => {
        const marks = event.target.value;
        page.edit(draft => page.patch(draft, { sectionId: section.id, id: section.id }, { marks }), key);
      }} />
    </label>
  </Popover>;
}

/** Buttons shown on the page but not printed. */
export function AddButtons({ actions, onAdd, children }) {
  return <div className="pv-adds">
    {actions.map(({ kind, label }) => <button type="button" className="pv-add" key={kind} onClick={() => onAdd(kind)}>
      + {label}</button>)}
    {children}
  </div>;
}
