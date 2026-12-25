import { useCallback, useEffect, useRef, useState } from "react";
import { fingerprint, isUntouched, putCopy, readCopies, removeCopy } from "./draftRecovery.js";
import { makeId } from "./markingSchemeModel.js";

const PAUSE = 800;

/** Unchanged parts of a draft keep their identity, so this rarely looks at more than the part that changed. */
function sameContent(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(key => sameContent(a[key], b[key]));
}

/** The same object for as long as the content stays the same. */
export function useSteady(value) {
  const [steady, setSteady] = useState(value);
  if (steady === value || sameContent(steady, value)) return steady;
  setSteady(value);
  return value;
}

/**
 * Keeps a recovery copy of the open document while uid is set.
 * markSaved(document) removes the copy once the work is safe in a save slot.
 * Call markLoaded with the updates that open a saved document, which is safe already.
 */
export function useDraftRecovery({ uid, document }) {
  const [session] = useState(() => `document-generator:${makeId()}`);
  const [offers, setOffers] = useState([]);
  const [keptAt, setKeptAt] = useState(null);
  const [failed, setFailed] = useState(false);
  const [loads, setLoads] = useState(0);
  const latest = useRef(document);
  const pending = useRef(null);
  const saved = useRef({});

  const write = useCallback(async () => {
    const next = pending.current;
    pending.current = null;
    if (!next) return;
    const { kind } = next.document;
    const key = `${next.uid}:${kind}:${session}`;
    try {
      if (isUntouched(next.document) || saved.current[kind] === fingerprint(next.document)) {
        await removeCopy(key);
        setKeptAt(null);
      } else {
        const savedAt = Date.now();
        await putCopy({ key, session, uid: next.uid, kind, savedAt, document: next.document });
        setKeptAt(savedAt);
      }
      setFailed(false);
    } catch (error) {
      console.error("Recovery copy failed:", error);
      setFailed(true);
    }
  }, [session]);

  // Other tabs do not offer a copy whose editor is still open.
  useEffect(() => {
    if (!navigator.locks) return;
    let release;
    const closed = new Promise(resolve => { release = resolve; });
    navigator.locks.request(session, () => closed);
    return release;
  }, [session]);

  useEffect(() => {
    if (!uid) return;
    let left = false;
    readCopies(uid).then(copies => { if (!left) setOffers(copies.filter(copy => copy.session !== session)); })
      .catch(error => {
        console.error("Recovery copies could not be read:", error);
        if (!left) setFailed(true);
      });
    return () => { left = true; };
  }, [uid, session]);

  useEffect(() => { latest.current = document; }, [document]);

  useEffect(() => {
    if (loads) saved.current[latest.current.kind] = fingerprint(latest.current);
  }, [loads]);

  useEffect(() => {
    if (!uid) return;
    // Changing document type must not drop the last edits to the previous one.
    if (pending.current && pending.current.document.kind !== document.kind) write();
    pending.current = { uid, document };
    const timer = setTimeout(write, PAUSE);
    return () => clearTimeout(timer);
  }, [uid, document, write]);

  useEffect(() => {
    const leaving = () => { if (window.document.visibilityState === "hidden") write(); };
    window.document.addEventListener("visibilitychange", leaving);
    window.addEventListener("pagehide", write);
    return () => {
      window.document.removeEventListener("visibilitychange", leaving);
      window.removeEventListener("pagehide", write);
      write();
    };
  }, [write]);

  // Without a recovery copy, closing the page would lose unsaved work.
  useEffect(() => {
    if (!failed || isUntouched(document)) return;
    const warn = event => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [failed, document]);

  const markSaved = useCallback(next => {
    saved.current[next.kind] = fingerprint(next);
    pending.current ??= { uid, document };
    write();
  }, [uid, document, write]);

  /** Removes an offer. A restored copy first becomes this editor's own, so it is never without one. */
  const settle = useCallback(async (copy, restored) => {
    setOffers(previous => previous.filter(item => item.key !== copy.key));
    try {
      if (restored) await putCopy({ ...copy, key: `${copy.uid}:${copy.kind}:${session}`, session });
      await removeCopy(copy.key);
    } catch (error) {
      console.error("Recovery copy could not be updated:", error);
    }
  }, [session]);

  const markLoaded = useCallback(() => setLoads(count => count + 1), []);

  return { offers, settle, markSaved, markLoaded, keptAt, failed };
}
