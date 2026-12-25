import { useLayoutEffect, useMemo, useRef } from "react";
import { MAX_ANSWER_ROWS } from "../../../functions/marking-scheme/juniorAnswerSheet.mjs";
import { juniorAnswerSheet } from "./juniorSections.js";
import {
  AnswerBlock, AnswerGroupTitle, AnswerLines, AnswerSheetEnd, AnswerSheetHead
} from "./page-view/AnswerSheetParts.jsx";
import { patchItem } from "./page-view/juniorEdits.js";

/** Lines and guidance for each written answer space. Everything else follows the question paper. */
export function AnswerSheetEditor({ draft, setDraft }) {
  const blocks = useMemo(() => juniorAnswerSheet(draft), [draft]);
  const written = blocks.filter(block => block.kind === "lines");
  const change = (sectionId, entry, patch) => setDraft(previous => patchItem(previous, sectionId, entry.id, patch));

  return <>
    <p className="msg-note">
      The answer sheet uses the paper's heading and questions. Short questions and data-based questions get lines by
      their marks: 1 mark, 1 line; 2 marks, 2 lines; from 3 marks, 2 lines per mark. To write the marking scheme,
      use Page view: open the answer sheet and switch to Marking scheme.
    </p>
    {!written.length && <p className="msg-note">This paper has no short questions or data-based questions to set.</p>}
    {written.map(block => <fieldset className="qp-section-editor" key={block.sectionId}>
      <legend>{block.heading}</legend>
      {block.groups.map(group => group.items.map(entry => {
        const name = group.title ? `${group.title} (${entry.label})` : `Question ${entry.label}`;
        return <div className="msg-form-grid msg-as-entry" key={entry.id}>
          <label className="msg-field">
            <span>{name}: lines</span>
            <input type="number" min={1} max={MAX_ANSWER_ROWS} step={1} value={entry.rows} onChange={event => {
              const rows = Number(event.target.value);
              if (Number.isInteger(rows) && rows >= 1 && rows <= MAX_ANSWER_ROWS) {
                change(block.sectionId, entry, { answerRows: rows === entry.defaultRows ? undefined : rows });
              }
            }} />
            {entry.rows !== entry.defaultRows && <button type="button"
              onClick={() => change(block.sectionId, entry, { answerRows: undefined })}>Use {entry.defaultRows} (from the marks)</button>}
          </label>
          <label className="msg-field">
            <span>{name}: guidance for students (optional, one line of the box for each ruled line)</span>
            <textarea rows={2} maxLength={2000} value={entry.hints.join("\n").replace(/\n+$/, "")}
              placeholder="The author held a positive/negative* attitude. (*Circle the correct answer)"
              onChange={event => change(block.sectionId, entry, { answerHint: event.target.value })} />
          </label>
        </div>;
      }))}
    </fieldset>)}
  </>;
}

const SHEET_WIDTH = 794;

/** The whole answer sheet, shrunk to fit the preview column. */
export function AnswerSheetPreview({ draft }) {
  const root = useRef(null);
  const blocks = useMemo(() => juniorAnswerSheet(draft), [draft]);

  useLayoutEffect(() => {
    const element = root.current;
    const resize = () => element.style.setProperty("--as-zoom", String(Math.min(1, element.clientWidth / SHEET_WIDTH)));
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return <aside className="msg-panel msg-live-preview" aria-label="Answer sheet live preview">
    <h2>Live preview · Answer sheet</h2>
    <div ref={root} className="msg-as-preview">
      <div className="pv-sheet">
        <AnswerSheetHead draft={draft} />
        {blocks.map(block => <div key={block.sectionId}>
          <AnswerBlock block={block} />
          {block.groups?.map((group, g) => <div key={group.id}>
            {group.title && <AnswerGroupTitle group={group} first={g === 0} />}
            {group.items.map((entry, i) => <AnswerLines key={entry.id} entry={entry} first={i === 0}
              line={row => entry.hints[row] && <span className="msg-as-hint">{entry.hints[row]}</span>} />)}
          </div>)}
        </div>)}
        <AnswerSheetEnd />
      </div>
    </div>
  </aside>;
}
