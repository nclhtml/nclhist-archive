import { useCallback, useMemo, useState } from "react";
import { groupLimit, importSummary, placeImportedDbqs, placesProblem } from "../dbqImport.js";
import { languageLabel } from "../markingSchemeModel.js";
import { ClipboardCheck } from "lucide-react";
import { BOLD_EVENT } from "./EditableText.jsx";
import PageEditor from "./PageEditor.jsx";
import SeniorFlowItem from "./SeniorFlowItem.jsx";
import SeniorSettings from "./SeniorSettings.jsx";
import { usePaper } from "./paperContext.js";
import { splitSheets } from "./pageLayout.js";
import {
  dbqLimit, essayList, findItem, hasEssayPart, insertItem, insertOptions, letterSources, paperGroups, patchDraft,
  sourcesInOrder
} from "./seniorEdits.js";
import { checkSenior, pageNumber, seniorCoverText, seniorFlow } from "./seniorPaper.js";
import {
  essayScheme, firstAnswerPlace, insertEssayPoint, insertSchemeItem, MAX_POINTS, SCHEME, schemeFlow, schemeInsertOptions
} from "./schemeEdits.js";

const renderItem = item => <SeniorFlowItem item={item} />;

/** Drops a selection whose item was deleted or undone, keeping its DBQ when possible. */
function resolve(draft, selection) {
  const { sectionId, id } = selection;
  if (sectionId === "cover") return draft.exam ? selection : null;
  if (sectionId === "heading") return !draft.exam && draft.paper.worksheet?.enabled ? selection : null;
  if (sectionId === "essays") {
    if (!hasEssayPart(draft)) return null;
    return id === "essays" || essayList(draft).some(essay => essay.id === id) ? selection : { sectionId, id: sectionId };
  }
  const found = findItem(draft, id);
  if (found) return found.group.section.id === sectionId ? selection : { ...selection, sectionId: found.group.section.id };
  return draft.paper.sections.some(section => section.id === sectionId) ? { sectionId, id: sectionId } : null;
}

function BoldButton() {
  const { language, notify } = usePaper();
  const name = language === "zh" ? "Bold" : "Bold italic";
  return <button type="button" title={`${name} (Ctrl+B)`} aria-label={name} onMouseDown={event => event.preventDefault()}
    onClick={() => {
      const field = document.activeElement?.closest("[data-rich]");
      if (field) field.dispatchEvent(new CustomEvent(BOLD_EVENT));
      else notify("Click in the wording first, or select the words to make bold.");
    }}><strong>{language === "zh" ? "B" : <em>B</em>}</strong></button>;
}

function LanguageSwitch({ languages, language, onChange }) {
  return <span className="pv-view-switch" role="group" aria-label="Wording shown">
    {languages.map(item => <button key={item} type="button" aria-pressed={item === language} lang={item === "zh" ? "zh-TW" : "en"}
      onClick={() => onChange(item)}>{languageLabel(item)}</button>)}
  </span>;
}

function LettersNotice() {
  const { edit, notify } = usePaper();
  return <div className="pv-banner" role="note">
    <span>The source letters do not follow the order of the paper. Word will change them to A, B, C…</span>
    <button type="button" onClick={() => {
      edit(letterSources);
      notify("Source letters updated, including the ones in question wording.", true);
    }}>Update letters</button>
  </div>;
}

/** Asks where the next imported DBQ goes. The DBQs on the page have "Put it here" buttons. */
function PlaceBanner() {
  const { placing, notify } = usePaper();
  const { item, count, chosen, canAdd, problem, cancel } = placing;
  const choose = place => placing.choose(place, notify);
  return <div className="pv-banner pv-place-banner" role="note">
    <span>
      <strong>Imported DBQ {item.index + 1} of {count}{item.topic && `: ${item.topic}`}</strong>
      {" "}({item.sources} source{item.sources === 1 ? "" : "s"}, {item.questions} question{item.questions === 1 ? "" : "s"}
      {item.scheme ? ", with marking scheme" : ""}). Click <em>Put it here</em> on the DBQ it replaces.
      {chosen > 0 && ` ${chosen} placed so far.`}
      {problem && <span className="pv-place-problem"> {problem}</span>}
    </span>
    <button type="button" disabled={!canAdd} onClick={() => choose({ type: "add" })}>Add as a new DBQ</button>
    <button type="button" onClick={() => choose({ type: "skip" })}>Leave it out</button>
    <button type="button" onClick={cancel}>Cancel import</button>
  </div>;
}

function SchemeButton({ open, onToggle }) {
  const { selection, draft, focusPlace, edit } = usePaper();
  return <button type="button" aria-pressed={open} className={open ? "is-on" : undefined}
    title="Show the marking scheme beside the question paper" onMouseDown={event => event.preventDefault()} onClick={() => {
      if (open) {
        onToggle(false);
        return;
      }
      onToggle(true);
      if (selection?.sectionId === "essays" && essayList(draft).some(essay => essay.id === selection.id)) {
        focusPlace({ sectionId: "essays", id: selection.id, field: "es-crit.0", pane: SCHEME });
        return;
      }
      const found = selection && findItem(draft, selection.id);
      const block = found?.question ?? found?.group.questions[0];
      if (!block) return;
      const { draft: next, field } = firstAnswerPlace(draft, block.id);
      if (next !== draft) edit(() => next);
      focusPlace({ sectionId: found.group.section.id, id: block.id, field, pane: SCHEME });
    }}>
    <ClipboardCheck size={17} aria-hidden="true" /> Marking scheme
  </button>;
}

