import { useCallback, useRef, useState } from "react";
import { juniorMcContent } from "../../../functions/marking-scheme/juniorLabels.mjs";
import { revealPreviewItem } from "./livePreview.js";
import { DraftCoverPreview } from "./QuestionPaper.jsx";
import { MatchingEditor, MatchingPreview, PhotoSpace, SourceEditor, SourcePreview } from "./JuniorSources.jsx";
import { WrittenEditor, WrittenPreview } from "./JuniorWritten.jsx";
import { DbqEditor, DbqPreview } from "./JuniorDbq.jsx";
import EditorGroupNavigation from "./EditorGroupNavigation.jsx";
import { useEditorGroupNavigation } from "./useEditorGroupNavigation.js";
import { juniorEditorGroups } from "./editorGroups.js";
import {
  JUNIOR_EXAM_TITLES, JUNIOR_SECTION_TYPES, juniorExamDuration, juniorQuestionCount, makeJuniorQuestion, makeJuniorSection,
  removeJuniorQuestion
} from "./markingSchemeModel.js";
import {
  canUseMcSheet, CUSTOM_TITLE, firstQuestionNumber, isOutline, isWritten, juniorExportRequest, juniorTitle, letter,
  sectionInstruction, setJuniorForm, setJuniorTitle, usesMcSheet
} from "./juniorSections.js";
import { AnswerSheetEditor, AnswerSheetPreview } from "./JuniorAnswerSheet.jsx";
import JuniorPageView from "./page-view/JuniorPageView.jsx";
import ViewSwitch from "./page-view/ViewSwitch.jsx";
import { useDraftHistory } from "./page-view/useDraftHistory.js";
import { useEditorView } from "./page-view/useEditorView.js";

const part = index => `Part ${letter(index)}`;

function InputField({ label, ...props }) {
  return <label className="msg-field"><span>{label}</span><input {...props} /></label>;
}

function CoverEditor({ draft, setDraft }) {
  const { cover, titleChoice, customTitle, duration } = draft;
  const preset = juniorExamDuration(cover.form, titleChoice);

  function updateCover(key, value) {
    setDraft(previous => ({ ...previous, cover: { ...previous.cover, [key]: value } }));
  }

  return (
    <>
      <div className="msg-form-grid">
        <InputField label="School name" maxLength={180} value={cover.schoolEn}
          onChange={event => updateCover("schoolEn", event.target.value)} />
        <label className="msg-field">
          <span>Examination title</span>
          <select value={titleChoice} onChange={event => {
            const choice = event.target.value;
            setDraft(previous => setJuniorTitle(previous, choice));
          }}>
            {JUNIOR_EXAM_TITLES.map(title => <option key={title}>{title}</option>)}
            <option value={CUSTOM_TITLE}>Manual input</option>
          </select>
        </label>
        {titleChoice === CUSTOM_TITLE && (
          <InputField label="Custom examination title" maxLength={180} value={customTitle}
            onChange={event => setDraft(previous => ({ ...previous, customTitle: event.target.value }))} />
        )}
        <label className="msg-field">
          <span>Form</span>
          <select value={cover.form} onChange={event => {
            const form = event.target.value;
            setDraft(previous => setJuniorForm(previous, form));
          }}>
            {["S1", "S2", "S3"].map(form => <option key={form}>{form}</option>)}
          </select>
        </label>
        <InputField label="Academic year" maxLength={40} placeholder="2026-2027" value={cover.academicYear}
          onChange={event => updateCover("academicYear", event.target.value)} />
        <InputField label="Exam date" type="date" value={cover.date}
          onChange={event => updateCover("date", event.target.value)} />
        <InputField label="Starting time" type="time" value={cover.startTime}
          onChange={event => updateCover("startTime", event.target.value)} />
        <InputField label="Time allowed (minutes)" type="number" min={1} max={1439} step={1} value={duration}
          onChange={event => setDraft(previous => ({ ...previous, duration: event.target.value }))} />
      </div>
      <p className="msg-note">
        {preset ? `The timetable suggests ${preset} minutes for this form and title. You can override it.`
          : "No timetable duration is specified for this combination. Enter the time allowed."}
        {" "}The cover calculates the end time from the starting time and duration.
      </p>
    </>
  );
}

