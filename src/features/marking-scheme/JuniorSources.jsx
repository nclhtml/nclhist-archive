import { useState } from "react";
import { matchingLayout, separateMatchingLayout } from "../../../functions/marking-scheme/juniorMatching.mjs";
import {
  insertMatchingBlock, makeMatchingBlock, makeMatchingItem, makeQuestionSource, matchingStart, moveMatchingBlock,
  removeMatchingBlock
} from "./markingSchemeModel.js";
import { revealPreviewItem } from "./livePreview.js";

const letter = i => String.fromCharCode(65 + i);
const layouts = { columns: "Two columns", table: "Table", figure: "Figure / map" };

export function PhotoSetting({ item, onChange }) {
  return <label className="msg-checkbox">
    <input type="checkbox" checked={Boolean(item.photoPlaceholder || item.photo)}
      onChange={event => onChange({ photoPlaceholder: event.target.checked, photo: null })} />
    <span>{item.photo ? "Reserve space for the saved photo in Word" : "Reserve space for a photo"}</span>
  </label>;
}

export function PhotoSpace({ compact = false }) {
  return <div className={`msg-photo-space${compact ? " is-compact" : ""}`}>Insert image here in Word</div>;
}

export function SourceEditor({ source, update, number, available }) {
  if (!source) return <button type="button" onClick={() => update(makeQuestionSource())}>+ Source before question {number}</button>;
  return (
    <fieldset className="msg-source-box">
      <legend>Unnumbered source before question {number}</legend>
      <label className="msg-field"><span>Use this source for</span>
        <select value={source.span} onChange={event => update({ span: Number(event.target.value) })}>
          {Array.from({ length: available }, (_, i) =>
            <option key={i} value={i + 1}>{i ? `Questions ${number}–${number + i}` : `Question ${number}`}</option>)}
        </select>
      </label>
      <label className="msg-field"><span>Instruction or description ({"{questions}"} updates automatically)</span>
        <textarea rows={2} maxLength={2000} value={source.instruction}
          onChange={event => update({ instruction: event.target.value })} />
      </label>
      <label className="msg-field"><span>Boxed extract (optional)</span>
        <textarea rows={4} maxLength={20000} value={source.extract}
          onChange={event => update({ extract: event.target.value })} />
      </label>
      <PhotoSetting item={source} onChange={update} />
      <button type="button" onClick={() => update(null)}>Remove source</button>
    </fieldset>
  );
}

export function SourcePreview({ source, number, uniformTest }) {
  if (!source) return null;
  const range = source.span === 1 ? `question ${number}` : `questions ${number}${uniformTest ? "-" : "–"}${number + source.span - 1}`;
  return <div className="msg-source-preview">
    <p style={{ whiteSpace: "pre-line" }}>{source.instruction.replaceAll("{questions}", range)}</p>
    {source.extract.trim() && <div className="msg-extract-box">{source.extract}</div>}
    {(source.photoPlaceholder || source.photo) && <PhotoSpace />}
  </div>;
}

function Items({ title, setTitle, items, change, first, name, placeholder }) {
  return <div>
    <label className="msg-field"><span>{name} heading</span>
      <input value={title} placeholder={placeholder} maxLength={200} onChange={event => setTitle(event.target.value)} />
    </label>
    {items.map((item, i) => {
      const label = first === undefined ? letter(i) : first === null ? "—" : first + i;
      const edit = patch => change(rows => rows.map(row => row.id === item.id ? { ...row, ...patch } : row));
      return <div className="msg-match-item" key={item.id} onFocus={event => {
        event.stopPropagation();
        revealPreviewItem(event.currentTarget, item.id);
      }}>
        <label className="msg-field"><span>{name} · {label}</span>
          <textarea rows={2} value={item.text} maxLength={2000} onChange={event => edit({ text: event.target.value })} />
        </label>
        <PhotoSetting item={item} onChange={edit} />
        <button type="button" disabled={items.length === 1}
          onClick={() => change(rows => rows.filter(row => row.id !== item.id))}>Remove {label}</button>
      </div>;
    })}
    <button type="button" disabled={items.length >= (first === undefined ? 26 : 100)}
      onClick={() => change(rows => [...rows, makeMatchingItem()])}>+ Add item to {name.toLowerCase()}</button>
  </div>;
}

