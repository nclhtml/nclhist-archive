import { useCallback, useEffect, useRef, useState } from "react";
import { auth } from "../../firebase.js";

const KIND_LABELS = {
  practiceDbq: "DBQ practice / quiz",
  practiceEssay: "Essay practice / quiz",
  seniorExam: "S4–S6 exam",
  juniorExam: "S1–S3 exam",
  legacyDbq: "Older DBQ save"
};

export default function DocumentSaveSlots({ callApi, getDocument, onLoad, onSaved, showLoad, disabled }) {
  const [slots, setSlots] = useState([]);
  const [slot, setSlot] = useState(1);
  const [title, setTitle] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const mounted = useRef(false);
  const running = useRef(false);

  const selected = slots.find(item => item.slot === slot);
  const name = title ?? selected?.title ?? "";
  const blocked = disabled || busy;

  const request = useCallback(async payload => {
    const uid = auth.currentUser?.uid;
    if (!uid) throw new Error("Sign in again before continuing.");
    const { data } = await callApi(payload);
    if (auth.currentUser?.uid !== uid) throw new Error("The signed-in account changed. Refresh this page.");
    return data;
  }, [callApi]);

  const refresh = useCallback(async () => {
    const result = await request({ action: "listDocuments" });
    if (!Array.isArray(result?.slots) || result.slots.length !== 10) {
      throw new Error("The server did not return the ten save slots.");
    }
    if (mounted.current) setSlots(result.slots);
  }, [request]);

  useEffect(() => {
    mounted.current = true;
    refresh().catch(error => {
      if (mounted.current) setMessage(error.message || "Could not load save slots.");
    });
    return () => { mounted.current = false; };
  }, [refresh]);

  async function run(task) {
    if (running.current || blocked) return;
    running.current = true;
    setBusy(true);
    setMessage("");
    try {
      await task();
    } catch (error) {
      if (mounted.current) setMessage(error.message || "The save-slot operation failed.");
    } finally {
      running.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  function save() {
    return run(async () => {
      if (!name.trim()) throw new Error("Enter a document name.");
      if (selected.occupied && !window.confirm(`Overwrite slot ${slot}: "${selected.title}"?`)) return;
      const document = getDocument();
      const result = await request({
        action: "saveDocument", slot, title: name.trim(), expectedVersion: selected.version, document
      });
      if (result?.success !== true) throw new Error("The server did not confirm the save.");
      onSaved(document);
      if (!mounted.current) return;
      setTitle(null);
      setMessage(`Document saved in slot ${slot}. Later edits are not saved automatically.`);
      await refresh();
    });
  }

  function load() {
    return run(async () => {
      const result = await request({ action: "loadDocument", slot });
      if (!mounted.current) return;
      if (!result?.document || typeof result.title !== "string") {
        throw new Error("The server did not return a saved document.");
      }
      if (!window.confirm(`Load "${result.title}" from slot ${slot}?\n\nUnsaved edits to the corresponding draft will be replaced.`)) return;
      onLoad(result.document);
      setTitle(null);
      setMessage(`Loaded "${result.title}".`);
    });
  }

  function remove() {
    return run(async () => {
      if (!window.confirm(`Delete "${selected.title}" from slot ${slot}? This does not change the editor.`)) return;
      const result = await request({ action: "deleteDocument", slot, expectedVersion: selected.version });
      if (result?.success !== true) throw new Error("The server did not confirm the deletion.");
      if (!mounted.current) return;
      setTitle(null);
      setMessage(`Slot ${slot} deleted.`);
      await refresh();
    });
  }

  return (
    <details className="msg-descriptor-details msg-save-tools">
      <summary>{showLoad ? "Save or load a document" : "Save document"}</summary>
      <section className="msg-panel msg-document-tools" aria-label="Document save slots">
        <p className="msg-note">
          Your ten slots are shared across exams, practices and quizzes. Each save includes the current
          paper, marking scheme and settings. Saving is manual.
          {!showLoad && " To load a saved draft, return to the first step."}
        </p>
        <div className="msg-document-controls">
          <label className="msg-field">
            <span>Save slot</span>
            <select value={slot} disabled={blocked || !slots.length} onChange={event => {
              setSlot(Number(event.target.value));
              setTitle(null);
              setMessage("");
            }}>
              {slots.length ? slots.map(item => (
                <option key={item.slot} value={item.slot}>
                  {item.slot}. {item.occupied
                    ? `${item.title} (${KIND_LABELS[item.kind] ?? "Older DBQ save"})`
                    : "Empty"}
                </option>
              )) : <option value={1}>Slots unavailable until loaded</option>}
            </select>
          </label>
          <label className="msg-field">
            <span>Document name</span>
            <input maxLength={120} value={name} disabled={blocked} placeholder="For example: S4 Quiz 4"
              onChange={event => setTitle(event.target.value)} />
          </label>
          <button type="button" className="msg-primary" disabled={blocked || !selected} onClick={save}>
            {selected?.occupied ? "Overwrite slot" : "Save to slot"}
          </button>
          {showLoad && <>
            <button type="button" disabled={blocked || !selected?.occupied} onClick={load}>Load document</button>
            <button type="button" className="msg-danger" disabled={blocked || !selected?.occupied} onClick={remove}>
              Delete save
            </button>
          </>}
          <button type="button" disabled={blocked} onClick={() => run(refresh)}>Refresh slots</button>
        </div>
        {selected?.updatedAt && <p className="msg-note">Last saved: {new Date(selected.updatedAt).toLocaleString()}</p>}
        <p role="status" className="msg-document-message">{busy ? "Working…" : message}</p>
      </section>
    </details>
  );
}
