import {
  formatMarks, layoutForBlock, parenthesized, questionNumber, showExamplesForBlock
} from "../markingSchemeModel.js";
import { AddButtons, Locked, MarksButton, ValueButton, Words } from "./PaperFields.jsx";
import { placeKey, usePaper } from "./paperContext.js";
import { localField, paperGroups, questionLabel } from "./seniorEdits.js";
import {
  answerField, BANDS, changeBlock, essayScheme, joinAnswer, joinEssayPoint, parseField, SCHEME, setEssaySchemeText,
  setSchemeText, splitAnswer, splitEssayPoint
} from "./schemeEdits.js";
import { essayList } from "./seniorEdits.js";
import { worksheetTitle } from "../markingSchemeModel.js";
import { localizePaper } from "../paperModel.js";
import { seniorCoverText } from "./seniorPaper.js";
import "./page-view.css";

const TWIPS = 15;
const blank = value => !String(value ?? "").trim();
const WHY_LABEL = "Numbers and letters come from the question paper.";

/** One row of the Word table: cells are [first column, columns spanned, content, class]. */
function Row({ columns, before = 0, gap, unprinted = false, cells }) {
  return <div className={`pv-ms-row${unprinted ? " pv-unprinted" : ""}`}
    style={{ gridTemplateColumns: columns, paddingTop: before / TWIPS, paddingBottom: gap / TWIPS }}>
    {cells.map(([start, span, content, className = ""], i) => content !== null &&
      <div key={i} className={className} style={{ gridColumn: `${start + 1} / span ${span}` }}>{content}</div>)}
  </div>;
}

/** Buttons under a scheme that add to it or switch an option. They are not printed. */
function SchemeButtons({ sectionId, id, block }) {
  const { insert, edit } = usePaper();
  const place = { sectionId, id, pane: SCHEME };
  const toggle = (label, on, change) => <button type="button" className={`pv-add pv-toggle${on ? " is-on" : ""}`}
    aria-pressed={on} onClick={() => edit(current => changeBlock(current, id, change))}>{label}: {on ? "on" : "off"}</button>;
  return <div className="pv-unprinted pv-scheme-buttons">
    <div className="pv-adds">
      {[["ms-answer", "Answer"], ["ms-group", "Heading with answers"], ["ms-level", "Level descriptor"]].map(([kind, label]) =>
        <button type="button" className="pv-add" key={kind} onClick={() => insert(kind, place)}>+ {label}</button>)}
      {toggle("“e.g.”", showExamplesForBlock(block), () => ({ examplesMode: showExamplesForBlock(block) ? "off" : "on" }))}
      {toggle("Full width", block.extendAnswers === true, () => ({ extendAnswers: !block.extendAnswers }))}
    </div>
  </div>;
}

export function SchemeHeading() {
  const { draft, language } = usePaper();
  const text = seniorCoverText(draft, language);
  return <Locked why="The heading follows the exam cover." className="pv-ms-heading">
    {[text.school, text.term, text.form + text.paper, text.scheme.kind].map((line, i) => <span key={i}>{line}</span>)}
    {text.scheme.part && <strong className="pv-ms-part">{text.scheme.part}</strong>}
  </Locked>;
}