function MultipleChoiceEditor({ section, firstNumber, updateSection, visibleIds, select }) {
  function updateQuestion(id, patch) {
    updateSection(current => ({
      questions: current.questions.map(question => question.id === id
        ? { ...question, ...(typeof patch === "function" ? patch(question) : patch) } : question)
    }));
  }

  return (
    <>
      <p className="msg-note">
        Write the question on the first line. Press Enter to add statements: each extra line becomes its
        own indented (i), (ii), (iii) statement. Then enter options A to D.
      </p>
      {firstNumber === null && (
        <p className="msg-note">Set the question counts for earlier MC answer sheet sections to show final question numbers.</p>
      )}
      {section.questions.map((question, index) => {
        if (visibleIds && !visibleIds.includes(question.id)) return null;
        const number = (firstNumber ?? 1) + index;
        return (
          <fieldset className="qp-section-editor" key={question.id}
            onFocus={event => revealPreviewItem(event.currentTarget, question.id)}>
            <legend>Question {number}</legend>
            <SourceEditor source={question.source} number={number} available={section.questions.length - index}
              update={patch => updateQuestion(question.id, current => ({
                source: patch ? { ...current.source, ...patch } : null
              }))} />
            <label className="msg-field">
              <span>Question {number} prompt</span>
              <textarea rows={4} maxLength={4000} value={question.prompt}
                onChange={event => updateQuestion(question.id, { prompt: event.target.value })} />
            </label>
            {question.photo && <div className="msg-actions">
              <span className="msg-note">The saved inline photo exports as a placeholder.</span>
              <button type="button" onClick={() => updateQuestion(question.id, { photo: null })}>
                Remove saved inline photo
              </button>
            </div>}
            {question.continuation && <label className="msg-field">
              <span>Previously saved continuation</span>
              <textarea rows={2} maxLength={2000} value={question.continuation}
                onChange={event => updateQuestion(question.id, { continuation: event.target.value })} />
            </label>}
            <div className="msg-form-grid">
              {question.options.map((option, optionIndex) => (
                <InputField key={optionIndex} label={`Option ${letter(optionIndex)}`} maxLength={1000} value={option}
                  onChange={event => updateQuestion(question.id, {
                    options: question.options.map((value, i) => i === optionIndex ? event.target.value : value)
                  })} />
              ))}
            </div>
            <div className="msg-actions">
              <label className="msg-checkbox">
                <input type="checkbox" checked={question.singleColumn}
                  onChange={event => updateQuestion(question.id, { singleColumn: event.target.checked })} />
                <span>Stack the options in one column</span>
              </label>
              <button type="button" disabled={section.questions.length === 1}
                onClick={() => updateSection(current => ({
                  questions: removeJuniorQuestion(current.questions, question.id)
                }))}>
                Remove question {number}
              </button>
            </div>
          </fieldset>
        );
      })}
      <button type="button" disabled={section.questions.length >= 100}
        onClick={() => {
          const question = makeJuniorQuestion();
          updateSection(current => ({ questions: [...current.questions, question] }));
          select(question.id);
        }}>
        + Add multiple-choice question
      </button>
    </>
  );
}

