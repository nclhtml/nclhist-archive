import { MAX_ANSWER_ROWS } from "../../../../functions/marking-scheme/juniorAnswerSheet.mjs";
import { juniorAnswerSheet } from "../juniorSections.js";
import {
  AnswerBlock, AnswerGroupTitle, AnswerLines, AnswerSheetEnd, AnswerSheetHead
} from "./AnswerSheetParts.jsx";
import { Words } from "./PaperFields.jsx";
import {
  ANSWERS, findAnswerEntry, hintCount, joinHintLine, MARKS, setHintLine, setSchemeAnswer, setSchemeRows, splitHintLine
} from "./juniorAnswers.js";
import { patchItem } from "./juniorEdits.js";
import { usePaper } from "./paperContext.js";

const HINT_EXAMPLE = "The author held a positive/negative* attitude. (*Circle the correct answer)";

/** Saves a number of lines. The number worked out from the marks is not saved, so it follows later mark changes. */
const setRows = (draft, sectionId, entry, rows) =>
  patchItem(draft, sectionId, entry.id, { answerRows: rows === entry.defaultRows ? undefined : rows });

const answerName = (group, entry) => group.title ? `${group.title} (${entry.label})` : `Question ${entry.label}`;
const lineField = row => `line${row}`;
const inkField = slot => `ms${slot}`;

/** Marking scheme wording: red, with black where the teacher chooses. Saved on the item it answers. */
function Ink({ sectionId, owner, slot, value, label, ...props }) {
  return <Words rich="ink" className="pv-ink" sectionId={sectionId} id={owner} field={inkField(slot)} value={value}
    label={label} maxLength={2000} set={(current, text) => setSchemeAnswer(current, sectionId, owner, slot, text)} {...props} />;
}

function Buttons({ more, fewer, canMore, canFewer }) {
  return <div className="pv-unprinted pv-scheme-buttons">
    <div className="pv-adds">
      <button type="button" className="pv-add" disabled={!canMore} onClick={more}>+ Line</button>
      <button type="button" className="pv-add" disabled={!canFewer} onClick={fewer}>− Line</button>
    </div>
  </div>;
}

/** An answer space on the answer sheet: a line of guidance can be typed in every ruled line. */
function SheetLines({ item }) {
  const { selection, edit, focusPlace } = usePaper();
  const { entry, sectionId, first } = item;
  const selected = selection?.id === entry.id && selection.pane === ANSWERS;
  const place = row => ({ sectionId, id: entry.id, field: lineField(row), pane: ANSWERS });
  const used = hintCount(entry);
  return <>
    <AnswerLines entry={entry} first={first} line={row => <Words sectionId={sectionId} id={entry.id} field={lineField(row)}
      value={entry.hints[row]} maxLength={500} label={`Guidance in line ${row + 1} of the answer space for ${entry.label}`}
      placeholder={selected && !used && row === 0 ? "Type guidance for students here (optional)" : ""}
      set={(current, text) => setHintLine(current, sectionId, entry, row, text)}
      onSplit={(before, after) => {
        if (entry.rows >= MAX_ANSWER_ROWS && used >= entry.rows) return;
        edit(current => {
          const next = splitHintLine(current, sectionId, entry, row, before, after);
          // Enter in the last line adds a line to the space.
          return row === entry.rows - 1 ? setRows(next, sectionId, entry, entry.rows + 1) : next;
        });
        focusPlace(place(row + 1), 0);
      }}
      onJoin={step => {
        if (step > 0 || !row) return;
        edit(current => joinHintLine(current, sectionId, entry, row));
        focusPlace(place(row - 1), entry.hints[row - 1].length);
      }} />} />
    {selected && <Buttons canMore={entry.rows < MAX_ANSWER_ROWS} canFewer={entry.rows > Math.max(1, used)}
      more={() => edit(current => setRows(current, sectionId, entry, entry.rows + 1))}
      fewer={() => edit(current => setRows(current, sectionId, entry, entry.rows - 1))} />}
  </>;
}

/** The same space in the marking scheme, with the answers written in its lines. */
function SchemeLines({ item }) {
  const { selection, edit, focusPlace } = usePaper();
  const { entry, sectionId, first } = item;
  const selected = selection?.id === entry.id && selection.pane === MARKS;
  return <>
    <AnswerLines entry={entry} first={first} scheme line={row => <Ink sectionId={sectionId} owner={entry.id} slot={row}
      value={entry.ink[row]} label={`Answer line ${row + 1} for ${entry.label}`}
      placeholder={selected && row === 0 && !entry.ink.some(Boolean) ? "Type the answer here" : ""}
      onSplit={() => {
        // Enter goes to the next line, adding one to the marking scheme at the end of the space.
        if (row === entry.rows - 1) {
          if (entry.rows >= MAX_ANSWER_ROWS) return;
          edit(current => setSchemeRows(current, sectionId, entry, entry.rows + 1));
        }
        focusPlace({ sectionId, id: entry.id, field: inkField(row + 1), pane: MARKS }, 0);
      }} />} />
    {selected && <Buttons canMore={entry.rows < MAX_ANSWER_ROWS} canFewer={entry.rows > 1}
      more={() => edit(current => setSchemeRows(current, sectionId, entry, entry.rows + 1))}
      fewer={() => edit(current => setSchemeRows(current, sectionId, entry, entry.rows - 1))} />}
  </>;
}