/** One question's marking scheme, laid out with the column widths of the Word table. */
export default function SchemeBlock({ sectionId, id }) {
  const { draft, language, edit, focusPlace, selection } = usePaper();
  // Optional headings and details appear where the teacher is working, to keep the page clear.
  const here = selection?.id === id && selection.pane === SCHEME ? parseField(selection.field) : {};
  const groups = paperGroups(draft);
  const position = groups.findIndex(item => item.section.id === sectionId);
  const group = groups[position];
  const index = group.questions.findIndex(block => block.id === id);
  const block = group.questions[index];
  const { widths, hasSubquestion } = layoutForBlock(block, language);
  const columns = widths.map(width => `${width / TWIPS}px`).join(" ");
  const examples = showExamplesForBlock(block);
  const extend = block.extendAnswers === true;
  const level = hasSubquestion ? 3 : 2;
  const example = examples ? level + 1 : null;
  const bullet = level + 1 + (examples ? 1 : 0);
  const answer = bullet + 1;
  const marks = answer + 1;
  const content = level + 1;
  const words = (field, value, props) => <Words multiline rich={language} sectionId={sectionId} id={id} field={field}
    maxLength={20000} value={value ?? ""} set={(current, text) => setSchemeText(current, id, field, language, text)} {...props} />;
  const number = draft.exam ? (index === 0 ? `${position + 1}.` : "") : questionNumber(block.number);
  const local = field => block[localField(field, language)];
  const name = `DBQ ${position + 1}, question ${questionLabel(group.questions, id)}`.trimEnd();

  const textKey = language === "zh" ? "textZh" : "text";
  const cluesKey = language === "zh" ? "cluesZh" : "clues";
  const isEmpty = item => blank(item[textKey]) && blank(item[cluesKey]);
  // Word leaves out empty groups, and only groups after a printed one get space above.
  const printedBefore = block.answerGroups.map((answerGroup, g) => block.answerGroups.slice(0, g).some(previous =>
    !blank(previous[localField("heading", language)]) || previous.answers.some(item => !isEmpty(item))));
  const answerRows = block.answerGroups.map((answerGroup, g) => {
    const heading = answerGroup[localField("heading", language)] ?? "";
    const spacing = printedBefore[g] ? 160 : 0;
    const firstShown = answerGroup.answers.find(item => !isEmpty(item))?.id;
    return <div key={answerGroup.id} className="pv-ms-group">
      {(!blank(heading) || here.group === answerGroup.id) && <Row columns={columns} before={spacing} gap={40} unprinted={blank(heading)} cells={[
        [content, marks - content + (extend ? 1 : 0), words(`ms-head.${answerGroup.id}`, heading, {
          label: `Heading ${g + 1}`, multiline: false, placeholder: "Heading, such as Reasons: (optional)"
        })]
      ]} />}
      {answerGroup.answers.map(item => {
        const text = item[textKey];
        const clues = item[cluesKey];
        const empty = isEmpty(item);
        const first = item.id === firstShown;
        return <Row key={item.id} columns={columns} gap={40} unprinted={empty}
          before={blank(heading) && first ? spacing : 0} cells={[
            ...(examples ? [[example, 1, first ? <Locked why="“e.g.” is added to the first answer.">
              {language === "zh" ? "例：" : "e.g."}</Locked> : ""]] : []),
            [bullet, 1, <Locked why="Each answer starts with a dash.">-</Locked>],
            [answer, extend ? 2 : 1, <>
              {words(answerField(answerGroup.id, item.id), text, {
                label: `Answer, ${name}`, placeholder: "Type an answer. Enter starts the next one.",
                onSplit(before, after) {
                  const result = splitAnswer(draft, id, answerGroup.id, item.id, language, before, after);
                  edit(() => result.draft);
                  focusPlace({ sectionId, id, field: result.field, pane: SCHEME }, 0);
                },
                onJoin(step) {
                  if (step > 0) return;
                  const result = joinAnswer(draft, id, answerGroup.id, item.id, language);
                  if (!result) return;
                  edit(() => result.draft);
                  focusPlace({ sectionId, id, field: result.field, pane: SCHEME }, result.caret);
                }
              })}
              {(!blank(clues) || here.answer === item.id) && <div className={blank(clues) ? "pv-optional" : undefined}>
                {words(`ms-clue.${answerGroup.id}.${item.id}`, clues, {
                  label: `Supporting details, ${name}`, placeholder: "Supporting details (optional)"
                })}
              </div>}
            </>]
          ]} />;
      })}
    </div>;
  });

  return <div className="pv-ms-block">
    <Row columns={columns} gap={180} cells={[
      [0, 1, <Locked why={WHY_LABEL}>{number}</Locked>],
      [1, 1, <Locked why={WHY_LABEL}>{parenthesized(block.part)}</Locked>],
      ...(hasSubquestion ? [[2, 1, <Locked why={WHY_LABEL}>{parenthesized(block.sub)}</Locked>]] : []),
      [level, marks - level, words("ms-question", local("question"), {
        label: `Marking scheme wording, ${name}`, placeholder: "Question wording for the marking scheme"
      }), "pv-bold"],
      [marks, 1, <MarksButton sectionId={sectionId} id={id} value={block.marks} name={name}
        required={false} maxLength={200} format={value => formatMarks(value, language)}
        help="Type a number. The question paper uses the same marks." />, "pv-ms-marks"]
    ]} />
    {block.levels.map(item => <Row key={item.id} columns={columns} gap={180}
      unprinted={[item.label, item[localField("description", language)], item.marks].every(blank)} cells={[
        [level, 1, words(`ms-llabel.${item.id}`, item.label, { label: "Level", multiline: false, placeholder: "L1", maxLength: 100 }), "pv-bold"],
        [content, marks - content, words(`ms-ldesc.${item.id}`, item[localField("description", language)], {
          label: `Level ${item.label} descriptor`, placeholder: "Describe this level"
        })],
        [marks, 1, <ValueButton id={id} field={`ms-lmarks.${item.id}`} title={`Maximum marks for level ${item.label}`}
          value={formatMarks(item.marks, language, true)} hint="(max.)">
          <label>Maximum marks, shared by both languages
            <input value={item.marks} maxLength={200} placeholder="3" onChange={event => {
              const value = event.target.value;
              edit(current => setSchemeText(current, id, `ms-lmarks.${item.id}`, language, value),
                placeKey({ id, field: `ms-lmarks.${item.id}` }));
            }} />
          </label>
        </ValueButton>, "pv-ms-marks"]
      ]} />)}
    {answerRows}
    {selection?.id === id && selection.pane === SCHEME && <SchemeButtons sectionId={sectionId} id={id} block={block} />}
  </div>;
}

