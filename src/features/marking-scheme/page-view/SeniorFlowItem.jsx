import { parenthesized, questionNumber, worksheetTitle } from "../markingSchemeModel.js";
import {
  defaultWorksheetSettings, localizePaper, questionMarks, sourceInstruction, worksheetTotal
} from "../paperModel.js";
import DragEdge from "./DragEdge.jsx";
import { AddButtons, Bold, Locked, MarksButton, ValueButton, Words } from "./PaperFields.jsx";
import SchemeBlock, {
  EssaySchemeBlock, EssaySchemesHeading, EssayWorksheetTitle, SchemeHeading
} from "./SchemeBlock.jsx";
import SeniorCoverPage from "./SeniorCoverPage.jsx";
import SourceTable from "./SourceTable.jsx";
import { placeKey, usePaper } from "./paperContext.js";
import {
  essayList, labelsInOrder, localField, numberQuestions, paperGroups, patchDraft, questionLabel, setGroupNumber, setWords, setWorksheet
} from "./seniorEdits.js";
import { groupNumber, seniorCoverText } from "./seniorPaper.js";

const MM = 96 / 25.4;
const WHY_NUMBER = "Numbers and letters follow the order of the paper.";

/** Wording saved separately in English and Chinese. */
function LocalWords({ sectionId, item, field, saved = field, ...props }) {
  const { language } = usePaper();
  const key = localField(saved, language);
  return <Words rich={language} {...props} sectionId={sectionId} id={item.id} field={field} value={item[key] ?? ""}
    set={(draft, text) => setWords(draft, { sectionId, id: item.id }, key, text)} />;
}

function WorksheetHeading() {
  const { draft, language, edit } = usePaper();
  const zh = language === "zh";
  const settings = { ...defaultWorksheetSettings(), ...draft.paper.worksheet };
  const [first] = draft.paper.sections;
  const label = zh ? "assessmentZh" : "assessmentEn";
  const topic = localField("topic", language);
  const total = worksheetTotal(draft.blocks);
  const input = (field, name, limit) => <label>{name}
    <input value={settings[field] ?? ""} maxLength={limit} onChange={event => {
      const value = event.target.value;
      edit(current => setWorksheet(current, { [field]: value }), `heading:${field}`);
    }} />
  </label>;

  const title = <div className="pv-worksheet-title">
        <ValueButton id="heading" field="title" title="Worksheet heading"
          value={worksheetTitle(localizePaper(draft.paper, language), language)} hint="Set the heading">
          {input("academicYear", "Academic year", 40)}
          <label>Form
            <select value={settings.level} onChange={event => {
              const level = event.target.value;
              edit(current => setWorksheet(current, { level }));
            }}>{["S4", "S5", "S6"].map(level => <option key={level}>{level}</option>)}</select>
          </label>
          {input(label, zh ? "Worksheet name in Chinese" : "Worksheet name, such as Quiz 4", 200)}
          <label>{zh ? "Topic in Chinese (optional)" : "Topic (optional)"}
            <input value={first[topic] ?? ""} maxLength={3000} onChange={event => {
              const value = event.target.value;
              edit(current => setWords(current, { sectionId: first.id, id: first.id }, topic, value), "heading:topic");
            }} />
          </label>
        </ValueButton>
      </div>;
  // An essay worksheet has only its title, as in Word.
  if (draft.essays) return <div className="pv-worksheet is-essay">{title}</div>;
  return <div className="pv-worksheet">
    <div>
      {title}
      <Locked why="Students fill in these lines." className="pv-student-lines">
        {zh ? <><span>姓名：__________________</span><span>{"班別：__________ (  \u3000)"}</span><span>日期：__________________</span></>
          : <><span>Name: __________________</span><span>{"Class: __________ (  \u3000)"}</span><span>Date: __________________</span></>}
      </Locked>
    </div>
    <Locked className="pv-score" why="The total adds up the marks of every question.">/{total ?? "?"}</Locked>
  </div>;
}

function NumberButton({ section, position, questions }) {
  const { draft, edit } = usePaper();
  const saved = questions.find(block => block.number.trim())?.number ?? "";
  if (draft.exam) return <Locked why={WHY_NUMBER}>{groupNumber(draft, position)}</Locked>;
  if (!questions.length) return <span />;
  return <ValueButton id={section.id} field="number" title={`Number of DBQ ${position + 1}`} value={questionNumber(saved)} hint="No.">
    <label>Question number
      <input value={saved} maxLength={100} placeholder="1" onChange={event => {
        const number = event.target.value;
        edit(current => setGroupNumber(current, section.id, number), placeKey({ id: section.id, field: "number" }));
      }} />
    </label>
  </ValueButton>;
}

