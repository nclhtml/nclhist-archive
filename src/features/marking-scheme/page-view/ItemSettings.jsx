import { dbqQuestionLabel, juniorDbqLayout } from "../../../../functions/marking-scheme/juniorDbq.mjs";
import { matchingLayout, separateMatchingLayout } from "../../../../functions/marking-scheme/juniorMatching.mjs";
import { automaticInstruction, canUseMcSheet, firstQuestionNumber, isOutline, letter, usesMcSheet } from "../juniorSections.js";
import { matchingStart, moveMatchingBlock } from "../markingSchemeModel.js";
import { canRemove, findPath, findSection, patchItem, removeItem, removeSection, updateSection } from "./juniorEdits.js";
import { usePaper } from "./paperContext.js";

const LAYOUTS = { columns: "Two columns", table: "Table", figure: "Figure or map" };
const WRITTEN = { chronology: "Sequence", blanks: "Statement", short: "Question" };

function stepName(draft, section, path, position) {
  const { key, item, index } = path[position];
  const first = firstQuestionNumber(draft, draft.sections.indexOf(section));
  switch (key) {
    case "questions": return section.type === "mc" ? `Question ${(first ?? 1) + index}` : `Question ${dbqQuestionLabel(index)}`;
    case "subquestions": return `Sub-question ${dbqQuestionLabel(path[position - 1].index, index)}`;
    case "matching": return LAYOUTS[item.kind];
    case "answers": return `Item ${letter(index)}`;
    case "items": {
      const block = path[position - 1];
      return `Item ${block.item.labels === "letters" ? letter(index)
        : (matchingStart(section.matching, block.index, first) ?? 1) + index}`;
    }
    case "written": return `${WRITTEN[section.type]} ${index + 1}`;
    case "dbqSets": return `DBQ set ${index + 1}`;
    case "sources": return `Source ${juniorDbqLayout(section.dbqSets)[path[0].index].sources[index].label}`;
    default: return "Item";
  }
}

export function Check({ checked, onChange, disabled, children }) {
  return <label className="pv-check">
    <input type="checkbox" checked={checked} disabled={disabled} onChange={event => onChange(event.target.checked)} />
    <span>{children}</span>
  </label>;
}

function CoverSettings() {
  const { draft, edit } = usePaper();
  return <>
    <p>Click the wording on the cover to change it. The full mark and instructions update by themselves.</p>
    <Check checked={draft.useMcSheet} onChange={useMcSheet => edit(current => ({ ...current, useMcSheet }))}>
      Use a separate MC answer sheet
    </Check>
  </>;
}

function SectionSettings({ section, index }) {
  const { draft, edit, focusPlace } = usePaper();
  const update = patch => edit(current => updateSection(current, section.id, patch));
  const outline = isOutline(section);
  // The DBQ instruction is already shown as wording that can be edited.
  const automatic = section.type !== "dbq" && automaticInstruction(section);
  const onSheet = draft.useMcSheet && usesMcSheet(section);

  return <>
    {draft.useMcSheet && canUseMcSheet(section) && <Check checked={section.onMcSheet}
      onChange={onMcSheet => update({ onMcSheet })}>Answer on the MC answer sheet</Check>}
    {onSheet && outline && <label>Questions on the MC answer sheet
      <input type="number" min={1} max={100} step={1} value={section.questionCount} data-opens-input={`${section.id}:count`}
        onChange={event => update({ questionCount: event.target.value })} />
    </label>}
    {index > 0 && <Check checked={Boolean(section.pageBreakBefore)}
      onChange={pageBreakBefore => update({ pageBreakBefore })}>Start on a new page</Check>}
    {automatic && !onSheet && !section.instruction?.trim() && <button type="button" onClick={() => {
      update({ instruction: automatic });
      focusPlace({ sectionId: section.id, id: section.id, field: "instruction" });
    }}>Edit the automatic instruction</button>}
  </>;
}

function McSettings({ section, item, index }) {
  const { draft, edit } = usePaper();
  const update = patch => edit(current => patchItem(current, section.id, item.id, patch));
  const { source } = item;
  const updateSource = patch => update(current => ({ source: patch && { ...current.source, ...patch } }));
  const number = (firstQuestionNumber(draft, draft.sections.indexOf(section)) ?? 1) + index;

  return <>
    <fieldset>
      <legend>Options A to D</legend>
      {[[false, "Two columns, for short options"], [true, "One column, for long options"]].map(([value, label]) =>
        <label className="pv-check" key={label}>
          <input type="radio" name={`options-${item.id}`} checked={item.singleColumn === value}
            onChange={() => update({ singleColumn: value })} />
          <span>{label}</span>
        </label>)}
    </fieldset>
    <Check checked={Boolean(item.pageBreakBefore)} onChange={pageBreakBefore => update({ pageBreakBefore })}>
      Start on a new page
    </Check>
    {source && <fieldset>
      <legend>Source above this question</legend>
      <label>Used for
        <select value={source.span} onChange={event => updateSource({ span: Number(event.target.value) })}>
          {Array.from({ length: section.questions.length - index }, (_, i) =>
            <option key={i} value={i + 1}>{i ? `Questions ${number}–${number + i}` : `Question ${number} only`}</option>)}
        </select>
      </label>
      <Check checked={Boolean(source.photoPlaceholder || source.photo)}
        onChange={photoPlaceholder => updateSource({ photoPlaceholder, photo: null })}>Space for a photo</Check>
      {!source.instruction.includes("{questions}") && <button type="button"
        onClick={() => updateSource({ instruction: `${source.instruction.trimEnd()} {questions}`.trimStart() })}>
        Add automatic question numbers</button>}
      <button type="button" onClick={() => updateSource(null)}>Remove this source</button>
    </fieldset>}
    {item.photo && <button type="button" onClick={() => update({ photo: null })}>Remove the saved photo space</button>}
  </>;
}

