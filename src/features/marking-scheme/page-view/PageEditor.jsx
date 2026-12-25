import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import PageToolbar from "./PageToolbar.jsx";
import { placeCaret, readSelection, readText } from "./editableText.js";
import { layoutPages } from "./pageLayout.js";
import { PaperContext, placeKey } from "./paperContext.js";
import "./page-view.css";

// A4 height less the Word file's top and bottom margins, in CSS pixels.
const PAGE_TEXT_HEIGHT = (16838 - 2 * 1080) / 15;
const ONE_PAGE = { breaks: [], pages: 1, space: 0 };

/** Buttons and hints for optional wording take up space on the screen, but not in Word. */
function measureItem(element) {
  const height = element.offsetHeight;
  if (element.dataset.flow === "screen") return { height: 0, screen: height };
  const hints = [...element.querySelectorAll(".pv-optional:has(> .pv-text:empty), .pv-unprinted")]
    .reduce((sum, hint) => sum + hint.offsetHeight, 0);
  return { height: height - hints, screen: hints, keepNext: element.dataset.flow === "keep" };
}

function PageFoot({ footer, number, total, space }) {
  return <>
    <div style={{ height: space }} />
    <div className="pv-foot">
      {footer && <><span>{footer.label}</span><span>{footer.page(number, total)}</span></>}
    </div>
  </>;
}

function Sheet({ sheetKey, items, selection, renderItem, footer, firstPage, total, onPages }) {
  const root = useRef(null);
  const [layout, setLayout] = useState(ONE_PAGE);

  const measure = useCallback(() => {
    const next = layoutPages([...root.current.querySelectorAll("[data-flow]")].map(measureItem), PAGE_TEXT_HEIGHT);
    setLayout(previous => JSON.stringify(previous) === JSON.stringify(next) ? previous : next);
    onPages(sheetKey, next.pages);
  }, [sheetKey, onPages]);

  useEffect(measure);
  useEffect(() => {
    // Fonts can arrive after the page is first drawn.
    let left = false;
    document.fonts.ready.then(() => { if (!left) measure(); });
    return () => { left = true; };
  }, [measure]);

  return <section ref={root} className="pv-sheet" aria-label={`From page ${firstPage}`}>
    {items.map((item, index) => {
      const end = layout.breaks.find(entry => entry.index === index);
      return <Fragment key={item.key}>
        {end && <div className="pv-page-gap" aria-hidden="true">
          <PageFoot footer={footer} number={firstPage + end.page - 1} total={total} space={end.space} />
          <div className="pv-page-end">Page ends about here. Word decides the exact place.</div>
        </div>}
        <div
          className={`pv-flow pv-flow-${item.type}${selection?.id === item.id && item.type !== "add" ? " is-selected" : ""}`}
          data-flow={item.screenOnly ? "screen" : item.keepNext ? "keep" : ""}
          data-section={item.sectionId ?? undefined}
          data-item={item.type === "add" || item.type === "end" || item.static ? undefined : item.id}
        >
          {renderItem(item)}
        </div>
      </Fragment>;
    })}
    <div className="pv-last-foot" aria-hidden="true">
      <PageFoot footer={footer} number={firstPage + layout.pages - 1} total={total} space={layout.space} />
    </div>
  </section>;
}

const SHEET_WIDTH = 794;

/** Scrolls an item into sight. Inside a pane of the split view, only that pane scrolls. */
function reveal(element, block = "nearest") {
  const pane = element.closest(".pv-body.is-split > .pv-sheets");
  if (!pane) {
    element.scrollIntoView({ block });
    return;
  }
  const box = element.getBoundingClientRect();
  const view = pane.getBoundingClientRect();
  const label = pane.querySelector(".pv-pane-label")?.offsetHeight ?? 0;
  const top = view.top + label + 16;
  if (block === "nearest" && box.top >= top && box.bottom <= view.bottom - 16) return;
  // Show the whole question or source the place belongs to, when it fits.
  const item = element.closest("[data-flow]")?.getBoundingClientRect();
  const start = item && item.height < view.bottom - top - 40 && box.bottom - item.top < view.bottom - top ? item.top : box.top;
  pane.scrollBy({ top: start - top, behavior: block === "nearest" ? "auto" : "smooth" });
}