function PutHere({ sectionId }) {
  const { placing, notify } = usePaper();
  if (!placing) return null;
  const taken = placing.taken.includes(sectionId);
  return <button type="button" className="pv-put" disabled={taken}
    onClick={event => { event.stopPropagation(); placing.choose({ type: "replace", sectionId }, notify); }}>
    {taken ? "Already chosen" : `Put imported DBQ ${placing.item.index + 1} here`}
  </button>;
}

function GroupLead({ position }) {
  const { draft, language } = usePaper();
  const { section, questions } = paperGroups(draft)[position];
  const inHeading = !draft.exam && draft.paper.worksheet?.enabled;
  return <div className={`pv-numbered pv-group${!draft.exam && position ? " is-next" : ""}`}>
    <PutHere sectionId={section.id} />
    <NumberButton section={section} position={position} questions={questions} />
    <div>
      {!inHeading && <div className={`pv-bold${draft.exam ? "" : " pv-optional"}`}>
        <LocalWords sectionId={section.id} item={section} field="topic" label={`DBQ ${position + 1} topic`} maxLength={3000}
          placeholder={draft.exam ? "Type the topic (required)" : "Topic (optional)"} />
      </div>}
      <Locked why="This line follows the sources in this DBQ.">
        {sourceInstruction(section.sources, language) || <em className="pv-screen-only">Add a source for this DBQ.</em>}
      </Locked>
    </div>
  </div>;
}

function PictureSpace({ sectionId, source }) {
  const { edit } = usePaper();
  return <div className="pv-picture" style={{ height: source.pictureHeight * MM }}
    data-locked="Paste your picture here after downloading the Word file. Drag the bottom edge to change the space.">
    <span className="pv-screen-only">Space for a picture, {Math.round(source.pictureHeight)} mm tall. Paste your picture here in Word.</span>
    <DragEdge label="Bottom edge of the picture space" value={source.pictureHeight} className="pv-picture-edge" onMove={moved =>
      edit(draft => patchDraft(draft, { sectionId, id: source.id }, current => ({
        pictureHeight: Math.min(200, Math.max(10, Math.round((current.pictureHeight + moved / MM) * 10) / 10))
      })), `${source.id}:height`)} />
  </div>;
}

function Source({ sectionId, position, id }) {
  const { draft, language } = usePaper();
  const source = draft.paper.sections[position].sources.find(item => item.id === id);
  const name = `Source ${source.label}`;
  const common = { sectionId, item: source, multiline: true };
  return <>
    <div className="pv-source-name">
      <Locked why={WHY_NUMBER}>{language === "zh" ? `資料${source.label}` : `SOURCE ${source.label}`}</Locked>
    </div>
    <div className="pv-source-text pv-optional"><LocalWords {...common} field="description" label={`${name} description`} maxLength={10000}
      placeholder="Describe the source, for example where and when it was published (optional)" /></div>
    {source.type === "extract" && <div className="pv-source-extract">
      <LocalWords {...common} field="extract" label={`${name} extract`} maxLength={100000} placeholder="Type or paste the extract here" />
    </div>}
    {source.type === "table" && <SourceTable sectionId={sectionId} source={source} />}
    {source.type === "picture" && <PictureSpace sectionId={sectionId} source={source} />}
    {source.captionEnabled && <div className="pv-source-caption pv-optional">
      <LocalWords {...common} field="caption" label={`${name} caption`} maxLength={10000} placeholder="Type the caption" />
    </div>}
  </>;
}

function QuestionLabel({ sectionId, block, questions, name, value }) {
  const { edit } = usePaper();
  const place = { sectionId, id: block.id };
  const input = (field, text, example) => <label>{text}
    <input value={block[field]} maxLength={100} placeholder={example} onChange={event => {
      const next = event.target.value;
      edit(current => patchDraft(current, place, { [field]: next }), `${block.id}:${field}`);
    }} />
  </label>;
  return <ValueButton id={block.id} field="label" title={`Label of ${name}`} value={value} hint="(–)">
    {input("part", "Part", "a")}
    {input("sub", "Sub-question", "i")}
    {labelsInOrder(questions)
      ? <span className="pv-hint">Labels stay in order when you add, move or delete questions.</span>
      : <button type="button" onClick={() => edit(current => numberQuestions(current, sectionId))}>
        Number this DBQ (a), (b), (c)…</button>}
  </ValueButton>;
}

