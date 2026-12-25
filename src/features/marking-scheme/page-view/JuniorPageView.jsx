import { useCallback, useMemo, useState } from "react";
import { Eraser, FileSpreadsheet, Highlighter } from "lucide-react";
import { letter, sectionTitle } from "../juniorSections.js";
import { JUNIOR_SECTION_TYPES } from "../markingSchemeModel.js";
import ItemSettings from "./ItemSettings.jsx";
import JuniorAnswerItem, { AnswerSettings } from "./JuniorAnswerItem.jsx";
import { INK_EVENT } from "./EditableText.jsx";
import {
  ANSWERS, answerFlow, answerFooter, answerKey, answerTarget, clearScheme, hasScheme, MARKS
} from "./juniorAnswers.js";
import { usePaper } from "./paperContext.js";
import JuniorFlowItem from "./JuniorFlowItem.jsx";
import PageEditor from "./PageEditor.jsx";
import {
  findPath, findSection, insertItem, insertOptions, insertSection, NEW_SECTION, patchItem
} from "./juniorEdits.js";
import { checkPaper, juniorCoverText, paperFlow } from "./juniorPaper.js";
import { splitSheets } from "./pageLayout.js";

const BLANK = "[blank]";
const COVER = { sectionId: "cover", id: "cover" };

/** Drops a selection whose item was deleted or undone, keeping its section when possible. */
function resolve(draft, selection) {
  if (selection.sectionId === "cover") return selection;
  const section = findSection(draft, selection.sectionId);
  if (!section) return null;
  if (selection.id === section.id || findPath(section, selection.id).length) return selection;
  return { sectionId: section.id, id: section.id };
}

function insertBlank(draft, { sectionId, id }, caretAt) {
  const { item } = findPath(findSection(draft, sectionId), id).at(-1);
  const place = { sectionId, id: item.id, field: "statement" };
  const [start, end] = caretAt(place) ?? [item.statement.length, item.statement.length];
  return {
    ...place,
    caret: start + BLANK.length,
    draft: patchItem(draft, sectionId, item.id, {
      statement: item.statement.slice(0, start) + BLANK + item.statement.slice(end)
    })
  };
}

function onInsert(draft, at, kind, caretAt) {
  if (kind.startsWith(NEW_SECTION)) return insertSection(draft, at?.sectionId, kind.slice(NEW_SECTION.length));
  return kind === "blank" ? insertBlank(draft, at, caretAt) : insertItem(draft, at.sectionId, at.id, kind);
}

const patch = (draft, { sectionId, id }, change) => patchItem(draft, sectionId, id, change);
const onSheet = pane => pane === ANSWERS || pane === MARKS;
const renderItem = item => onSheet(item.pane) ? <JuniorAnswerItem item={item} /> : <JuniorFlowItem item={item} />;
const pageNumber = (number, total) => `Page ${number} of ${total}`;

function Settings() {
  const { selection } = usePaper();
  return onSheet(selection?.pane) ? <AnswerSettings /> : <ItemSettings />;
}

const keepFocus = event => event.preventDefault();

function AnswerSheetButton({ open, onToggle }) {
  return <button type="button" aria-pressed={open} className={open ? "is-on" : undefined}
    title="Show the answer sheet and marking scheme beside the question paper" onMouseDown={keepFocus}
    onClick={() => onToggle(!open)}>
    <FileSpreadsheet size={17} aria-hidden="true" /> Answer sheet
  </button>;
}

/** Which document is beside the question paper. */
function SheetSwitch({ pane, onChange }) {
  return <span className="pv-view-switch" role="group" aria-label="Shown beside the paper">
    {[[ANSWERS, "Answer sheet"], [MARKS, "Marking scheme"]].map(([value, label]) =>
      <button key={value} type="button" aria-pressed={pane === value} onMouseDown={keepFocus}
        onClick={() => onChange(value)}>{label}</button>)}
  </span>;
}

function RedButton() {
  const { notify } = usePaper();
  return <button type="button" className="pv-red-button" title="Make the selected words red or black"
    onMouseDown={keepFocus} onClick={() => {
      const field = document.activeElement?.closest("[data-rich=ink]");
      if (field) field.dispatchEvent(new CustomEvent(INK_EVENT));
      else notify("Select words in the marking scheme first, then press Red to switch them between red and black.");
    }}><span aria-hidden="true">A</span> Red</button>;
}