/** DBQ practice (exam is null) and S4-S6 exams. languages are the ones the Word files use. */
export default function SeniorPageView({
  draft, history, languages, language, onLanguage, startAt, onSectionChange, placing, onPlacingDone, viewSwitch,
  schemeOpen = false, onToggleScheme
}) {
  const { exam, paper } = draft;
  const sheets = useMemo(() => splitSheets(seniorFlow(draft)), [draft]);
  const languageKey = languages.join();
  const hasDbqs = dbqLimit(draft) > 0;
  const hasScheme = hasDbqs || hasEssayPart(draft);
  const split = schemeOpen && hasScheme;
  // An essay worksheet is written and downloaded in one language at a time.
  const checkKey = draft.essays ? language : languageKey;
  const check = useCallback(value => checkSenior(value, checkKey.split(","), { scheme: split }), [checkKey, split]);
  const schemeSheets = useMemo(() => split ? splitSheets(schemeFlow(draft)) : null, [split, draft]);
  const syncTarget = useCallback(({ id, pane }) => {
    const essays = essayList(draft);
    if (essays.some(essay => essay.id === id)) return id;
    if (id === "essays") return essays[0]?.id;
    const found = findItem(draft, id);
    if (!found) return null;
    // A source or a DBQ's topic shows its first question's scheme.
    return pane === SCHEME ? id : found.question?.id ?? found.group.questions[0]?.id;
  }, [draft]);

  function insertGroups(selection) {
    const inScheme = selection?.pane === SCHEME;
    if (inScheme && essayList(draft).some(essay => essay.id === selection.id)) {
      const full = essayScheme(draft, selection.id, language).points.length >= MAX_POINTS;
      return [{ title: "In this marking scheme", options: [{ kind: "es-point", label: "Suggested point", disabled: full }] }];
    }
    const found = inScheme && findItem(draft, selection.id);
    if (!found?.question) return insertOptions(draft, selection);
    return [{ title: "In this marking scheme", options: schemeInsertOptions(found.question, selection.field) }];
  }

  function onInsert(current, selection, kind, caretAt) {
    if (kind === "es-point") {
      const result = insertEssayPoint(current, selection.id, selection.field, language);
      return result && { ...result, sectionId: "essays", id: selection.id, pane: SCHEME };
    }
    if (!kind.startsWith("ms-")) return insertItem(current, selection, kind, caretAt);
    const { draft: next, field } = insertSchemeItem(current, selection.id, selection.field, kind);
    return { draft: next, sectionId: selection.sectionId, id: selection.id, field, pane: SCHEME };
  }
  const [places, setPlaces] = useState([]);
  const [problem, setProblem] = useState("");
  const summary = useMemo(() => placing ? importSummary(placing.document) : [], [placing]);

  function finish(next, notify) {
    const reason = placesProblem(draft, placing.document, next);
    if (reason) {
      setPlaces([]);
      setProblem(`${reason} Start again from imported DBQ 1.`);
      return;
    }
    history.edit(current => placeImportedDbqs(current, placing.document, next));
    setPlaces([]);
    setProblem("");
    onPlacingDone();
    notify("Imported DBQs placed, with their marking scheme. Check them before downloading.", true);
  }

  const placingApi = placing && hasDbqs && summary.length > 0 && places.length < summary.length && {
    item: summary[places.length],
    count: summary.length,
    chosen: places.filter(place => place.type !== "skip").length,
    taken: places.flatMap(place => place.type === "replace" ? [place.sectionId] : []),
    canAdd: paperGroups(draft).length + places.filter(place => place.type === "add").length < groupLimit(exam),
    problem,
    choose(place, notify) {
      const next = [...places, place];
      if (next.length < summary.length) setPlaces(next);
      else finish(next, notify);
    },
    cancel() {
      setPlaces([]);
      setProblem("");
      onPlacingDone();
    }
  };
  const jumps = [
    ...(exam ? [{ value: "cover", label: "Cover" }] : paper.worksheet?.enabled ? [{ value: "heading", label: "Heading" }] : []),
    ...(hasDbqs ? paper.sections.map((section, i) => ({ value: section.id, label: `DBQ ${i + 1}` })) : []),
    ...(hasEssayPart(draft) ? [{ value: "essays", label: "Essays" }] : [])
  ];

  return <PageEditor draft={draft} history={history} sheets={sheets} renderItem={renderItem} settings={<SeniorSettings />}
    language={language} resolve={resolve} patch={patchDraft} check={check}
    insertGroups={insertGroups} onInsert={onInsert} second={split ? {
      pane: SCHEME, label: "Marking scheme", sheets: schemeSheets,
      footer: exam && { label: seniorCoverText(draft, language).scheme.footer, page: (number, total) => pageNumber(language, number, total) }
    } : null} syncTarget={syncTarget}
    onOpenIssue={issue => { if (issue.language) onLanguage(issue.language); }}
    jumps={jumps} jumpTo={value => ({ sectionId: value, id: value })} jumpValue={selection => selection?.sectionId ?? jumps[0].value}
    footer={exam && {
      label: seniorCoverText(draft, language).footer, page: (number, total) => pageNumber(language, number, total)
    }}
    tools={<>
      <BoldButton />
      {hasScheme && onToggleScheme && <SchemeButton open={split} onToggle={onToggleScheme} />}
      {languages.length > 1 && <LanguageSwitch languages={languages} language={language} onChange={onLanguage} />}
    </>}
    banner={<>
      {placingApi && <PlaceBanner />}
      {hasDbqs && !sourcesInOrder(draft) && <LettersNotice />}
    </>}
    viewSwitch={viewSwitch} startAt={startAt && { sectionId: startAt, id: startAt }} onSectionChange={onSectionChange}
    extra={{ placing: placingApi, openScheme: onToggleScheme && (() => onToggleScheme(true)) }} />;
}