function Question({ sectionId, position, id }) {
  const { draft, language } = usePaper();
  const { questions } = paperGroups(draft)[position];
  const index = questions.findIndex(item => item.id === id);
  const block = questions[index];
  const [part, sub] = [parenthesized(block.part), parenthesized(block.sub)];
  const name = `question ${questionLabel(questions, id)}`.trimEnd();
  const isShared = !sub && questions[index + 1]?.sub.trim() && !questions[index + 1].part.trim();
  const label = <QuestionLabel sectionId={sectionId} block={block} questions={questions} name={name} value={sub || part} />;

  return <div className={`pv-question${index ? "" : " is-first"}${questions.some(item => item.sub.trim()) ? " has-subs" : ""}`}>
    <span>{sub ? part && <Locked why={WHY_NUMBER}>{part}</Locked> : label}</span>
    {questions.some(item => item.sub.trim()) && <span>{sub && label}</span>}
    <div className="pv-marked">
      <LocalWords sectionId={sectionId} item={block} field="question" saved="paperQuestion" multiline inline automatic maxLength={20000}
        label={`DBQ ${position + 1}, ${name}`} placeholder={isShared ? "Shared wording for the sub-questions" : "Type the question here"} />
      <MarksButton sectionId={sectionId} id={id} value={block.marks} name={name} required={!isShared} maxLength={200}
        format={value => questionMarks(value, language)} help="Type a number. The marking scheme uses the same marks." />
    </div>
  </div>;
}

function Essay({ position, id }) {
  const { draft, language } = usePaper();
  const practice = Boolean(draft.essays);
  return <div className={`pv-numbered${practice ? " pv-essay-practice" : ""}`}>
    <Locked why={WHY_NUMBER}>{position + 1}.</Locked>
    <span>
      <Words inline={practice} multiline rich="exam" sectionId="essays" id={id} field="essay" label={`Essay ${position + 1}`}
        maxLength={4000} value={essayList(draft)[position][language]} placeholder="Type the essay question here"
        set={(current, text) => patchDraft(current, { sectionId: "essays", id }, { [language]: text })} />
      {practice && <Locked why="Each practice essay is worth 25 marks.">{language === "zh" ? "（25分）" : " (25 marks)"}</Locked>}
    </span>
  </div>;
}

export default function SeniorFlowItem({ item }) {
  const { draft, language, insert } = usePaper();
  const { sectionId, id, position } = item;
  switch (item.type) {
    case "cover": return <SeniorCoverPage />;
    case "worksheet": return <WorksheetHeading />;
    case "lead-in": return <Locked><Bold>{seniorCoverText(draft, language).dbqLeadIn}</Bold></Locked>;
    case "group": return <GroupLead position={position} />;
    case "source": return <Source sectionId={sectionId} position={position} id={id} />;
    case "question": return <Question sectionId={sectionId} position={position} id={id} />;
    case "essays": {
      const { title, instruction } = seniorCoverText(draft, language).essay;
      return <Locked why="This follows the number of essays and the essay settings beside the paper.">
        {title && <strong className="pv-essay-title">{title}</strong>}<Bold>{instruction}</Bold>
      </Locked>;
    }
    case "essay": return <Essay position={position} id={id} />;
    case "ms-heading": return <SchemeHeading />;
    case "ms-essays": return <EssaySchemesHeading />;
    case "ms-essay-title": return <EssayWorksheetTitle scheme />;
    case "ms-essay": return <EssaySchemeBlock id={id} position={position} />;
    case "essay-title": return <EssayWorksheetTitle />;
    case "ms-block": return <SchemeBlock sectionId={sectionId} id={id} />;
    case "ms-empty": return <p className="pv-screen-only">Add questions to the paper to write their marking scheme.</p>;
    case "add": return <AddButtons actions={item.actions} onAdd={kind => insert(kind, { sectionId, id })} />;
    default: return <Locked>{seniorCoverText(draft, language).end}</Locked>;
  }
}
