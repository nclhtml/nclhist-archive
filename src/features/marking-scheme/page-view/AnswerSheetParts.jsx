import CoverGrid from "./CoverGrid.jsx";
import { Locked } from "./PaperFields.jsx";
import { juniorCoverText } from "./juniorPaper.js";

/*
 * The parts of the S1-S3 answer sheet and marking scheme, drawn with the sizes of the Word file (1px is 15 twips).
 * The page view fills the cells with editable wording; the Basic view preview with plain text.
 */

const SAME = "This uses the same details as the question paper. Change them there.";

export function AnswerSheetHead({ draft, title = "Answer Sheet" }) {
  const text = juniorCoverText(draft);
  const value = content => content ? <Locked why={SAME}>{content}</Locked> : null;
  return <>
    <Locked why={SAME} className="pv-cover-heading pv-as-cover">
      {[draft.cover.schoolEn, text.title, `${draft.cover.form} History`, title].map((line, i) =>
        <span key={i}>{line}</span>)}
    </Locked>
    <CoverGrid timeLabel={text.labels.time} fullMark={text.fullMark} fullMarkWhy={SAME}
      date={value(text.date && <>{text.date.day}<sup>{text.date.suffix}</sup>{text.date.rest}</>)}
      duration={value(text.duration)} session={value(text.session)} />
  </>;
}

const none = () => null;

/** cell(box) draws what is written in a box: nothing on the answer sheet. */
function BoxesTable({ block, cell }) {
  return <table className={`pv-as-boxes is-${block.size}`}>
    <tbody>
      {block.rows.flatMap((cells, row) => [
        <tr key={`n${row}`} className="pv-as-numbers">{cells.map(box => <td key={box.label}>{box.label}</td>)}</tr>,
        <tr key={`a${row}`} className="pv-as-answers">{cells.map(box => <td key={box.label}>{cell(box)}</td>)}</tr>
      ])}
    </tbody>
  </table>;
}

/** slot(sequence, index) draws a letter of the order: nothing on the answer sheet. */
function SequenceTable({ block, slot }) {
  return <table className="pv-as-sequence">
    <tbody>
      {block.rows.map((cells, row) => <tr key={row}>
        {cells.flatMap(sequence => [
          <td key={sequence.label}>{sequence.label}</td>,
          <td key={`${sequence.label}-line`} className="pv-as-sequence-line">
            <div className="pv-as-arrows">
              {sequence.values.map((_, i) => <span key={i} className="pv-as-slot">
                {slot(sequence, i)}
                {i < sequence.values.length - 1 && <span className="pv-as-arrow" aria-hidden="true">→</span>}
              </span>)}
            </div>
          </td>
        ])}
      </tr>)}
    </tbody>
  </table>;
}

/** A section's heading and, except for written answers, its whole answer space. */
export function AnswerBlock({ block, cell = none, slot = none, scheme = false }) {
  return <>
    <div className="pv-as-heading">{block.heading}</div>
    {block.kind === "mcSheet" && <div>{block.instruction}</div>}
    {block.kind === "boxes" && <BoxesTable block={block} cell={cell} />}
    {block.kind === "sequence" && <SequenceTable block={block} slot={slot} />}
    {block.kind === "outline" && <em>Draft: Add {scheme ? "the answers" : "answer spaces"} for this section in Word.</em>}
  </>;
}

/** "Question 1    (9 marks)" above a DBQ set's answer spaces. */
export function AnswerGroupTitle({ group, first }) {
  return <div className={`pv-as-group${first ? " is-first" : ""}`}><span>{group.title}</span><span>{group.marks}</span></div>;
}

/**
 * One question's ruled answer space. line(row) draws the wording written in a line, which runs across the
 * marks column except in the last line.
 */
export function AnswerLines({ entry, first, line, scheme = false }) {
  return <table className={`pv-as-lines${first ? " is-first" : ""}${scheme ? " is-scheme" : ""}`}>
    <colgroup><col className="pv-as-label" /><col className="pv-as-words" /><col /></colgroup>
    <tbody>
      {Array.from({ length: entry.rows }, (_, row) => row < entry.rows - 1
        ? <tr key={row}><td>{row ? null : entry.label}</td><td colSpan={2}>{line(row)}</td></tr>
        : <tr key={row} className="pv-as-last">
          <td>{row ? null : entry.label}</td>
          <td>{line(row)}</td>
          <td>{entry.marks}</td>
        </tr>)}
    </tbody>
  </table>;
}

export const AnswerSheetEnd = () => <Locked className="pv-as-end">END OF PAPER</Locked>;
