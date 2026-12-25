import { blankStatements, writtenInstruction, writtenMarksLabel } from "../../../functions/marking-scheme/juniorWritten.mjs";
import { makeWrittenItem } from "./markingSchemeModel.js";
import { revealPreviewItem } from "./livePreview.js";

export function WrittenEditor({ section, updateSection }) {
  const items = section.written ?? [];
  const sequencing = section.type === "chronology";
  const short = section.type === "short";
  const label = sequencing ? "sequence" : short ? "question" : "statement";
  const change = transform => updateSection(current => ({ written: transform(current.written ?? []) }));

  return <>
    {section.type === "blanks" && <p className="msg-note">Type <code>[blank]</code> wherever an answer belongs. Use it more than once in the same statement if needed.</p>}
    {items.map((item, index) => {
      const edit = patch => change(list => list.map(row => row.id === item.id ? { ...row, ...patch } : row));
      return <fieldset className="qp-section-editor" key={item.id}
        onFocus={event => revealPreviewItem(event.currentTarget, item.id)}>
        <legend>{label[0].toUpperCase() + label.slice(1)} {index + 1}</legend>
        {sequencing ? <>
          <label className="msg-field"><span>Topic</span>
            <input maxLength={2000} value={item.topic} onChange={event => edit({ topic: event.target.value })} />
          </label>
          {item.events.map((eventText, i) => <label className="msg-field" key={i}>
            <span>Event {"ABC"[i]}</span>
            <textarea rows={2} maxLength={2000} value={eventText} onChange={event =>
              edit({ events: item.events.map((text, j) => i === j ? event.target.value : text) })} />
          </label>)}
        </> : short ? <MarkedPromptFields item={item} edit={edit} marksRequired={items.length > 1} />
          : <label className="msg-field"><span>Statement with blanks</span>
          <textarea rows={3} maxLength={2000} value={item.statement}
            onChange={event => edit({ statement: event.target.value })} />
        </label>}
        <button type="button" onClick={() => change(list => list.filter(row => row.id !== item.id))}>
          Remove {label} {index + 1}
        </button>
      </fieldset>;
    })}
    <button type="button" disabled={items.length >= 100} onClick={() => change(list => [
      ...list, makeWrittenItem(section.type)
    ])}>+ Add {label}</button>
  </>;
}

export function WrittenPreview({ section, uniformTest }) {
  const items = section.written;
  const parts = section.type === "blanks" ? blankStatements(items) : null;
  return <>
    <p>{section.instruction || writtenInstruction(section.type, items.length)}</p>
    {items.map((item, i) => <div key={item.id} data-preview-id={item.id} className="msg-mc-question">
      <span>{i + 1}.</span>
      <div>
        {parts ? <div className="msg-written-text">{parts[i].map((part, j) => part.label
          ? <span key={j} className="msg-lettered-blank">{uniformTest ? part.label : `(${part.label})`}</span>
          : part.text)}</div> : section.type === "short" ? <MarkedPromptPreview item={item} /> : <>
          <strong>{item.topic}</strong>
          {item.events.map((event, j) => <div key={j} className="msg-written-text">{"ABC"[j]}. {event}</div>)}
        </>}
      </div>
    </div>)}
  </>;
}

export function MarkedPromptFields({ item, edit, promptLabel = "Question prompt", marksRequired = false }) {
  return <>
    <label className="msg-field"><span>{promptLabel}</span>
      <textarea rows={3} maxLength={2000} value={item.prompt}
        onChange={event => edit({ prompt: event.target.value })} />
    </label>
    <label className="msg-field"><span>Marks for this question ({marksRequired ? "required" : "optional"})</span>
      <input required={marksRequired} maxLength={120} value={item.marks} placeholder="3 or Similarity: 1 mark; Difference: 2 marks"
        onChange={event => edit({ marks: event.target.value })} />
    </label>
  </>;
}

export function MarkedPromptPreview({ item }) {
  const marks = writtenMarksLabel(item.marks);
  return <div className="msg-written-text msg-marked-prompt">
    {item.prompt.trimEnd()}
    {marks && <span className="msg-prompt-marks">{marks}</span>}
  </div>;
}