/** "Part B (Essay-type questions) — 25 marks" above the exam's essay schemes. */
export function EssaySchemesHeading() {
  const { draft, language } = usePaper();
  return <Locked className="pv-bold pv-ms-essays">{seniorCoverText(draft, language).scheme.essays}</Locked>;
}

/** The title of an essay practice worksheet, on the paper or on its marking scheme. */
export function EssayWorksheetTitle({ scheme = false }) {
  const { draft, language } = usePaper();
  const zh = language === "zh";
  const heading = scheme && draft.paper.worksheet?.enabled ? worksheetTitle(localizePaper(draft.paper, language), language) : "";
  return <Locked why="The title follows the worksheet heading." className="pv-essay-worksheet">
    {heading && <strong className="pv-essay-heading">{heading}</strong>}
    <strong className="pv-essay-worksheet-title">
      {scheme ? zh ? "歷史科論述題評分參考" : "History Essay Marking Scheme" : zh ? "歷史科論述題" : "History Essay Questions"}
    </strong>
  </Locked>;
}

const BULLET = /^\s*(?:[-–—]\s+|[•●▪]\s*)(.+)$/u;

/** Rubric wording as Word prints it: a line starting with "- " becomes a dash with a hanging indent. */
export function CriteriaLines({ text, placeholder }) {
  if (blank(text)) return <span className="pv-screen-only">{placeholder}</span>;
  return text.split(/\r\n|\r|\n/).map((line, i) => {
    const bullet = line.trim().match(BULLET);
    return bullet
      ? <div key={i} className="pv-es-line is-bullet"><span>–</span><span>{bullet[1]}</span></div>
      : <div key={i} className="pv-es-line">{line.trim() || "\u00a0"}</div>;
  });
}