/** Empties the whole marking scheme, after asking, so it can be written again from the answer sheet. */
function ClearButton() {
  const { draft, edit, notify } = usePaper();
  return <button type="button" onMouseDown={keepFocus} title="Remove every answer from the marking scheme"
    onClick={() => {
      if (!hasScheme(draft)) {
        notify("The marking scheme is already empty.");
        return;
      }
      if (!window.confirm("Are you sure you want to clear the whole marking scheme?\n\nEvery answer, colour change " +
          "and marking-scheme line count in this paper will be removed. The question paper and answer sheet stay " +
          "as they are.")) return;
      edit(clearScheme);
      notify("Marking scheme cleared.", true);
    }}><Eraser size={17} aria-hidden="true" /> Clear marking scheme</button>;
}

function CheckButton({ on, onToggle }) {
  return <button type="button" aria-pressed={on} className={on ? "is-on" : undefined} onMouseDown={keepFocus}
    title="Highlight the marking scheme's multiple-choice and matching answers on the question paper. Nothing is printed."
    onClick={() => onToggle(!on)}><Highlighter size={17} aria-hidden="true" /> Check answers</button>;
}
const jumpTo = id => id === "cover" ? COVER : { sectionId: id, id };

export default function JuniorPageView({
  draft, history, startAt, onSectionChange, onSectionRemoved, viewSwitch, answersOpen = false, onToggleAnswers
}) {
  const sheets = useMemo(() => splitSheets(paperFlow(draft)), [draft]);
  const [pane, setPane] = useState(ANSWERS);
  const [checking, setChecking] = useState(false);
  const scheme = answersOpen && pane === MARKS;
  const answers = useMemo(() => answersOpen ? answerFlow(draft, pane) : null, [answersOpen, draft, pane]);
  const answerSheets = useMemo(() => answers && splitSheets(answers), [answers]);
  const syncTarget = useCallback(({ id }, toPane) => onSheet(toPane) ? answerTarget(draft, answers ?? [], id) : id,
    [draft, answers]);
  const key = useMemo(() => scheme && checking ? answerKey(draft) : null, [scheme, checking, draft]);
  const footer = juniorCoverText(draft).footer;

  function insertGroups(selection) {
    const section = selection && findSection(draft, selection.sectionId);
    return [
      // The answer sheet follows the paper, so nothing is offered beside its settings.
      ...(section ? [{ title: `In ${sectionTitle(section)}`, here: !onSheet(selection.pane),
        options: insertOptions(section, selection.id) }] : []),
      {
        title: `New section${section ? " after this one" : ""}`,
        options: Object.entries(JUNIOR_SECTION_TYPES).map(([type, label]) =>
          ({ kind: NEW_SECTION + type, label, disabled: draft.sections.length >= 26 }))
      }
    ];
  }

  return <PageEditor draft={draft} history={history} sheets={sheets} renderItem={renderItem} settings={<Settings />}
    resolve={resolve} patch={patch} insertGroups={insertGroups} onInsert={onInsert} check={checkPaper}
    jumps={[{ value: "cover", label: "Cover" }, ...draft.sections.map((item, index) =>
      ({ value: item.id, label: `Section ${letter(index)}: ${sectionTitle(item)}` }))]}
    jumpTo={jumpTo} jumpValue={selection => selection?.sectionId ?? "cover"}
    footer={{ label: footer, page: pageNumber }}
    second={answerSheets && { pane, label: scheme ? "Marking scheme" : "Answer sheet", sheets: answerSheets,
      footer: { label: answerFooter(footer, pane), page: pageNumber } }} syncTarget={syncTarget}
    tools={onToggleAnswers && <>
      <AnswerSheetButton open={answersOpen} onToggle={onToggleAnswers} />
      {answersOpen && <SheetSwitch pane={pane} onChange={setPane} />}
      {scheme && <RedButton />}
      {scheme && <CheckButton on={checking} onToggle={setChecking} />}
      {scheme && <ClearButton />}
    </>}
    startAt={startAt && jumpTo(startAt)} onSectionChange={onSectionChange} viewSwitch={viewSwitch}
    extra={{ onSectionRemoved, answerKey: key }} />;
}