/** One column of A4 sheets with its own page numbers. When two are shown, sheets shrink to fit. */
function Pane({ pane, label, sheets, footer, fit, selection, renderItem, language, onFocus, onClick }) {
  const root = useRef(null);
  const [pageCounts, setPageCounts] = useState({});
  const counts = sheets.map(items => pageCounts[items[0].key] ?? 1);
  const total = counts.reduce((sum, count) => sum + count, 0);
  const countPages = useCallback((key, pages) =>
    setPageCounts(previous => previous[key] === pages ? previous : { ...previous, [key]: pages }), []);

  // Before the browser paints, so nothing is measured at the wrong size.
  useLayoutEffect(() => {
    const element = root.current;
    if (!fit) {
      element.style.removeProperty("--pv-zoom");
      return;
    }
    const resize = () => {
      const zoom = Math.min(1, Math.floor((element.clientWidth - 24) / SHEET_WIDTH * 200) / 200);
      if (element.style.getPropertyValue("--pv-zoom") !== String(zoom)) element.style.setProperty("--pv-zoom", String(zoom));
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    return () => observer.disconnect();
  }, [fit]);

  return <div ref={root} className="pv-sheets" data-paper data-pane={pane} aria-label={label}
    lang={language === "zh" ? "zh-TW" : "en"} onFocus={onFocus} onClick={onClick}>
    {label && fit && <div className="pv-pane-label" aria-hidden="true">{label}</div>}
    <div className="pv-pages">
      {sheets.map((items, index) => <Sheet key={items[0].key} sheetKey={items[0].key} items={items} selection={selection}
        renderItem={renderItem} footer={footer} onPages={countPages} total={total}
        firstPage={1 + counts.slice(0, index).reduce((sum, count) => sum + count, 0)} />)}
    </div>
  </div>;
}

function CheckList({ issues, onOpen }) {
  const errors = issues.filter(issue => issue.level === "error");
  const notes = issues.filter(issue => issue.level === "note");
  return <section className="pv-checks" aria-label="Check paper">
    <h3>Check paper</h3>
    {!issues.length && <p>Everything needed for the Word file is filled in.</p>}
    {[[errors, "Fix before downloading"], [notes, "Worth a look"]].map(([list, title]) => list.length > 0 && <div key={title}>
      <strong>{title} ({list.length})</strong>
      <ul>{list.map((issue, i) => <li key={i}>
        <button type="button" onClick={() => onOpen(issue)}>{issue.message}</button>
      </li>)}</ul>
    </div>)}
  </section>;
}

/** What fits the selected part, beside its settings, so it can be found without opening Insert. */
function AddHere({ groups, onAdd }) {
  const options = groups.find(group => group.here)?.options.filter(option => !option.disabled) ?? [];
  if (!options.length) return null;
  return <fieldset className="pv-add-here">
    <legend>Add</legend>
    {options.map(({ kind, label }) => <button type="button" key={kind} onMouseDown={event => event.preventDefault()}
      onClick={() => onAdd(kind)}>+ {label}</button>)}
  </fieldset>;
}

/**
 * The A4 page editor shared by every kind of paper. The paper supplies:
 * sheets: lists of { key, type, sectionId, id, keepNext, screenOnly } from pageLayout.splitSheets
 * renderItem(item), settings: drawn inside PaperContext
 * resolve(draft, selection): the selection, or what to select if that item has gone
 * insertGroups(selection): [{ title, here, options: [{ kind, label, disabled, hint }] }], where here
 *   marks the group to repeat beside the settings
 * onInsert(draft, selection, kind, caretAt): { draft, sectionId, id, field, caret, message } or null
 * check(draft): [{ message, level: "error" | "note", sectionId, id, field }]
 * jumps: [{ value, label }], jumpTo(value) and jumpValue(selection)
 * second: { pane, label, sheets, footer } shows a second document beside the first, such as the
 *   marking scheme. Its items set pane, which selections inside it carry too.
 * syncTarget(selection, pane): the item to show in the other pane when the selection changes
 */
export default function PageEditor({
  draft, history, sheets, renderItem, settings, resolve, patch, insertGroups, onInsert, check, onOpenIssue,
  jumps, jumpTo, jumpValue, footer, tools, banner, viewSwitch, startAt, onSectionChange, language = "en", extra,
  second, syncTarget, paperLabel = "Question paper"
}) {
  const root = useRef(null);
  const [chosen, setChosen] = useState(null);
  const [notice, setNotice] = useState(null);
  const [checksOpen, setChecksOpen] = useState(false);
  const pending = useRef(startAt ? { place: startAt, scrollOnly: true } : null);
  const lastCaret = useRef(null);
  const selection = chosen && resolve(draft, chosen);
  const issues = useMemo(() => checksOpen ? check(draft) : [], [checksOpen, check, draft]);
  const groups = insertGroups(selection);
  const { edit, undo, redo } = history;

  const split = Boolean(second);
  const syncRef = useRef(syncTarget);
  useLayoutEffect(() => { syncRef.current = syncTarget; });

  const select = useCallback(place => {
    setChosen(place);
    onSectionChange?.(place?.sectionId ?? null);
  }, [onSectionChange]);

  const focusPlace = useCallback((place, caret) => {
    pending.current = { place, caret };
    select({ ...place });
  }, [select]);

  // Runs after the page is drawn, so a new item can be opened straight away.
  useLayoutEffect(() => {
    const target = pending.current;
    if (!target) return;
    pending.current = null;
    const { place, caret, scrollOnly } = target;
    const scope = place.pane && root.current.querySelector(`[data-pane="${place.pane}"]`) || root.current;
    const find = (name, value) => scope.querySelector(`[${name}="${CSS.escape(value)}"]`);
    const field = !scrollOnly && find("data-field", placeKey(place));
    const opener = !scrollOnly && !field && (find("data-opens", placeKey(place)) ?? find("data-opens-input", placeKey(place)));
    const element = field || opener || find("data-item", place.id);
    if (!element) return;
    reveal(element, scrollOnly ? "start" : "nearest");
    if (field) {
      field.focus({ preventScroll: true });
      placeCaret(field, caret ?? readText(field, field.dataset.tokenText).length, field.dataset.tokenText);
    } else if (opener) {
      if (opener.dataset.opens && opener.getAttribute("aria-expanded") === "false") opener.click();
      else opener.focus();
    }
  });

  // Keeps the same question in sight on both sides.
  const selectedId = selection?.id;
  const selectedPane = selection?.pane;
  useEffect(() => {
    if (!split || !selectedId || !syncRef.current) return;
    const toPane = selectedPane === second.pane ? null : second.pane;
    const target = syncRef.current({ id: selectedId, pane: selectedPane }, toPane);
    const pane = root.current.querySelector(toPane ? `[data-pane="${toPane}"]` : ".pv-sheets:not([data-pane])");
    const element = target && pane?.querySelector(`[data-item="${CSS.escape(target)}"]`);
    if (!element) return;
    // After the other pane has finished drawing.
    const frame = requestAnimationFrame(() => {
      const box = element.getBoundingClientRect();
      const view = pane.getBoundingClientRect();
      if (box.top < view.top + 30 || box.top > view.bottom - 80) reveal(element, "start");
    });
    return () => cancelAnimationFrame(frame);
  }, [split, selectedId, selectedPane, second?.pane]);

  // The two panes fill the window below the toolbar.
  useLayoutEffect(() => {
    if (!split) return;
    const bar = root.current.querySelector(".pv-toolbar");
    const body = root.current.querySelector(".pv-body");
    const wanted = parseFloat(getComputedStyle(bar).top) + bar.offsetHeight + 10;
    window.scrollBy(0, body.getBoundingClientRect().top - wanted);
  }, [split]);

  useEffect(() => {
    function remember() {
      const field = document.activeElement?.closest?.("[data-field]");
      if (!field || !root.current?.contains(field)) return;
      const range = readSelection(field, field.dataset.tokenText);
      if (range) lastCaret.current = { key: field.dataset.field, range };
    }
    document.addEventListener("selectionchange", remember);
    return () => document.removeEventListener("selectionchange", remember);
  }, []);

  const notify = useCallback((message, canUndo = false) => setNotice({ message, canUndo }), []);

  function insert(kind, at = selection) {
    const caretAt = place => lastCaret.current?.key === placeKey(place) ? lastCaret.current.range : null;
    const result = onInsert(draft, at, kind, caretAt);
    if (!result) return;
    const { draft: next, caret, message, ...place } = result;
    edit(() => next);
    focusPlace(place, caret);
    if (message) notify(message);
  }

  function selectFromPage(event) {
    const item = event.target.closest("[data-item]");
    const sectionId = event.target.closest("[data-section]")?.dataset.section;
    if (!item || !sectionId) return;
    const key = event.target.closest("[data-field]")?.dataset.field;
    const field = key?.slice(key.lastIndexOf(":") + 1);
    const id = item.dataset.item;
    const pane = event.target.closest("[data-pane]")?.dataset.pane;
    if (selection?.id !== id || selection.field !== field || selection.pane !== pane) select({ sectionId, id, field, pane });
  }

  function clickPage(event) {
    selectFromPage(event);
    const locked = event.target.closest("[data-locked]");
    if (locked) {
      notify(locked.dataset.locked);
      return;
    }
    if (notice && !notice.canUndo) setNotice(null);
    // Clicking the white space beside short wording puts the caret in it, as in Word.
    const field = event.target.querySelector?.(":scope > [data-field]");
    if (field && document.activeElement !== field) {
      field.focus();
      placeCaret(field, readText(field, field.dataset.tokenText).length, field.dataset.tokenText);
    }
  }

  function shortcuts(event) {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.nativeEvent.isComposing) return;
    const key = event.key.toLowerCase();
    if (key !== "z" && key !== "y") return;
    event.preventDefault();
    if (key === "y" || event.shiftKey) redo();
    else undo();
  }

  const context = { ...extra, draft, language, edit, patch, undo, redo, selection, select, focusPlace, insert, notify };

  return <PaperContext.Provider value={context}>
    <div ref={root} className="pv-root" onKeyDown={shortcuts}>
      <PageToolbar history={history} groups={groups} onInsert={kind => insert(kind)} checksOpen={checksOpen}
        onToggleChecks={() => setChecksOpen(!checksOpen)} tools={tools} viewSwitch={viewSwitch}
        jumps={jumps} jump={jumpValue(selection)}
        onJump={value => {
          const place = jumpTo(value);
          pending.current = { place, scrollOnly: true };
          select(place);
        }} />
      {banner}

      <div className={`pv-body${split ? " is-split" : ""}`}>
        <Pane label={paperLabel} sheets={sheets} footer={footer} fit={split} selection={selection} renderItem={renderItem}
          language={language} onFocus={selectFromPage} onClick={clickPage} />
        {second && <Pane pane={second.pane} label={second.label} sheets={second.sheets} footer={second.footer} fit
          selection={selection} renderItem={renderItem} language={language} onFocus={selectFromPage} onClick={clickPage} />}
        <aside className="pv-side" aria-label="Settings">
          <div role="status" className="pv-notice">
            {notice && <>
              <span>{notice.message}</span>
              {notice.canUndo && <button type="button" onClick={() => { undo(); setNotice(null); }}>Undo</button>}
              <button type="button" aria-label="Close message" onClick={() => setNotice(null)}>×</button>
            </>}
          </div>
          {checksOpen && <CheckList issues={issues} onOpen={issue => {
            onOpenIssue?.(issue);
            focusPlace({ sectionId: issue.sectionId, id: issue.id, field: issue.field, pane: issue.pane });
          }} />}
          <div className="pv-settings">
            {settings}
            <AddHere groups={groups} onAdd={kind => insert(kind)} />
          </div>
        </aside>
      </div>
    </div>
  </PaperContext.Provider>;
}