/** One essay's rubric and suggested points, laid out like the Word marking scheme. */
export function EssaySchemeBlock({ id, position }) {
  const { draft, language, edit, focusPlace, selection, insert } = usePaper();
  const zh = language === "zh";
  const essay = essayList(draft).find(item => item.id === id);
  const { criteria, points } = essayScheme(draft, id, language);
  const here = selection?.id === id && selection.pane === SCHEME ? selection.field ?? "" : "";
  const place = field => ({ sectionId: "essays", id, field, pane: SCHEME });
  const words = (field, value, props) => <Words multiline sectionId="essays" id={id} field={field} value={value ?? ""}
    set={(current, text) => setEssaySchemeText(current, id, field, language, text)} {...props} />;
  const shown = points.some(point => !blank(point.text));

  return <div className="pv-es">
    <div className="pv-es-question pv-bold">
      <Locked why="Change the essay question on the question paper.">{position + 1}.{"\u00a0\u00a0"}
        {blank(essay[language]) ? <em className="pv-screen-only">Type the question on the question paper.</em> : essay[language]}</Locked>
    </div>
    {draft.exam && <Locked className="pv-bold pv-es-label">{zh ? "評分標準" : "Marking scheme"}</Locked>}
    <table className="pv-es-table">
      <colgroup><col style={{ width: "72.3%" }} /><col style={{ width: "16.4%" }} /><col style={{ width: "11.3%" }} /></colgroup>
      <thead><tr>
        {(zh ? ["評分準則", "最高表現\n等級", "分數"] : ["Criteria", "Highest band\nof performance", "Marks"])
          .map(head => <th key={head}><Locked>{head}</Locked></th>)}
      </tr></thead>
      <tbody>{BANDS.map(([band, marks], i) => <tr key={band}>
        <td>{here === `es-crit.${i}`
          ? words(`es-crit.${i}`, criteria[i], {
            label: `Essay ${position + 1}, band ${band} criteria`, maxLength: 5500,
            placeholder: "Start a line with “- ” for a bullet."
          })
          : <div className="pv-es-criteria" role="button" tabIndex={0} aria-label={`Essay ${position + 1}, band ${band} criteria`}
            // Opening on focus covers both a click and Tab. The page would otherwise select the essay without this cell.
            onFocus={event => {
              event.stopPropagation();
              focusPlace(place(`es-crit.${i}`));
            }}
            onClick={event => event.stopPropagation()}>
            <CriteriaLines text={criteria[i]} placeholder={i ? "Criteria for this band" : "Criteria for the top band"} />
          </div>}</td>
        <td><Locked why="The bands follow the DSE scale.">{band}</Locked></td>
        <td><Locked why="The bands follow the DSE scale.">{marks}</Locked></td>
      </tr>)}</tbody>
    </table>
    {points.length > 0 && <div className={`pv-es-aspects${shown ? "" : " pv-unprinted"}`}>
      <Locked>{draft.exam ? zh ? "可能涵蓋以下方面：" : "Possible aspects to cover:"
        : zh ? "可論及以下方面：" : "The following aspects may be covered:"}</Locked>
    </div>}
    {points.map((point, i) => <div key={i} className={blank(point.text) ? "pv-unprinted" : undefined}>
      {(!blank(point.heading) || here === `es-point.${i}` || here === `es-head.${i}`) &&
        <div className={`pv-es-head${blank(point.heading) ? " pv-optional" : ""}`}>
          {words(`es-head.${i}`, point.heading, { label: `Essay ${position + 1}, heading before point ${i + 1}`, multiline: false,
            maxLength: 200, placeholder: "Heading above this point (optional)" })}
        </div>}
      <div className="pv-es-point">
        <Locked why="Each suggested point starts with a dash.">–</Locked>
        {words(`es-point.${i}`, point.text, {
          label: `Essay ${position + 1}, suggested point ${i + 1}`, maxLength: 4000,
          placeholder: "Type a point. Enter starts the next one.",
          onSplit(before, after) {
            const result = splitEssayPoint(draft, id, i, language, before, after);
            if (!result) return;
            edit(() => result.draft);
            focusPlace(place(result.field), 0);
          },
          onJoin(step) {
            const result = step < 0 && joinEssayPoint(draft, id, i, language);
            if (!result) return;
            edit(() => result.draft);
            focusPlace(place(result.field), result.caret);
          }
        })}
      </div>
    </div>)}
    <div className="pv-unprinted pv-scheme-buttons">
      <AddButtons actions={[{ kind: "es-point", label: "Suggested point" }]} onAdd={kind => insert(kind, place(here))} />
    </div>
  </div>;
}
