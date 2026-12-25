import { JUNIOR_EXAM_TITLES, juniorExamDuration } from "../markingSchemeModel.js";
import { CUSTOM_TITLE, setJuniorForm, setJuniorTitle } from "../juniorSections.js";
import CoverGrid from "./CoverGrid.jsx";
import { Locked, ValueButton, Words } from "./PaperFields.jsx";
import { juniorCoverText } from "./juniorPaper.js";
import { usePaper } from "./paperContext.js";

const CoverValue = props => <ValueButton id="cover" {...props} />;

export default function JuniorCoverPage() {
  const { draft, edit } = usePaper();
  const { cover } = draft;
  const text = juniorCoverText(draft);
  const suggested = juniorExamDuration(cover.form, draft.titleChoice);
  const setCover = (field, value) =>
    edit(current => ({ ...current, cover: { ...current.cover, [field]: value } }), `cover:${field}`);

  return <>
    <div className="pv-cover-heading">
      <Words id="cover" field="school" label="School name" value={cover.schoolEn} maxLength={180}
        placeholder="Type the school name"
        set={(current, schoolEn) => ({ ...current, cover: { ...current.cover, schoolEn } })} />
      <div><CoverValue field="title" title="Examination title and year" value={text.title} hint="Choose the examination title">
        <label>Examination title
          <select value={draft.titleChoice} onChange={event => {
            const choice = event.target.value;
            edit(current => setJuniorTitle(current, choice));
          }}>
            {JUNIOR_EXAM_TITLES.map(title => <option key={title}>{title}</option>)}
            <option value={CUSTOM_TITLE}>Type my own title</option>
          </select>
        </label>
        {draft.titleChoice === CUSTOM_TITLE && <label>My title
          <input maxLength={180} value={draft.customTitle} onChange={event => {
            const customTitle = event.target.value;
            edit(current => ({ ...current, customTitle }), "cover:customTitle");
          }} />
        </label>}
        <label>Academic year
          <input maxLength={40} placeholder="2026-2027" value={cover.academicYear}
            onChange={event => setCover("academicYear", event.target.value)} />
        </label>
      </CoverValue></div>
      <div><CoverValue field="form" title="Form" value={`${cover.form} History`}>
        <label>Form
          <select value={cover.form} onChange={event => {
            const form = event.target.value;
            edit(current => setJuniorForm(current, form));
          }}>
            {["S1", "S2", "S3"].map(form => <option key={form}>{form}</option>)}
          </select>
        </label>
      </CoverValue></div>
      <Locked>Question Paper</Locked>
    </div>

    <CoverGrid timeLabel={text.labels.time} fullMark={text.fullMark}
      fullMarkWhy="The full mark adds up the marks of every section."
      date={<CoverValue field="date" title="Exam date" hint="Choose the date"
        value={text.date && <>{text.date.day}<sup>{text.date.suffix}</sup>{text.date.rest}</>}>
        <label>Exam date
          <input type="date" value={cover.date} onChange={event => setCover("date", event.target.value)} />
        </label>
      </CoverValue>}
      duration={<CoverValue field="duration" title="Time allowed" value={text.duration} hint="Enter the time allowed">
        <label>Time allowed, in minutes
          <input type="number" min={1} max={1439} step={1} value={draft.duration} onChange={event => {
            const duration = event.target.value;
            edit(current => ({ ...current, duration }), "cover:duration");
          }} />
        </label>
        {suggested && <span className="pv-hint">The school timetable suggests {suggested} minutes.</span>}
      </CoverValue>}
      session={<CoverValue field="start" title="Start time" value={text.session} hint="Choose the start time">
        <label>Start time
          <input type="time" value={cover.startTime} onChange={event => setCover("startTime", event.target.value)} />
        </label>
        <span className="pv-hint">The end time is worked out from the time allowed.</span>
      </CoverValue>} />

    <div className="pv-cover-instructions">
      <Locked>Instructions:</Locked>
      {text.instructions.map((line, index) => <div className="pv-numbered" key={index}>
        <span>{index + 1}.</span>
        <Locked why="These instructions follow the sections and answer sheets in this paper.">{line}</Locked>
      </div>)}
    </div>
  </>;
}