export function MatchingEditor({ section, first, updateSection, visibleIds, select }) {
  const [nextRelation, setNextRelation] = useState("linked");
  const blocks = section.matching ?? [];
  const change = transform => updateSection(current => ({ matching: transform(current.matching ?? []) }));

  function addLayout(kind) {
    const block = makeMatchingBlock(kind);
    change(list => {
      const end = visibleIds ? list.findLastIndex(item => visibleIds.includes(item.id)) + 1 : list.length;
      return insertMatchingBlock(list, block, end, nextRelation);
    });
    select(block.id);
    setNextRelation("linked");
  }

  const last = visibleIds ? blocks.findLast(block => visibleIds.includes(block.id)) : blocks.at(-1);
  return <>
    <p className="msg-note">Link tables and figures that share instructions, or start a new set.
      Paired columns always stand alone. Use numbers for questions and letters for choices.
      Blank headings and the old Column A/B defaults are lettered in order across the section.
      Insert labelled maps in Word.</p>
    {matchingLayout(blocks).map(({ block, first: firstInSet, set, suggested, placeholder, rightPlaceholder }, i) => {
      if (visibleIds && !visibleIds.includes(block.id)) return null;
      const start = matchingStart(blocks, i, first);
      const edit = patch => change(list => list.map(item => item.id !== block.id ? item :
        { ...item, ...(typeof patch === "function" ? patch(item) : patch) }));
      const field = (key, name, firstItem) => <Items name={name} first={firstItem} items={block[key]}
        title={key === "items" ? block.title : block.rightTitle}
        placeholder={key === "items" ? placeholder : rightPlaceholder}
        setTitle={value => edit(key === "items" ? { title: value } : { rightTitle: value })}
        change={transform => edit(current => ({ [key]: transform(current[key]) }))} />;
      return <fieldset className="qp-section-editor" key={block.id}
        onFocus={event => revealPreviewItem(event.currentTarget, block.id)}>
        <legend>Set {set} · {i + 1}. {layouts[block.kind]}</legend>
        {i > 0 && !separateMatchingLayout(blocks[i - 1], block) && <label className="msg-field"><span>Link to previous layout?</span>
          <select value={firstInSet ? "new" : "linked"}
            onChange={event => {
              edit({ startsNewSet: event.target.value === "new" });
              select(block.id);
            }}>
            <option value="linked">Link to previous layout</option>
            <option value="new">Start a new matching set</option>
          </select>
        </label>}
        {firstInSet && <label className="msg-checkbox">
          <input type="checkbox" checked={Boolean(block.reuseChoices)}
            onChange={event => edit({ reuseChoices: event.target.checked })} />
          <span>Choices may be used more than once (automatic instructions)</span>
        </label>}
        <label className="msg-field">
          <span>{firstInSet ? "Set instructions (optional override)" : "Additional instructions (optional)"}</span>
          <textarea rows={2} maxLength={2000} value={block.instruction} placeholder={suggested}
            onChange={event => edit({ instruction: event.target.value })} />
        </label>
        {block.kind === "columns" && <div className="msg-match-columns">
          {field("items", "Left column", start)}{field("answers", "Right column", undefined)}
        </div>}
        {block.kind === "table" && <>
          <div className="msg-form-grid">
            <label className="msg-field"><span>Item labels</span>
              <select value={block.labels} onChange={event => edit({ labels: event.target.value })}>
                <option value="numbers">Questions (1, 2, 3…)</option>
                <option value="letters" disabled={block.items.length > 26}>Choices (A, B, C…)</option>
              </select>
            </label>
            <label className="msg-field"><span>Items per row</span>
              <select value={block.columns} onChange={event => edit({ columns: Number(event.target.value) })}>
                {[1, 2, 3, 4].map(n => <option key={n}>{n}</option>)}
              </select>
            </label>
          </div>
          {field("items", "Table", block.labels === "numbers" ? start : undefined)}
        </>}
        {block.kind === "figure" && <>
          <label className="msg-field">            <span>Figure heading</span>
            <input value={block.title} placeholder={placeholder} maxLength={200}
              onChange={event => edit({ title: event.target.value })} />
          </label>
          <p className="msg-note">This reserves space for a figure or map in Word.</p>
        </>}
        <div className="msg-actions">
          {[-1, 1].map(delta => <button key={delta} type="button" disabled={!blocks[i + delta]}
            onClick={() => change(list => moveMatchingBlock(list, i, delta))}>Move {delta < 0 ? "up" : "down"}</button>)}
          <button type="button" onClick={() => change(list => removeMatchingBlock(list, block.id))}>
            Remove layout
          </button>
        </div>
      </fieldset>;
    })}
    {last && last.kind !== "columns" && <label className="msg-field"><span>When adding the next table or figure</span>
      <select value={nextRelation} onChange={event => setNextRelation(event.target.value)}>
        <option value="linked">Link to previous layout</option>
        <option value="new">Start a new matching set</option>
      </select>
    </label>}
    <div className="msg-actions">
      {Object.entries(layouts).map(([kind, label]) =>
        <button type="button" key={kind} disabled={blocks.length >= 40}
          onClick={() => addLayout(kind)}>+ {label}</button>)}
    </div>
  </>;
}

export function MatchingPreview({ blocks, first, visibleIds }) {
  return matchingLayout(blocks).map(({ block, instruction, heading, rightHeading }, i) => {
    if (visibleIds && !visibleIds.includes(block.id)) return null;
    const start = matchingStart(blocks, i, first);
    function grid(items, title, numbered, columns = 1) {
      return <div>
        {title && <strong className={block.kind === "columns" ? "msg-match-heading" : undefined}>{title}</strong>}
        <div className="msg-match-grid" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
          {items.map((item, i) => <div key={item.id} data-preview-id={item.id}>
            <span>{numbered ? start === null ? "—" : start + i : letter(i)}.</span>
            <div>{item.text}{(item.photoPlaceholder || item.photo) && <PhotoSpace compact />}</div>
          </div>)}
        </div>
      </div>;
    }
    return <div key={block.id} data-preview-id={block.id} className="msg-source-preview">
      {instruction && <p>{instruction}</p>}
      {block.kind === "columns" && <div className="msg-match-columns">
        {grid(block.items, heading, true)}{grid(block.answers, rightHeading, false)}
      </div>}
      {block.kind === "table" && grid(block.items, heading, block.labels === "numbers", block.columns)}
      {block.kind === "figure" && <><strong>{heading}</strong><PhotoSpace /></>}
    </div>;
  });
}