function SchemeBlock({ item }) {
  const { sectionId, block } = item;
  return <AnswerBlock block={block} scheme
    cell={box => <Ink sectionId={sectionId} owner={box.owner} slot={box.slot} value={box.value}
      label={`Answer ${box.label}`} />}
    slot={(sequence, i) => <Ink sectionId={sectionId} owner={sequence.owner} slot={i} value={sequence.values[i]}
      label={`Sequence ${sequence.label} position ${i + 1}`} className="pv-ink pv-as-letter" />} />;
}

export default function JuniorAnswerItem({ item }) {
  const { draft } = usePaper();
  const scheme = item.pane === MARKS;
  switch (item.type) {
    case "as-cover": return <AnswerSheetHead draft={draft} title={scheme ? "Marking Scheme" : "Answer Sheet"} />;
    case "as-block": return scheme ? <SchemeBlock item={item} /> : <AnswerBlock block={item.block} />;
    case "as-group": return <AnswerGroupTitle group={item.group} first={item.first} />;
    case "as-lines": return scheme ? <SchemeLines item={item} /> : <SheetLines item={item} />;
    default: return <AnswerSheetEnd />;
  }
}

/** Settings for the selected part of the answer sheet or marking scheme. */
export function AnswerSettings() {
  const { draft, selection, edit } = usePaper();
  const scheme = selection.pane === MARKS;
  const found = selection.sectionId !== "cover" && findAnswerEntry(juniorAnswerSheet(draft, { scheme }), selection.id);
  const title = scheme ? "Marking scheme" : "Answer sheet";
  const inkHelp = <p className="pv-hint">Answers are red. Select words and press <strong>Red</strong> to make them
    black, or red again.</p>;
  if (!found) return <>
    <h3>{title}</h3>
    <p>{selection.sectionId === "cover"
      ? "The heading and exam details are the same as the question paper. Change them on the question paper."
      : scheme
        ? "Type each answer in its box. The marking scheme gives every section its own boxes, even when students use the MC answer sheet."
        : "This part follows the question paper. Change the questions there and the answer sheet updates by itself."}</p>
    {scheme && selection.sectionId !== "cover" && <>
      {inkHelp}
      <p className="pv-hint">Use <strong>Check answers</strong> to highlight the letters you typed on the question paper.</p>
    </>}
  </>;

  const { group, entry } = found;
  const sectionId = selection.sectionId;
  if (scheme) return <>
    <h3>Marking scheme for {answerName(group, entry)}</h3>
    <label>Lines for the answer
      <input type="number" min={1} max={MAX_ANSWER_ROWS} step={1} value={entry.rows} onChange={event => {
        const rows = Number(event.target.value);
        if (Number.isInteger(rows) && rows >= 1 && rows <= MAX_ANSWER_ROWS) {
          edit(current => setSchemeRows(current, sectionId, entry, rows));
        }
      }} />
    </label>
    <p className="pv-hint">
      The answer sheet has {entry.sheetRows}. Lines added or removed here change the marking scheme only.{" "}
      {entry.rows !== entry.sheetRows && <button type="button"
        onClick={() => edit(current => setSchemeRows(current, sectionId, entry, entry.sheetRows))}>Use {entry.sheetRows}</button>}
    </p>
    <p className="pv-hint">Press Enter to go to the next line.</p>
    {inkHelp}
    <p className="pv-hint">Guidance from the answer sheet shows in black. Changing it here does not change the answer
      sheet. Lines you have not changed here follow the answer sheet.</p>
  </>;

  const used = hintCount(entry);
  return <>
    <h3>Answer space for {answerName(group, entry)}</h3>
    <label>Lines for the answer
      <input type="number" min={Math.max(1, used)} max={MAX_ANSWER_ROWS} step={1} value={entry.rows} onChange={event => {
        const rows = Number(event.target.value);
        if (Number.isInteger(rows) && rows >= Math.max(1, used) && rows <= MAX_ANSWER_ROWS) {
          edit(current => setRows(current, sectionId, entry, rows));
        }
      }} />
    </label>
    <p className="pv-hint">
      {entry.rows === entry.defaultRows ? "Worked out from the marks." : `The marks suggest ${entry.defaultRows}.`}{" "}
      {entry.rows !== entry.defaultRows && entry.defaultRows >= used && <button type="button"
        onClick={() => edit(current => setRows(current, sectionId, entry, entry.defaultRows))}>Use {entry.defaultRows}</button>}
    </p>
    <p className="pv-hint">To guide students, type in any line of the space, for example: {HINT_EXAMPLE}</p>
  </>;
}
