import { Check } from "./ItemSettings.jsx";
import { PRESETS } from "../markingSchemeModel.js";
import { usePaper } from "./paperContext.js";
import {
  firstAnswerPlace, removeEssayPoint, removeSchemePart, SCHEME, schemePart, setPreset
} from "./schemeEdits.js";
import {
  canRemove, essayList, canShareWording, findItem, moveItem, patchDraft, questionLabel, removeItem, setExam, setWorksheet
} from "./seniorEdits.js";
import {
  addColumn, addRow, cellArea, MAX_COLUMNS, MAX_ROWS, mergeCells, removeColumn, removeRow, splitCell
} from "./tableEdits.js";

const SOURCE_TYPES = { extract: "Extract in a box", table: "Table", picture: "Picture space" };

function EssaySettings() {
  const { draft, edit } = usePaper();
  const { exam } = draft;
  if (!exam) return null;
  if (exam.setup !== "twoEssay") return <p>Students choose two essays, worth 25 marks each.</p>;
  const input = (field, label, place, props) => <label>{label}
    <input value={exam[field]} data-opens-input={place && `essays:${place}`} {...props} onChange={event => {
      const value = event.target.value;
      edit(current => setExam(current, { [field]: value }), `essays:${field}`);
    }} />
  </label>;
  const number = max => ({ type: "number", min: 1, max, step: 1 });
  return <>
    {input("essayAttempts", "Essays students must answer", "attempts", number(exam.essays.length))}
    {input("essayMarks", "Marks for each essay", "marks", number(1000))}
    <fieldset>
      <legend>Weighting (optional)</legend>
      {input("dbqWeight", "Part A, DBQs (%)", "weights", number(99))}
      {input("essayWeight", "Part B, essays (%)", null, number(99))}
      <span className="pv-hint">Printed on the cover. Leave both blank to leave it out.</span>
    </fieldset>
  </>;
}

function TableSettings({ place, source }) {
  const { edit, selection, focusPlace } = usePaper();
  const cell = selection.field?.match(/^cell-(\d+)-(\d+)$/);
  const row = cell && Math.min(Number(cell[1]), source.rows - 1);
  const col = cell && Math.min(Number(cell[2]), source.columns - 1);
  const area = cell && cellArea(source, row, col);

  function change(update, nextRow = row, nextCol = col) {
    const next = update(source);
    if (!next || next === source) return;
    edit(draft => patchDraft(draft, place, next));
    const start = cellArea(next, Math.min(nextRow, next.rows - 1), Math.min(nextCol, next.columns - 1));
    focusPlace({ ...place, field: `cell-${start.row}-${start.col}` });
  }
  const button = (label, update, options = {}) => <button type="button" disabled={options.disabled}
    onClick={() => change(update, options.row, options.col)}>{label}</button>;
  const below = area && area.row + area.rowSpan;
  const after = area && area.col + area.colSpan;

  return <fieldset>
    <legend>Table</legend>
    <Check checked={source.headerRow} onChange={headerRow => edit(draft => patchDraft(draft, place, { headerRow }))}>
      Bold first row
    </Check>
    {!cell ? <p>Click a cell to add rows or columns, or to merge cells.</p> : <>
      <div className="pv-pair">
        {button("+ Row below", table => addRow(table, below), { row: below, disabled: source.rows >= MAX_ROWS })}
        {button("+ Column right", table => addColumn(table, after), { col: after, disabled: source.columns >= MAX_COLUMNS })}
        {button("Delete row", table => removeRow(table, row), { disabled: source.rows <= 1 })}
        {button("Delete column", table => removeColumn(table, col), { disabled: source.columns <= 1 })}
        {button("Merge right →", table => mergeCells(table, row, col, "right"), { disabled: !mergeCells(source, row, col, "right") })}
        {button("Merge down ↓", table => mergeCells(table, row, col, "down"), { disabled: !mergeCells(source, row, col, "down") })}
      </div>
      {(area.rowSpan > 1 || area.colSpan > 1) && button("Split merged cell", table => splitCell(table, row, col))}
      <span className="pv-hint">Tab moves to the next cell. Drag a column edge to change its width. Start a line with “- ” for a bullet.</span>
    </>}
  </fieldset>;
}

function SourceSettings({ place, source }) {
  const { edit, focusPlace } = usePaper();
  const update = (patch, group) => edit(draft => patchDraft(draft, place, patch), group);
  return <>
    <label>Type
      <select value={source.type} onChange={event => update({ type: event.target.value })}>
        {Object.entries(SOURCE_TYPES).map(([type, label]) => <option key={type} value={type}>{label}</option>)}
      </select>
    </label>
    {source.type === "table" && <TableSettings place={place} source={source} />}
    {source.type === "picture" && <label>Height: {Math.round(source.pictureHeight)} mm
      <input type="range" min={10} max={200} step={5} value={source.pictureHeight}
        onChange={event => update({ pictureHeight: Number(event.target.value) }, `${source.id}:height`)} />
    </label>}
    <Check checked={source.captionEnabled} onChange={captionEnabled => {
      update({ captionEnabled });
      if (captionEnabled) focusPlace({ ...place, field: "caption" });
    }}>Caption below the source</Check>
  </>;
}

const PART_NAMES = { level: "this level", group: "this heading and its answers", answer: "this answer" };

