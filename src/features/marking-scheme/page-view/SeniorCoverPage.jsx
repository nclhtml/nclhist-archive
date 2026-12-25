import CoverGrid from "./CoverGrid.jsx";
import { Bold, Locked, ValueButton, Words } from "./PaperFields.jsx";
import { usePaper } from "./paperContext.js";
import { setExam } from "./seniorEdits.js";
import { seniorCoverText } from "./seniorPaper.js";

const CoverValue = props => <ValueButton id="cover" {...props} />;

export default function SeniorCoverPage() {
  const { draft, language, edit } = usePaper();
  const { exam } = draft;
  const zh = language === "zh";
  const text = seniorCoverText(draft, language);
  const change = field => event => {
    const value = event.target.value;
    edit(current => setExam(current, { [field]: value }), `cover:${field}`);
  };
  const words = (field, saved, props) => <Words id="cover" field={field} value={exam[saved]}
    set={(current, value) => setExam(current, { [saved]: value })} {...props} />;

  return <>
    <div className="pv-cover-heading">
      {words("school", zh ? "schoolZh" : "schoolEn", { label: "School name", maxLength: 180, placeholder: "Type the school name" })}
      <div>
        {words("term", zh ? "termZh" : "termEn", {
          label: "Examination title", maxLength: 180, inline: true, placeholder: "Type the examination title"
        })}{" "}
        <CoverValue field="year" title="Academic year" value={exam.academicYear.trim() && `(${exam.academicYear.trim()})`} hint="(add year)">
          <label>Academic year
            <input maxLength={40} placeholder="2026-2027" value={exam.academicYear} onChange={change("academicYear")} />
          </label>
        </CoverValue>
      </div>
      <div>
        <CoverValue field="form" title="Form" value={text.form}>
          <label>Form
            <select value={exam.form} onChange={change("form")}>
              {["S4", "S5", "S6"].map(form => <option key={form}>{form}</option>)}
            </select>
          </label>
        </CoverValue>
        {text.paper && <Locked why="The paper number follows the exam setup in step 1.">{text.paper}</Locked>}
      </div>
      <Locked>{text.kind}</Locked>
    </div>

    <CoverGrid language={language} fullMark={text.fullMark} fullMarkWhy="The full mark adds up the DBQs and the essays students answer."
      date={<CoverValue field="date" title="Exam date" hint="Choose the date"
        value={text.date && <>{text.date.before}{text.date.suffix && <sup>{text.date.suffix}</sup>}{text.date.after}</>}>
        <label>Exam date<input type="date" value={exam.date} onChange={change("date")} /></label>
      </CoverValue>}
      duration={<CoverValue field="duration" title="Time allowed" value={text.duration} hint="Enter the time allowed">
        <label>Hours<input type="number" min={0} max={23} step={1} value={exam.durationHours} onChange={change("durationHours")} /></label>
        <label>Minutes<input type="number" min={0} max={59} step={1} value={exam.durationMinutes} onChange={change("durationMinutes")} /></label>
        <span className="pv-hint">Include any break between the parts.</span>
      </CoverValue>}
      session={<CoverValue field="start" title="Start time" value={text.session} hint="Choose the start time">
        <label>Start time<input type="time" value={exam.startTime} onChange={change("startTime")} /></label>
        <span className="pv-hint">The end time is worked out from the time allowed.</span>
      </CoverValue>} />

    <div className="pv-senior-instructions">
      <Locked className="pv-bold">{text.instructionsTitle}</Locked>
      {text.instructions.map((line, index) => <div className="pv-numbered" key={index}>
        <span>{index + 1}.</span>
        <Locked why="These instructions follow the exam setup, marks and times."><Bold>{line}</Bold></Locked>
      </div>)}
      <div className="pv-numbered pv-optional">
        <span className={exam[zh ? "timingZh" : "timingEn"].trim() ? "" : "pv-screen-only"}>{text.instructions.length + 1}.</span>
        {words("timing", zh ? "timingZh" : "timingEn", {
          label: "Special instruction", maxLength: 2000, multiline: true, rich: "exam", placeholder: "Special instruction (optional)"
        })}
      </div>
    </div>
  </>;
}
