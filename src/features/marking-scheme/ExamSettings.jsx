import React from "react";
import { makeEssayQuestion } from "./markingSchemeModel.js";

const PART_LABELS = {
  all: "Exam settings",
  setup: "Exam setup",
  cover: "Exam cover",
  dbqNote: "DBQ marks",
  essays: "Essay questions"
};

const SETUP_DESCRIPTIONS = {
  two: "Two DBQs. Each DBQ must add up to 15 marks.",
  twoEssay: "Part A: two DBQs. Part B: essay-type questions.",
  fourDbq: "Paper 1: four DBQs, adding up to 60 marks.",
  essayPaper: "Paper 2: essay-type questions only. Students attempt two, worth 25 marks each."
};

export default function ExamSettings({
  exam, setExam, onSetupChange, languageMode, disabled, part = "all"
}) {
  const combined = exam.setup === "twoEssay";
  const essayOnly = exam.setup === "essayPaper";
  const hasEssays = combined || essayOnly;
  const showEnglish = languageMode !== "zh";
  const showChinese = languageMode !== "en";

  function update(key, value) {
    setExam(previous => ({ ...previous, [key]: value }));
  }

  function field(key, label, placeholder = "") {
    return (
      <label className="msg-field">
        <span>{label}</span>
        <input
          value={exam[key]}
          lang={key.endsWith("Zh") ? "zh-TW" : key.endsWith("En") ? "en" : undefined}
          placeholder={placeholder}
          onChange={event => update(key, event.target.value)}
        />
      </label>
    );
  }

  function timingField(key, label) {
    return (
      <label className="msg-field">
        <span>{label}</span>
        <textarea
          rows={3}
          lang={key.endsWith("Zh") ? "zh-TW" : "en"}
          value={exam[key]}
          onChange={event => update(key, event.target.value)}
          placeholder="Leave blank if there is no special timing or collection instruction."
        />
      </label>
    );
  }

  function editEssay(index, language, value) {
    setExam(previous => ({
      ...previous,
      essays: previous.essays.map((essay, i) =>
        i === index ? { ...essay, [language]: value } : essay
      )
    }));
  }

  const show = name => part === "all" || part === name;

  return (
    <fieldset
      className={`msg-editor-fieldset msg-exam-settings msg-exam-settings-${part}`}
      aria-label={PART_LABELS[part]}
      disabled={disabled}
    >
      {show("setup") && (
        <>
          <label className="msg-field msg-compact-field">
            <span>Exam setup</span>
            <select value={exam.setup} onChange={event => onSetupChange(event.target.value)}>
              <option value="two">Two DBQs only</option>
              <option value="twoEssay">Two DBQs + essays</option>
              <option value="fourDbq">Four DBQs — Paper 1</option>
              <option value="essayPaper">Essays — Paper 2</option>
            </select>
          </label>
          <p className="msg-note">{SETUP_DESCRIPTIONS[exam.setup]}</p>
        </>
      )}

      {show("cover") && (
        <>
          <section className="msg-cover-group" aria-labelledby="msg-cover-school">
            <h3 id="msg-cover-school">School and examination</h3>
            <div className="msg-form-grid">
              {showEnglish && field("schoolEn", "School name — English")}
              {showChinese && field("schoolZh", "School name — Chinese")}
              {showEnglish && field("termEn", "Examination title — English")}
              {showChinese && field("termZh", "Examination title — Chinese")}
              <label className="msg-field">
                <span>Form</span>
                <select value={exam.form} onChange={event => update("form", event.target.value)}>
                  <option value="S4">S4</option>
                  <option value="S5">S5</option>
                  <option value="S6">S6</option>
                </select>
              </label>
              {field("academicYear", "Academic year", "2026-2027")}
            </div>
          </section>

          <section className="msg-cover-group" aria-labelledby="msg-cover-time">
            <h3 id="msg-cover-time">Date and time</h3>
            <div className="msg-form-grid">
              <label className="msg-field">
                <span>Exam date</span>
                <input
                  type="date"
                  value={exam.date}
                  onChange={event => update("date", event.target.value)}
                />
              </label>

              <label className="msg-field">
                <span>Starting time</span>
                <input
                  type="time"
                  step={60}
                  value={exam.startTime}
                  onChange={event => update("startTime", event.target.value)}
                />
              </label>

              <label className="msg-field">
                <span>Time allowed — hours</span>
                <input
                  type="number"
                  min={0}
                  max={23}
                  step={1}
                  value={exam.durationHours}
                  onChange={event => update("durationHours", event.target.value)}
                />
              </label>

              <label className="msg-field">
                <span>Time allowed — minutes</span>
                <input
                  type="number"
                  min={0}
                  max={59}
                  step={1}
                  value={exam.durationMinutes}
                  onChange={event => update("durationMinutes", event.target.value)}
                />
              </label>
            </div>

            <p className="msg-note">
              Enter the full time allowed, including any break. The end time is
              calculated from the starting time and duration.
            </p>
          </section>

          <section className="msg-cover-group" aria-labelledby="msg-cover-instructions">
            <h3 id="msg-cover-instructions">Special instructions (optional)</h3>
            {showEnglish && timingField("timingEn", "Special instruction — English (optional)")}
            {showChinese && timingField("timingZh", "特別指示 — 中文（選填）")}
          </section>
        </>
      )}

      {show("dbqNote") && !essayOnly && (
        <p className="msg-note">
          Each main question group counts as one DBQ. Enter marks on the
          actual questions or subquestions, not again on a parent row.
          {exam.setup === "two" && " Each of the two groups must add up to 15 marks."}
          {exam.setup === "fourDbq" && " The four groups must add up to 60 marks."}
        </p>
      )}

      {show("essays") && hasEssays && (
        <>
          <h3>{essayOnly ? "Paper 2 — Essay-type questions" : "Part B — Essay-type questions"}</h3>

          {combined && (
            <>
              <div className="msg-form-grid">
                {field("essayMarks", "Marks per essay answered")}
                {field("essayAttempts", "Number of essays students must answer")}
                {field("dbqWeight", "Part A weighting % (optional)", "60")}
                {field("essayWeight", "Part B weighting % (optional)", "40")}
              </div>
              <p className="msg-note">
                Weightings are optional. Enter both or leave both blank.
                They do not change the raw marks.
              </p>
            </>
          )}

          {essayOnly && (
            <p className="msg-note">
              Students attempt two questions, worth 25 marks each. Add or
              remove questions to change the number offered on the cover.
            </p>
          )}

          {exam.essays.map((essay, index) => (
            <div className="qp-section-editor" key={index}>
              <div className="msg-section-header">
                <h3>Essay {index + 1}</h3>
                <button
                  type="button"
                  disabled={exam.essays.length <= (essayOnly ? 2 : 1)}
                  onClick={() => setExam(previous => ({
                    ...previous,
                    essays: previous.essays.filter((_, i) => i !== index)
                  }))}
                >
                  Remove essay
                </button>
              </div>

              {showEnglish && (
                <label className="msg-field">
                  <span>Question — English</span>
                  <textarea
                    rows={3}
                    lang="en"
                    data-essay-id={essay.id}
                    value={essay.en}
                    onChange={event => editEssay(index, "en", event.target.value)}
                  />
                </label>
              )}

              {showChinese && (
                <label className="msg-field">
                  <span>題目 — 中文</span>
                  <textarea
                    rows={3}
                    lang="zh-TW"
                    data-essay-id={essay.id}
                    value={essay.zh}
                    onChange={event => editEssay(index, "zh", event.target.value)}
                  />
                </label>
              )}
            </div>
          ))}

          <button
            type="button"
            disabled={exam.essays.length >= 10}
            onClick={() => setExam(previous => ({
              ...previous,
              essays: [...previous.essays, makeEssayQuestion()]
            }))}
          >
            + Add essay question
          </button>
        </>
      )}
    </fieldset>
  );
}