/** Settings for one question's marking scheme, shown when its scheme is selected. */
function SchemeSettings({ sectionId, block, name }) {
  const { edit, selection, select, notify } = usePaper();
  const part = schemePart(block, selection.field);
  return <>
    <nav aria-label="Part of" className="pv-breadcrumb">
      <button type="button" onClick={() => select({ sectionId, id: block.id })}>{name} on the paper</button>
    </nav>
    <h3>Marking scheme, {name.toLowerCase()}</h3>
    <label>Level descriptors
      <select value={block.presetMode} onChange={event => {
        const mode = event.target.value;
        edit(current => setPreset(current, block.id, mode));
        notify("Level descriptors replaced in both languages.", true);
      }}>
        <option value="auto">Automatic, from the marks</option>
        {Object.entries(PRESETS).map(([key, preset]) => <option key={key} value={key}>{preset.label}</option>)}
        <option value="none">No descriptors</option>
        <option value="custom" disabled>My own</option>
      </select>
    </label>
    {part && <button type="button" className="pv-delete" onClick={() => {
      edit(current => removeSchemePart(current, block.id, part));
      select({ sectionId, id: block.id, pane: SCHEME });
      notify(`Deleted ${PART_NAMES[part.type]}.`, true);
    }}>Delete {PART_NAMES[part.type]}</button>}
  </>;
}

function EssaySchemeSettings({ id, index }) {
  const { edit, selection, select, notify, language } = usePaper();
  const point = /^es-(?:point|head)\.(\d+)$/.exec(selection.field ?? "");
  return <>
    <h3>Marking scheme, essay {index + 1}</h3>
    {point && <button type="button" className="pv-delete" onClick={() => {
      edit(current => removeEssayPoint(current, id, Number(point[1]), language));
      select({ sectionId: "essays", id, pane: SCHEME });
      notify("Suggested point deleted.", true);
    }}>Delete this point</button>}
  </>;
}

function QuestionSettings({ sectionId, block }) {
  const { draft, insert, openScheme, edit, focusPlace } = usePaper();
  const onScheme = openScheme && (() => {
    const { draft: next, field } = firstAnswerPlace(draft, block.id);
    if (next !== draft) edit(() => next);
    openScheme();
    focusPlace({ sectionId, id: block.id, field, pane: SCHEME });
  });
  return <>
    {canShareWording(draft, block.id) && <button type="button" onClick={() => insert("shared")}>
      Add shared wording above (i), (ii)…</button>}
    {onScheme && <button type="button" onClick={onScheme}>Write its marking scheme →</button>}
  </>;
}

/** Only the settings that apply to the place being edited. */
export default function SeniorSettings() {
  const { draft, edit, selection, select, notify } = usePaper();
  if (!selection) return <p>Click any wording on the paper to change it. Settings for that part appear here.</p>;
  const { sectionId, id } = selection;
  if (sectionId === "cover") return <>
    <h3>Cover</h3>
    <p>Click the wording on the cover to change it. The full mark and instructions update by themselves.</p>
  </>;
  if (sectionId === "heading") return <>
    <h3>Worksheet heading</h3>
    <p>Click the title to change it. The score box adds up the marks.</p>
    <button type="button" className="pv-delete" onClick={() => {
      edit(current => setWorksheet(current, { enabled: false }));
      select(null);
      notify("Worksheet heading removed.", true);
    }}>Remove heading</button>
  </>;
  if (sectionId === "essays" && id === "essays") return <><h3>Essays</h3><EssaySettings /></>;

  const place = { sectionId, id };
  const essay = sectionId === "essays" ? essayList(draft).findIndex(item => item.id === id) : -1;
  if (selection.pane === SCHEME && essay >= 0) return <EssaySchemeSettings id={id} index={essay} />;
  const found = essay < 0 ? findItem(draft, id) : null;
  const dbq = found && `DBQ ${found.index + 1}`;
  const name = essay >= 0 ? `Essay ${essay + 1}` : found.source ? `Source ${found.source.label}`
    : found.question ? `Question ${questionLabel(found.group.questions, id)}`.trimEnd() : dbq;
  if (selection.pane === SCHEME && found?.question) return <SchemeSettings sectionId={sectionId} block={found.question} name={name} />;
  const parent = essay >= 0 ? { label: "Essays", id: "essays" }
    : found.source || found.question ? { label: dbq, id: sectionId } : null;

  function remove() {
    edit(current => removeItem(current, place));
    select(parent ? { sectionId, id: parent.id } : null);
    notify(found?.question || (found && !found.source) ? `${name} and its marking scheme deleted.`
      : found?.source ? `${name} deleted. Check questions that mention it: later letters have moved up.` : `${name} deleted.`, true);
  }
  const move = (label, delta) => <button type="button" disabled={moveItem(draft, place, delta) === draft}
    onClick={() => edit(current => moveItem(current, place, delta))}>{label}</button>;

  return <>
    {parent && <nav aria-label="Part of" className="pv-breadcrumb">
      <button type="button" onClick={() => select({ sectionId, id: parent.id })}>{parent.label}</button>
    </nav>}
    <h3>{name}</h3>
    {found?.source && <SourceSettings place={place} source={found.source} />}
    {found?.question && <QuestionSettings sectionId={sectionId} block={found.question} />}
    <div className="pv-row">{move("↑ Move up", -1)}{move("↓ Move down", 1)}</div>
    <button type="button" className="pv-delete" disabled={!canRemove(draft, place)} onClick={remove}
      title={canRemove(draft, place) ? undefined : "At least one is needed here"}>Delete {name}</button>
  </>;
}
