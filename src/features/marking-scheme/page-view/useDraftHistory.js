import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";

const LIMIT = 200;
const TYPING_PAUSE = 1500;

export const startHistory = present => ({ present, past: [], future: [], group: null, time: 0 });

/** Quick typing in one place (same group) becomes a single undo step. */
export function recordEdit(history, present, { group = null, time = 0 } = {}) {
  if (present === history.present) return history;
  const continues = group !== null && group === history.group && time - history.time < TYPING_PAUSE;
  return {
    present,
    past: continues ? history.past : [...history.past, history.present].slice(-LIMIT),
    future: [],
    group,
    time
  };
}

export function undoEdit(history) {
  if (!history.past.length) return history;
  return {
    ...startHistory(history.past.at(-1)),
    past: history.past.slice(0, -1),
    future: [history.present, ...history.future]
  };
}

export function redoEdit(history) {
  if (!history.future.length) return history;
  return {
    ...startHistory(history.future[0]),
    past: [...history.past, history.present],
    future: history.future.slice(1)
  };
}

const sameDraft = (a, b) => a === b || Object.keys({ ...a, ...b }).every(key => a[key] === b[key]);

/**
 * Undo and redo for a draft owned by the parent. A draft made of several saved
 * parts counts as unchanged while each part is the same object.
 * A change made elsewhere, such as loading a document, starts a new history.
 */
export function useDraftHistory(draft, setDraft) {
  const [stored, setStored] = useState(() => startHistory(draft));
  const history = useMemo(
    () => sameDraft(stored.present, draft) ? stored : startHistory(draft),
    [stored, draft]
  );
  const latest = useRef(history);
  useLayoutEffect(() => { latest.current = history; }, [history]);

  const apply = useCallback(next => {
    if (next === latest.current) return;
    latest.current = next;
    setStored(next);
    setDraft(next.present);
  }, [setDraft]);

  const edit = useCallback((update, group) => {
    apply(recordEdit(latest.current, update(latest.current.present), { group, time: Date.now() }));
  }, [apply]);
  const undo = useCallback(() => apply(undoEdit(latest.current)), [apply]);
  const redo = useCallback(() => apply(redoEdit(latest.current)), [apply]);

  return { edit, undo, redo, canUndo: history.past.length > 0, canRedo: history.future.length > 0 };
}