function JuniorSectionPreview({ section, index, firstNumber, useMcSheet, uniformTest, visibleIds }) {
  const mcSheet = useMcSheet && section.onMcSheet;
  return (
    <aside className="msg-panel msg-live-preview" aria-label={`${part(index)} live preview`}>
      <h2>Live preview · {part(index)}</h2>
      <div className="qp-preview">
        <strong>
          Section {letter(index)}: {section.title || JUNIOR_SECTION_TYPES[section.type]} ({section.marks || "—"} {Number(section.marks) === 1 ? "mark" : "marks"})
        </strong>
        {section.type === "dbq" && <p>{sectionInstruction(section)}</p>}
        {section.dbqSets?.length ? <DbqPreview sets={section.dbqSets} uniformTest={uniformTest} visibleIds={visibleIds} />
          : section.written?.length ? <WrittenPreview section={section} uniformTest={uniformTest} />
          : section.matching?.length ? <MatchingPreview blocks={section.matching} first={firstNumber} visibleIds={visibleIds} />
          : section.type !== "mc" ? (
          <p><em>{section.type === "dbq" ? "Add a DBQ set to preview this section." : isWritten(section)
            ? "Add a question to preview this section."
            : "Draft: Add questions for this section in Word."}</em></p>
        ) : (
          <>
            <p>{mcSheet
              ? "Select the correct answer and blacken the box on the MC answer sheet."
              : section.instruction || "Select the correct answer and write it on the answer sheet."}</p>
            {section.questions.map((question, i) => {
              if (visibleIds && !visibleIds.includes(question.id)) return null;
              const { stem, statements, options } = juniorMcContent(question.prompt, question.options);
              return (
                <div key={question.id} data-preview-id={question.id}>
                  <SourcePreview source={question.source} number={(firstNumber ?? 1) + i} uniformTest={uniformTest} />
                <div className="msg-mc-question">
                  <span>{firstNumber === null ? "—" : firstNumber + i}.</span>
                  <div>
                    {stem || <span className="msg-draft-placeholder">Question</span>}
                    {question.photo && <PhotoSpace />}
                    {question.continuation && <p style={{ whiteSpace: "pre-wrap" }}>{question.continuation}</p>}
                    {statements.length > 0 && (
                      <div className="msg-mc-statements">
                        {statements.map(({ label, text }) => (
                          <div key={label}><span>{label}</span><span>{text}</span></div>
                        ))}
                      </div>
                    )}
                    <div className={`msg-mc-options${question.singleColumn ? " is-stacked" : ""}`}>
                      {options.map((option, j) => (
                        <div key={j}>
                          <span>{letter(j)}.</span>
                          <span>{option.trim() || <span className="msg-draft-placeholder">Option {letter(j)}</span>}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  </div>
                </div>
              );
            })}
          </>
        )}
      </div>
    </aside>
  );
}

export default function JuniorExamDesigner({ modeChoices, draft, setDraft, step, setStep, callApi, downloadBase64 }) {
  const [newType, setNewType] = useState("matching");
  const [exporting, setExporting] = useState(false);
  const [status, setStatus] = useState("");
  const headingRef = useRef(null);
  const { cover, sections, useMcSheet } = draft;
  const uniformTest = draft.printStyle === "uniformTest";
  const stepIndex = sections.findIndex(section => section.id === step);
  const section = sections[stepIndex];
  const groups = juniorEditorGroups(section);
  const navigation = useEditorGroupNavigation(groups ?? []);
  const visibleIds = navigation.single && groups ? navigation.ids : null;
  const hasOutline = sections.some(isOutline);
  const totalMarks = sections.reduce((sum, item) => sum + Number(item.marks), 0);
  const { view, setView, wideEnough } = useEditorView();
  const pageView = view === "page";
  const history = useDraftHistory(draft, setDraft);
  const pageSection = useRef(null);
  const trackPageSection = useCallback(id => { pageSection.current = id; }, []);
  // Page view edits every part of the paper in one step.
  const onPage = pageView && step !== "type" && step !== "download";
  const steps = pageView ? [
    { id: "type", number: "1", title: "Paper type" },
    { id: "cover", number: "2", title: "Write paper" },
    { id: "answers", number: "3", title: "Answer sheet" },
    { id: "download", number: "4", title: "Download" }
  ] : [
    { id: "type", number: "1", title: "Paper type" },
    { id: "cover", number: "2", title: "Exam cover" },
    { id: "sections", number: "3", title: "Sections overview" },
    ...sections.map((item, index) => ({ id: item.id, number: `3.${index + 1}`, title: part(index) })),
    { id: "answers", number: "4", title: "Answer sheet" },
    { id: "download", number: "5", title: "Download" }
  ];
  const activeIndex = steps.findIndex(item => item.id === (onPage && step !== "answers" ? "cover" : step));
  const active = steps[activeIndex];

  function goTo(id) {
    setStep(id);
    setStatus("");
    headingRef.current?.focus({ preventScroll: true });
    headingRef.current?.scrollIntoView({ block: "start" });
  }

  function updateSection(id, patch) {
    setDraft(previous => ({
      ...previous,
      sections: previous.sections.map(item =>
        item.id === id ? { ...item, ...(typeof patch === "function" ? patch(item) : patch) } : item)
    }));
  }

  function sectionMarks(item, index) {
    return <InputField label={`${part(index)} marks`} type="number" min={1} max={1000} step={1} value={item.marks}
      onChange={event => updateSection(item.id, { marks: event.target.value })} />;
  }

  const firstNumber = (_, index) => firstQuestionNumber(draft, index);

  function switchView(next) {
    if (next === "basic" && onPage && step !== "answers") {
      const id = pageSection.current;
      setStep(sections.some(item => item.id === id) ? id : "cover");
    }
    setView(next);
  }

  const viewSwitch = <ViewSwitch view={view} wideEnough={wideEnough} onChange={switchView} />;

  async function loadSample() {
    if (!window.confirm("Replace the current S1–S3 draft with the sample? Your saved slots will not change.")) return;
    setExporting(true);
    setStatus("Loading the S3 paper…");
    try {
      const { data } = await callApi({ action: "loadJuniorSample" });
      if (!data?.junior?.sections?.length) throw new Error("The server did not return the sample paper.");
      setDraft(data.junior);
      goTo("cover");
    } catch (error) {
      setStatus(`Sample loading failed: ${error.message}`);
    } finally {
      setExporting(false);
    }
  }

  /** kind: "paper", "answers" or "scheme". */
  async function download(kind = "paper") {
    const minutes = Number(draft.duration);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1439) {
      setStatus("Enter a whole-number time allowed between 1 and 1439 minutes on the exam cover.");
      return;
    }

    const name = { paper: "question paper", answers: "answer sheet", scheme: "marking scheme" }[kind];
    setExporting(true);
    setStatus(`Creating the Word ${name}…`);
    try {
      const { data } = await callApi(juniorExportRequest(draft, { paper: "exportJuniorExam", answers: "exportJuniorAnswerSheet", scheme: "exportJuniorMarkingScheme" }[kind]));
      if (typeof data?.base64 !== "string" || typeof data?.filename !== "string") {
        throw new Error("The server did not return a Word document.");
      }
      downloadBase64(data.base64, data.filename);
      setStatus(hasOutline ? `Word ${name} draft downloaded.` : `Word ${name} downloaded.`);
    } catch (error) {
      console.error("S1–S3 exam export failed:", error);
      setStatus(`Download failed: ${error.message || "Unknown error"}`);
    } finally {
      setExporting(false);
    }
  }

  return (
    <div lang="en">
      <nav className={`msg-stepper${onPage ? " is-static" : ""}`} aria-label="S1–S3 paper steps">
        <ol>
          {steps.map((item, index) => (
            <li key={item.id}>
              <button type="button" className={index < activeIndex ? "msg-step-visited" : undefined}
                aria-current={index === activeIndex ? "step" : undefined} disabled={exporting}
                onClick={() => goTo(item.id)}>
                <span className="msg-step-number" aria-hidden="true">{item.number}</span>
                <span className="msg-step-text"><span className="msg-step-title">{item.title}</span></span>
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <section id="msg-step-intro" ref={headingRef} tabIndex={-1} className="msg-step-intro" aria-live="polite">
        <p className="msg-step-count">Step {active.number}</p>
        <h2>{active.title}</h2>
        {onPage && step === "answers"
          ? <p>The answer sheet is on the right and follows the paper by itself. Click an answer space to change its
              lines or type guidance. Switch to <strong>Marking scheme</strong> to type the answers in the same spaces.
              Changes are not saved automatically.</p>
          : onPage
          ? <p>Click the paper and type. Use Insert to add questions, extracts and photo spaces. Changes are not saved
              automatically: open Save document at the top of the page to keep them.</p>
          : step !== "type" && step !== "download" && <p>{viewSwitch}</p>}
      </section>

      {onPage ? <JuniorPageView draft={draft} history={history} startAt={section?.id} viewSwitch={viewSwitch}
        onSectionChange={trackPageSection} onSectionRemoved={id => { if (id === step) setStep("cover"); }}
        answersOpen={step === "answers"} onToggleAnswers={open => { setStep(open ? "answers" : "cover"); setStatus(""); }} />
      : <div className={section || ["cover", "sections", "answers"].includes(step) ? "msg-workspace" : undefined}>
      <section className="msg-panel msg-step-panel">
        {step === "type" && <>
          <h3>What are you making?</h3>{modeChoices}
          <div className="msg-actions">
            <button type="button" disabled={exporting} onClick={loadSample}>Load S3 First Term Uniform Test sample</button>
          </div>
          <p className="msg-note">2026–2027 S3 History · 50 marks · All six sections from the paper, with image placeholders for Word.</p>
          <p role="status" className="msg-note">{status}</p>
        </>}
        {step === "cover" && <CoverEditor draft={draft} setDraft={setDraft} />}
        {step === "answers" && <AnswerSheetEditor draft={draft} setDraft={setDraft} />}
        {step === "sections" && (
          <>
            <p className="msg-note">Choose the sections in the paper and assign their marks. The cover uses their total.</p>
            <label className="msg-checkbox">
              <input type="checkbox" checked={useMcSheet}
                onChange={event => setDraft(previous => ({ ...previous, useMcSheet: event.target.checked }))} />
              <span>Use a separate MC answer sheet</span>
            </label>
            {sections.map((item, index) => (
              <fieldset className="qp-section-editor" key={item.id}>
                <legend>{part(index)}: {item.title || JUNIOR_SECTION_TYPES[item.type]}</legend>
                {item.type === "mc" && <p className="msg-note">{item.questions.length} multiple-choice questions</p>}
                {item.matching?.length > 0 && <p className="msg-note">{juniorQuestionCount(item)} matching questions</p>}
                {isWritten(item) && <p className="msg-note">{item.written?.length ?? 0} questions on the answer sheet</p>}
                {item.type === "dbq" && <p className="msg-note">
                  {item.dbqSets?.length ?? 0} DBQ {item.dbqSets?.length === 1 ? "set" : "sets"} on the answer sheet
                </p>}
                <div className="msg-form-grid">
                  <InputField label={`${part(index)} title`} maxLength={180} value={item.title}
                    onChange={event => updateSection(item.id, { title: event.target.value })} />
                  {sectionMarks(item, index)}
                  {useMcSheet && usesMcSheet(item) && isOutline(item) && (
                    <InputField label="Questions on the MC answer sheet" type="number" min={1} max={100} step={1}
                      value={item.questionCount}
                      onChange={event => updateSection(item.id, { questionCount: event.target.value })} />
                  )}
                </div>
                {useMcSheet && canUseMcSheet(item) && (
                  <label className="msg-checkbox">
                    <input type="checkbox" checked={item.onMcSheet}
                      onChange={event => updateSection(item.id, { onMcSheet: event.target.checked })} />
                    <span>Answer {part(index)} on the MC answer sheet</span>
                  </label>
                )}
                <div className="msg-actions">
                  <button type="button" onClick={() => goTo(item.id)}>Edit {part(index)}</button>
                  <button type="button" disabled={sections.length === 1}
                    onClick={() => setDraft(previous => ({
                      ...previous, sections: previous.sections.filter(entry => entry.id !== item.id)
                    }))}>Remove {part(index)}</button>
                </div>
              </fieldset>
            ))}
            <div className="msg-actions">
              <label className="msg-field">
                <span>New section type</span>
                <select value={newType} onChange={event => setNewType(event.target.value)}>
                  {Object.entries(JUNIOR_SECTION_TYPES).map(([type, title]) => <option key={type} value={type}>{title}</option>)}
                </select>
              </label>
              <button type="button" disabled={sections.length >= 26}
                onClick={() => setDraft(previous => ({ ...previous, sections: [...previous.sections, makeJuniorSection(newType)] }))}>
                + Add section
              </button>
            </div>
            <p><strong>Full mark: {totalMarks}</strong></p>
          </>
        )}
        {section && (
          <>
            <h3>{section.title || JUNIOR_SECTION_TYPES[section.type]}</h3>
            {groups && <EditorGroupNavigation navigation={navigation}
              unit={section.type === "mc" ? "question group" : "set"}
              labels={groups.map((ids, index) => {
                if (section.type !== "mc") return `${section.type === "dbq" ? "DBQ set" : "Matching set"} ${index + 1}`;
                const start = (firstNumber(section, stepIndex) ?? 1) + section.questions.findIndex(question => question.id === ids[0]);
                return ids.length === 1 ? `Question ${start}` : `Questions ${start}–${start + ids.length - 1}`;
              })} />}
            {section.type === "matching" || !canUseMcSheet(section)
              ? <p className="msg-note">Marks from Sections overview: {section.marks || "Not set"}</p>
              : <div className="msg-compact-field">{sectionMarks(section, stepIndex)}</div>}
            {section.instruction !== undefined && !(useMcSheet && usesMcSheet(section)) && (
              <InputField label="Section instruction" maxLength={2000} value={section.instruction}
                onChange={event => updateSection(section.id, { instruction: event.target.value })} />
            )}
            {section.type === "mc"
              ? <MultipleChoiceEditor section={section} firstNumber={firstNumber(section, stepIndex)}
                  visibleIds={visibleIds} select={navigation.select} updateSection={patch => updateSection(section.id, patch)} />
              : section.type === "matching"
                ? <MatchingEditor section={section} first={firstNumber(section, stepIndex)}
                    visibleIds={visibleIds} select={navigation.select} updateSection={patch => updateSection(section.id, patch)} />
                : isWritten(section)
                  ? <WrittenEditor section={section} updateSection={patch => updateSection(section.id, patch)} />
                  : section.type === "dbq"
                    ? <DbqEditor section={section} uniformTest={uniformTest} visibleIds={visibleIds}
                        select={navigation.select} updateSection={patch => updateSection(section.id, patch)} />
                    : <p className="msg-note">This section is an outline only. Its title and marks appear in the Word draft; add its questions in Word.</p>}
          </>
        )}
        {step === "download" && (
          <>
            <p className="msg-note">
              {hasOutline
                ? "The Word draft includes your questions and headings for the outline sections."
                : "Download the English question paper with the cover, instructions and questions."}
            </p>
            <div className="msg-actions">
              <button type="button" className="msg-primary" disabled={exporting} onClick={() => download()}>
                {hasOutline ? "Download Word draft" : "Download Word question paper"}
              </button>
              <button type="button" disabled={exporting} onClick={() => download("answers")}>
                Download Word answer sheet
              </button>
              <button type="button" disabled={exporting} onClick={() => download("scheme")}>
                Download Word marking scheme
              </button>
            </div>
            <p role="status" className="msg-note">{status}</p>
            <p className="msg-warning">Changes are not saved automatically. Use Save document to save the whole draft.</p>
          </>
        )}
      </section>

      {section && <JuniorSectionPreview key={section.id} section={section} index={stepIndex}
        firstNumber={firstNumber(section, stepIndex)} useMcSheet={useMcSheet} uniformTest={uniformTest} visibleIds={visibleIds} />}
      {step === "answers" && <AnswerSheetPreview draft={draft} />}
      {(step === "cover" || step === "sections") && (
        <DraftCoverPreview language="en" junior={{
          ...draft, sections: sections.map(item => ({ ...item, onMcSheet: usesMcSheet(item) }))
        }}
          exam={{ ...cover, termEn: juniorTitle(draft) }} />
      )}
      </div>}

      <nav className="msg-step-footer" aria-label="Previous or next S1–S3 step">
        {activeIndex > 0
          ? <button type="button" disabled={exporting} onClick={() => goTo(steps[activeIndex - 1].id)}>
              ← Back: {steps[activeIndex - 1].title}
            </button>
          : <span />}
        {activeIndex < steps.length - 1 && (
          <button type="button" className="msg-primary" onClick={() => goTo(steps[activeIndex + 1].id)}>
            Next: {steps[activeIndex + 1].title} →
          </button>
        )}
      </nav>
    </div>
  );
}
