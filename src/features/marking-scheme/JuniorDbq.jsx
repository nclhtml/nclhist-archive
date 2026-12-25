import { dbqPromptRows, dbqQuestionLabel, juniorDbqLayout } from "../../../functions/marking-scheme/juniorDbq.mjs";
import { makeDbqPrompt, makeDbqQuestion, makeDbqSet, makeDbqSource } from "./markingSchemeModel.js";
import { PhotoSetting, PhotoSpace } from "./JuniorSources.jsx";
import { MarkedPromptFields, MarkedPromptPreview } from "./JuniorWritten.jsx";
import { revealPreviewItem } from "./livePreview.js";

const updateItem = (items, id, update) => items.map(item => item.id === id ? { ...item, ...update(item) } : item);
const removeItem = (items, id) => items.filter(item => item.id !== id);

function focusItem(event, id) {
  event.stopPropagation();
  revealPreviewItem(event.currentTarget, id);
}

export function DbqEditor({ section, updateSection, uniformTest, visibleIds, select }) {
  const sets = section.dbqSets ?? [];
  const change = transform => updateSection(current => ({ dbqSets: transform(current.dbqSets ?? []) }));

  return <>
    <p className="msg-note">Add one or two sources to each set. Source letters continue across sets in print order.
      If you add or remove a source, check the source references in your questions.</p>
    {juniorDbqLayout(sets, uniformTest).map(({ set, sources, instruction }, index) => {
      if (visibleIds && !visibleIds.includes(set.id)) return null;
      const edit = update => change(list => updateItem(list, set.id, update));
      const editSources = transform => edit(current => ({ sources: transform(current.sources) }));
      const editQuestions = transform => edit(current => ({ questions: transform(current.questions) }));

      return <fieldset className="qp-section-editor" key={set.id} onFocus={event => focusItem(event, set.id)}>
        <legend>DBQ set {index + 1}</legend>
        <p className="msg-note">{instruction}</p>
        <label className="msg-field"><span>Marks for this set (optional)</span>
          <input type="number" min={1} max={1000} step={1} value={set.marks}
            onChange={event => {
              const marks = event.target.value;
              edit(() => ({ marks }));
            }} />
        </label>
        {sources.map(source => {
          const editSource = patch => editSources(items => updateItem(items, source.id, () => patch));
          return <fieldset className="msg-source-box" key={source.id} onFocus={event => focusItem(event, source.id)}>
            <legend>Source {source.label}</legend>
            <label className="msg-field"><span>Source description</span>
              <input maxLength={2000} value={source.description}
                onChange={event => editSource({ description: event.target.value })} />
            </label>
            <label className="msg-field"><span>Boxed extract</span>
              <textarea rows={4} maxLength={20000} value={source.extract}
                onChange={event => editSource({ extract: event.target.value })} />
            </label>
            <PhotoSetting item={source} onChange={({ photoPlaceholder }) => editSource({ photoPlaceholder })} />
            <label className="msg-field"><span>Caption below source (optional)</span>
              <textarea rows={2} maxLength={2000} value={source.caption ?? ""}
                onChange={event => editSource({ caption: event.target.value })} />
            </label>
            <label className="msg-field"><span>Glossary note below source (optional)</span>
              <textarea rows={2} maxLength={2000} value={source.glossary ?? ""}
                onChange={event => editSource({ glossary: event.target.value })} />
            </label>
            <button type="button" disabled={sources.length === 1}
              onClick={() => editSources(items => removeItem(items, source.id))}>Remove Source {source.label}</button>
          </fieldset>;
        })}
        <button type="button" disabled={sources.length >= 2}
          onClick={() => editSources(items => [...items, makeDbqSource()])}>+ Add second source</button>
        {set.questions.map((question, i) => {
          const editQuestion = update => editQuestions(items => updateItem(items, question.id, update));
          const editParts = transform => editQuestion(current => ({ subquestions: transform(current.subquestions) }));
          const label = dbqQuestionLabel(i);
          return <fieldset className="msg-source-box" key={question.id} onFocus={event => focusItem(event, question.id)}>
            <legend>Question {label}</legend>
            <MarkedPromptFields item={question} edit={patch => editQuestion(() => patch)}
              marksRequired={!question.subquestions.length}
              promptLabel={question.subquestions.length ? "Shared prompt (optional)" : "Question prompt"} />
            {question.subquestions.map((subquestion, j) => {
              const subLabel = dbqQuestionLabel(i, j);
              return <fieldset className="msg-source-box" key={subquestion.id} onFocus={event => focusItem(event, subquestion.id)}>
                <legend>Subquestion {subLabel}</legend>
                <MarkedPromptFields item={subquestion} marksRequired
                  edit={patch => editParts(items => updateItem(items, subquestion.id, () => patch))} />
                <button type="button" onClick={() => editParts(items => removeItem(items, subquestion.id))}>
                  Remove {subLabel}
                </button>
              </fieldset>;
            })}
            <div className="msg-actions">
              <button type="button" disabled={question.subquestions.length >= 26}
                onClick={() => editParts(items => [...items, makeDbqPrompt()])}>+ Add subquestion</button>
              <button type="button" disabled={set.questions.length === 1}
                onClick={() => editQuestions(items => removeItem(items, question.id))}>Remove question {label}</button>
            </div>
          </fieldset>;
        })}
        <div className="msg-actions">
          <button type="button" disabled={set.questions.length >= 26}
            onClick={() => editQuestions(items => [...items, makeDbqQuestion()])}>+ Add question</button>
          <button type="button" onClick={() => change(items => removeItem(items, set.id))}>Remove DBQ set {index + 1}</button>
        </div>
      </fieldset>;
    })}
    <button type="button" disabled={sets.length >= 26} onClick={() => {
      const set = makeDbqSet();
      change(items => [...items, set]);
      select(set.id);
    }}>+ Add DBQ set</button>
  </>;
}

export function DbqPreview({ sets, uniformTest, visibleIds }) {
  return juniorDbqLayout(sets, uniformTest).map(({ set, sources, instruction }, index) => (!visibleIds || visibleIds.includes(set.id)) && (
    <div key={set.id} data-preview-id={set.id} className="msg-dbq-set">
      <p>{index + 1}. {instruction}</p>
      {sources.map(source => <div key={source.id} className="msg-source-preview" data-preview-id={source.id}>
        <strong>Source {source.label}:</strong>{source.description.trim() && ` ${source.description.trim()}`}
        {source.extract.trim() && <div className="msg-extract-box">{source.extract}</div>}
        {source.photoPlaceholder && <PhotoSpace />}
        {source.caption?.trim() && <p className="msg-dbq-source-caption">{source.caption.trim()}</p>}
        {source.glossary?.trim() && <p className="msg-dbq-glossary">{source.glossary.trim()}</p>}
      </div>)}
      <div className={set.questions.some(question => question.subquestions.length) ? "msg-dbq-subquestions" : undefined}>
        {set.questions.map((question, i) => <div key={question.id} data-preview-id={question.id}>
          {dbqPromptRows(question, i).map(row => <div key={row.id} className="msg-mc-question msg-dbq-question"
            data-preview-id={row.id !== question.id ? row.id : undefined}>
            <span>{row.label}</span>
            <MarkedPromptPreview item={row} />
          </div>)}
        </div>)}
      </div>
    </div>
  ));
}