function MatchingSettings({ section, item, index }) {
  const { edit, focusPlace } = usePaper();
  const update = patch => edit(current => patchItem(current, section.id, item.id, patch));
  const { first, suggested } = matchingLayout(section.matching)[index];
  const previous = section.matching[index - 1];
  const move = delta => edit(current => updateSection(current, section.id, target => ({
    matching: moveMatchingBlock(target.matching, index, delta)
  })));

  return <>
    {previous && !separateMatchingLayout(previous, item) && <Check checked={!first}
      onChange={linked => update({ startsNewSet: !linked })}>Goes with the table or figure above</Check>}
    {first && <Check checked={Boolean(item.reuseChoices)} onChange={reuseChoices => update({ reuseChoices })}>
      Choices may be used more than once
    </Check>}
    {item.kind === "table" && <>
      <label>Items are
        <select value={item.labels} onChange={event => update({ labels: event.target.value })}>
          <option value="numbers">Questions (1, 2, 3…)</option>
          <option value="letters" disabled={item.items.length > 26}>Choices (A, B, C…)</option>
        </select>
      </label>
      <label>Items in each row
        <select value={item.columns} onChange={event => update({ columns: Number(event.target.value) })}>
          {[1, 2, 3, 4].map(count => <option key={count}>{count}</option>)}
        </select>
      </label>
    </>}
    {suggested && !item.instruction?.trim() && <button type="button" onClick={() => {
      update({ instruction: suggested });
      focusPlace({ sectionId: section.id, id: item.id, field: "instruction" });
    }}>Edit the automatic instruction</button>}
    <div className="pv-row">
      <button type="button" disabled={!index} onClick={() => move(-1)}>↑ Move up</button>
      <button type="button" disabled={index === section.matching.length - 1} onClick={() => move(1)}>↓ Move down</button>
    </div>
  </>;
}

function PhotoCheck({ section, item }) {
  const { edit } = usePaper();
  return <Check checked={Boolean(item.photoPlaceholder || item.photo)} onChange={photoPlaceholder =>
    edit(current => patchItem(current, section.id, item.id, { photoPlaceholder, ...(item.photo ? { photo: null } : {}) }))}>
    Space for a photo
  </Check>;
}

function DbqSourceSettings({ section, item }) {
  const { focusPlace } = usePaper();
  const missing = [["extract", "Add an extract"], ["caption", "Add a caption"], ["glossary", "Add a glossary note"]]
    .filter(([field]) => !item[field]?.trim() && (field !== "extract" || item.photoPlaceholder));
  return <>
    <PhotoCheck section={section} item={item} />
    {missing.map(([field, label]) => <button type="button" key={field}
      onClick={() => focusPlace({ sectionId: section.id, id: item.id, field })}>{label}</button>)}
  </>;
}

function StepSettings({ section, step }) {
  const { focusPlace } = usePaper();
  const { key, item, index } = step;
  if (key === "questions" && section.type === "mc") return <McSettings section={section} item={item} index={index} />;
  if (key === "matching") return <MatchingSettings section={section} item={item} index={index} />;
  if (key === "items" || key === "answers") return <PhotoCheck section={section} item={item} />;
  if (key === "sources") return <DbqSourceSettings section={section} item={item} />;
  if (key === "questions" && item.subquestions.length > 0 && !item.prompt.trim()) {
    return <button type="button" onClick={() => focusPlace({ sectionId: section.id, id: item.id, field: "prompt" })}>
      Add shared wording above the sub-questions
    </button>;
  }
  return null;
}

/** Only the settings that apply to the place being edited. */
export default function ItemSettings() {
  const { draft, edit, selection, select, notify, onSectionRemoved } = usePaper();
  if (!selection) return <p>Click any wording on the paper to change it. Settings for that part appear here.</p>;
  if (selection.sectionId === "cover") return <><h3>Cover</h3><CoverSettings /></>;

  const section = findSection(draft, selection.sectionId);
  const index = draft.sections.indexOf(section);
  const path = findPath(section, selection.id);
  const step = path.at(-1);
  const sectionName = `Section ${letter(index)}`;
  const name = step ? stepName(draft, section, path, path.length - 1) : sectionName;
  const removable = step ? canRemove(step) : draft.sections.length > 1;

  function remove() {
    edit(current => step ? removeItem(current, section.id, step.item.id) : removeSection(current, section.id));
    if (!step) onSectionRemoved(section.id);
    select(step ? { sectionId: section.id, id: path.at(-2)?.item.id ?? section.id } : null);
    notify(`${name} deleted.`, true);
  }

  return <>
    {step && <nav aria-label="Part of" className="pv-breadcrumb">
      <button type="button" onClick={() => select({ sectionId: section.id, id: section.id })}>{sectionName}</button>
      {path.slice(0, -1).map(({ item }, i) => <button type="button" key={item.id}
        onClick={() => select({ sectionId: section.id, id: item.id })}>{stepName(draft, section, path, i)}</button>)}
    </nav>}
    <h3>{name}</h3>
    {step ? <StepSettings section={section} step={step} /> : <SectionSettings section={section} index={index} />}
    <button type="button" className="pv-delete" disabled={!removable} onClick={remove}
      title={removable ? undefined : "At least one is needed here"}>Delete {name}</button>
  </>;
}
