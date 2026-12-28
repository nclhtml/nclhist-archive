import React, {
  useEffect,
  useRef,
  useState
} from "react";

import PoeImportPanel from "../../PoeImportPanel.jsx";
import { defaultPlaces, importSummary, placesProblem } from "./dbqImport.js";
import { paperGroups } from "./page-view/seniorEdits.js";

import {
  GENERATOR_MANUAL_PROMPT,
  downloadPreparedFile,
  parseGeneratorDraft,
  prepareGeneratorFile
} from "./generatorImportHelpers.js";

function sizeLabel(bytes) {
  return `${(bytes / 1024 / 1024).toFixed(2)} MiB`;
}

export default function GeneratorDocumentTools({
  onImportDbqs,
  essayLanguage,
  checkEssayImport,
  onImportEssays,
  examDbqCount,
  placement,
  essayTargets,
  disabled = false
}) {
  const [busy, setBusy] = useState(false);
  const [importing, setImporting] = useState(false);
  const [message, setMessage] = useState("");

  const [pdfFile, setPdfFile] = useState(null);
  const [photos, setPhotos] = useState([]);
  const [prepared, setPrepared] = useState(null);

  const [draft, setDraft] = useState(null);
  const [places, setPlaces] = useState([]);
  // For each imported essay: the index of the essay it fills, "new" or "skip".
  const [essayPlaces, setEssayPlaces] = useState([]);
  const [keepQuestions, setKeepQuestions] = useState(true);
  const [pastedResult, setPastedResult] = useState("");

  /*
   * Keep the last response even when parsing fails.
   * This is separate from the editable paste box and draft.
   */
  const [rawAiResult, setRawAiResult] = useState("");
  const [rawAiError, setRawAiError] = useState("");

  const running = useRef(false);
  const mounted = useRef(false);
  const promptRef = useRef(null);
  const pdfInputRef = useRef(null);
  const prepareTicket = useRef(0);
  const diagnosticRef = useRef(null);

  const blocked = disabled || busy || importing;
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  async function run(task) {
    if (running.current || blocked) return;

    running.current = true;
    setBusy(true);
    setMessage("");

    try {
      await task();
    } catch (error) {
      if (mounted.current) {
        setMessage(error.message || "The operation failed.");
      }
    } finally {
      running.current = false;

      if (mounted.current) {
        setBusy(false);
      }
    }
  }

  /*
   * A changed source selection invalidates the prepared file
   * and any draft made from the previous selection.
   */
  function invalidateSources() {
    setPrepared(null);
    setDraft(null);
    setMessage("");
  }

  function changePdf(event) {
    const nextFile = event.target.files?.[0] || null;

    setPdfFile(nextFile);
    prepareFiles(nextFile, photos);
  }

  function removePdf() {
    setPdfFile(null);

    if (pdfInputRef.current) {
      pdfInputRef.current.value = "";
    }

    prepareFiles(null, photos);
  }

  function addPhotos(event) {
    const incoming = Array.from(event.target.files || []);

    /*
     * Reset the picker so the same file can be selected again
     * after it has been removed.
     */
    event.target.value = "";

    if (!incoming.length) return;

    const supported = incoming.every(file =>
      /\.(jpe?g|png|webp)$/i.test(file.name)
    );

    if (!supported) {
      setMessage(
        "Use JPG, JPEG, PNG or WebP photos. " +
        "Convert HEIC/HEIF files to JPG or PNG first."
      );
      return;
    }

    const next = [...photos, ...incoming];

    if (next.length > 40) {
      setMessage(
        "Select at most 40 photos. " +
        "The PDF pages plus photos must also total at most 40."
      );
      return;
    }

    setPhotos(next);
    prepareFiles(pdfFile, next);
  }

  function removePhoto(index) {
    const next = photos.filter((_, photoIndex) => photoIndex !== index);
    setPhotos(next);
    prepareFiles(pdfFile, next);
  }

  function movePhoto(index, direction) {
    const target = index + direction;

    if (
      target < 0 ||
      target >= photos.length ||
      blocked
    ) {
      return;
    }

    const next = [...photos];
    [next[index], next[target]] = [next[target], next[index]];
    setPhotos(next);
    prepareFiles(pdfFile, next);
  }

  /** Joins the PDF and photos into one PDF in the browser. The latest choice of files wins. */
  async function prepareFiles(pdf, list) {
    const ticket = ++prepareTicket.current;
    const current = () => mounted.current && ticket === prepareTicket.current;
    invalidateSources();
    if (!pdf && !list.length) return;
    try {
      const result = await prepareGeneratorFile(pdf, list, progress => { if (current()) setMessage(progress); });
      if (!current()) return;
      setPrepared(result);
      setMessage("");
    } catch (error) {
      if (current()) setMessage(error.message || "These files could not be prepared.");
    }
  }

  function receiveDraft(result) {
    let rawText;

    try {
      rawText = typeof result === "string"
        ? result
        : typeof result?.text === "string"
          ? result.text
          : JSON.stringify(result ?? null, null, 2);
    } catch {
      setDraft(null);
      setRawAiError(
        "The AI response could not be converted into readable text."
      );
      setMessage(
        "The AI response could not be read. " +
        "Any previously captured response remains available below."
      );
      return;
    }

    /*
     * Capture BEFORE validation.
     * A parsing error must not destroy the response.
     */
    setRawAiResult(rawText);
    setRawAiError("");
    setDraft(null);

    try {
      const parsed = essayLanguage ? JSON.parse(rawText) : parseGeneratorDraft(rawText);
      if (essayLanguage &&
          (parsed?.language !== essayLanguage || !Array.isArray(parsed.essays) ||
            !Array.isArray(parsed.warnings) || !Array.isArray(parsed.inspectedFiles))) {
        throw new Error("The server did not return an essay draft in the selected language. Check that the Grok import function is updated.");
      }

      if (examDbqCount) {
        const { paper, blocks } = parsed.document;
        if (paper.sections.length > examDbqCount) {
          throw new Error(`This exam setup has ${examDbqCount} DBQs, but the draft has ${paper.sections.length}. Select the matching setup or remove the extra DBQs from the draft JSON.`);
        }
        if (!paper.sections.every(section => blocks.some(block => block.paperSectionId === section.id))) {
          throw new Error("Each DBQ in the draft needs at least one question. Check and correct the draft JSON.");
        }
      }

      setDraft(parsed);
      if (placement && !essayLanguage) setPlaces(defaultPlaces(placement.draft, parsed.document));
      if (essayLanguage) setEssayPlaces(defaultEssayPlaces(parsed.essays));

      setMessage(
        "AI draft received and checked. " +
        "Review all warnings, including any automatic table repairs, " +
        "and compare the draft with the originals before applying it. " +
        "The original AI response is available below."
      );
    } catch (error) {
      const explanation =
        error.message || "Could not read the AI draft.";

      setRawAiError(explanation);

      setMessage(
        explanation + "\n\n" +
        "The response has been preserved under " +
        "“Last AI response and troubleshooting”. " +
        "Copy or download its diagnostic report for help."
      );
    }
  }

  function diagnosticReport() {
    return [
      "DOCUMENT GENERATOR IMPORT DIAGNOSTIC",
      "",
      "Validation result:",
      rawAiError ||
        "Parsing and document normalization completed. " +
        "This does not verify transcription accuracy.",
      "",
      "The response below is the captured response before normalization.",
      "Inspection claims inside it are AI-reported, not independently verified.",
      "",
      "----- BEGIN CAPTURED RESPONSE -----",
      rawAiResult,
      "----- END CAPTURED RESPONSE -----"
    ].join("\n");
  }

  async function copyDiagnosticReport() {
    if (blocked || !rawAiResult) return;

    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard access is unavailable.");
      }

      await navigator.clipboard.writeText(diagnosticReport());

      if (mounted.current) {
        setMessage(
          "Diagnostic report copied. It includes the validation result " +
          "and the captured AI response. Review it for private information " +
          "before sharing it."
        );
      }
    } catch {
      diagnosticRef.current?.focus();
      diagnosticRef.current?.select();

      if (mounted.current) {
        setMessage(
          "Automatic copying was blocked. The diagnostic report is " +
          "selected below. Press Ctrl+C, or Command+C on a Mac."
        );
      }
    }
  }

  function downloadDiagnosticReport() {
    if (blocked || !rawAiResult) return;

    const blob = new Blob(
      [diagnosticReport()],
      { type: "text/plain;charset=utf-8" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "generator-import-diagnostic.txt";

    document.body.appendChild(link);
    link.click();
    link.remove();

    window.setTimeout(
      () => URL.revokeObjectURL(url),
      30000
    );

    setMessage(
      "Diagnostic report downloaded. It includes document contents, " +
      "so review it for private information before sharing it."
    );
  }

  function checkPastedResult() {
    if (blocked) return;

    if (essayLanguage) {
      run(async () => {
        setRawAiResult(pastedResult);
        setRawAiError("");
        setDraft(null);
        try {
          const parsed = await checkEssayImport(pastedResult);
          if (!Array.isArray(parsed?.essays) || !Array.isArray(parsed?.warnings)) {
            throw new Error("The server did not return a checked essay draft.");
          }
          if (mounted.current) {
            setDraft({ ...parsed, inspectedFiles: [] });
            setEssayPlaces(defaultEssayPlaces(parsed.essays));
            setMessage("Essay draft checked. Compare it with the original before applying.");
          }
        } catch (error) {
          if (mounted.current) setRawAiError(error.message);
          throw error;
        }
      });
      return;
    }

    receiveDraft({
      text: pastedResult
    });
  }

  async function copyPrompt() {
    if (blocked) return;

    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard access is unavailable.");
      }

      await navigator.clipboard.writeText(
        GENERATOR_MANUAL_PROMPT
      );

      if (mounted.current) {
        setMessage(
          "Prompt copied. Paste it into your chosen AI chat, " +
          "attach the original PDF/photos there, and request " +
          "the complete JSON result."
        );
      }
    } catch {
      /*
       * The prompt remains visible and selectable even if
       * clipboard access is blocked by the browser.
       */
      promptRef.current?.focus();
      promptRef.current?.select();

      if (mounted.current) {
        setMessage(
          "Automatic copying was blocked. The prompt is selected " +
          "below. Press Ctrl+C, or Command+C on a Mac."
        );
      }
    }
  }

  /** Each imported essay goes to the essay with its printed number, or is added after the others. */
  function defaultEssayPlaces(imported) {
    const count = essayTargets?.length ?? 0;
    const used = new Set();
    return imported.map(({ number }) => {
      if (number <= count && !used.has(number - 1)) {
        used.add(number - 1);
        return number - 1;
      }
      return "new";
    });
  }

  /** The imported essays renumbered to the essays chosen for them, or a sentence saying what is wrong. */
  function placedEssays() {
    const chosen = essayPlaces.filter(place => typeof place === "number");
    if (new Set(chosen).size !== chosen.length) return "Two imported essays are going to the same essay.";
    if (essayPlaces.every(place => place === "skip")) return "Choose an essay for at least one imported essay.";
    let next = essayTargets.length;
    const placed = draft.essays.flatMap((essay, i) => {
      const place = essayPlaces[i];
      if (place === "skip") return [];
      return [{ ...essay, number: place === "new" ? ++next : place + 1 }];
    });
    return next > 10 ? "A paper can hold 10 essays." : placed;
  }

  function placeDraft() {
    if (!draft || blocked) return;
    const problem = placesProblem(placement.draft, draft.document, places);
    if (problem) {
      setMessage(problem);
      return;
    }
    const replaced = places.filter(place => place.type === "replace").map(place =>
      targets.find(target => target.id === place.sectionId).label);
    if (!window.confirm(
      (replaced.length
        ? `Replace ${replaced.join(" and ")}?\n\nTheir sources, questions and marking scheme will be replaced in both languages.`
        : "Add the imported DBQs to the paper?") +
      "\n\nAI extraction can contain mistakes. Review the result afterwards."
    )) return;
    placement.onPlace(draft.document, places);
    setDraft(null);
    setMessage("Imported DBQs placed. Check their sources, questions, marks and answers. They have not been saved to a slot.");
  }

  const targets = placement ? paperGroups(placement.draft).map(({ section }, index) => {
    const topic = (section.topic || section.topicZh || "").replace(/\*{2,3}/g, "").trim();
    return { id: section.id, label: `DBQ ${index + 1}${topic ? ` (${topic.length > 40 ? `${topic.slice(0, 40)}…` : topic})` : ""}` };
  }) : [];

  function applyDraft() {
    if (!draft || blocked) return;

    if (
      !window.confirm(
        (essayLanguage
          ? "Put the imported essays into the chosen essays?\n\n" +
            "Imported rubric bands and points replace those of the chosen essays, in this language only.\n\n"
          : "Replace every DBQ in the editor with this AI draft?\n\n" +
            "Both languages, sources, questions and answers will be replaced. " +
            "Unsaved DBQ changes will be lost.\n\n") +
        "AI extraction can contain mistakes. Review the result afterwards."
      )
    ) {
      return;
    }

    try {
      if (essayLanguage) {
        const placed = essayTargets ? placedEssays() : draft.essays;
        if (typeof placed === "string") throw new Error(placed);
        onImportEssays(placed, { keepQuestions: Boolean(essayTargets) && keepQuestions });
      } else onImportDbqs(draft.document);

      setDraft(null);

      setMessage(
        essayLanguage
          ? "Essay draft applied. Check the questions, criteria and suggested points before exporting."
          : "AI draft applied. Check all sources, questions, marks " +
            "and answers. It has not been saved to a slot."
      );
    } catch (error) {
      setMessage(
        error.message || "Could not apply the AI draft."
      );
    }
  }

  return (
    <section className="msg-document-tools msg-poe-import">
      {message && <p role="status" aria-live="polite" className="msg-document-message" style={{ whiteSpace: "pre-wrap" }}>{message}</p>}

      <ol className="msg-poe-steps">
        <li>
          <strong>Choose the pages</strong>
          <span className="msg-note">
            {" "}A PDF, photos, or both{examDbqCount ? `, with up to ${examDbqCount} DBQs` : ""}. Photos go after the PDF, in this order.
          </span>
          <div className="msg-file-row">
            <label className="msg-field">
              <span>PDF</span>
              <input ref={pdfInputRef} type="file" accept=".pdf,application/pdf" disabled={blocked} onChange={changePdf} />
            </label>
            <label className="msg-field">
              <span>Photos (JPG, PNG or WebP)</span>
              <input type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" multiple
                disabled={blocked} onChange={addPhotos} />
            </label>
          </div>
          {(pdfFile || photos.length > 0) && <ul className="msg-file-list">
            {pdfFile && <li>
              <span>{pdfFile.name} · {sizeLabel(pdfFile.size)}</span>
              <button type="button" disabled={blocked} onClick={removePdf}>Remove</button>
            </li>}
            {photos.map((photo, index) => <li key={`${index}-${photo.name}-${photo.lastModified}`}>
              <span>Photo {index + 1}: {photo.name} · {sizeLabel(photo.size)}</span>
              <button type="button" disabled={blocked || index === 0} aria-label={`Move photo ${index + 1} up`} onClick={() => movePhoto(index, -1)}>↑</button>
              <button type="button" disabled={blocked || index === photos.length - 1} aria-label={`Move photo ${index + 1} down`} onClick={() => movePhoto(index, 1)}>↓</button>
              <button type="button" disabled={blocked} aria-label={`Remove photo ${index + 1}`} onClick={() => removePhoto(index)}>Remove</button>
            </li>)}
          </ul>}
          {prepared && <p className="msg-note">
            Ready to send: {prepared.pageCount} page{prepared.pageCount === 1 ? "" : "s"}, {sizeLabel(prepared.file.size)}.{" "}
            <button type="button" className="msg-link-button" onClick={() => downloadPreparedFile(prepared.file)}>Download it</button>
          </p>}
        </li>

        <li>
          <strong>Send to Grok</strong>
          <PoeImportPanel
            mode="generator"
            essayLanguage={essayLanguage}
            entries={[{ role: "generator", label: "Pages", file: prepared?.file || null }]}
            disabled={disabled || busy || !prepared}
            onDraft={receiveDraft}
            onInvalidate={() => setDraft(null)}
            onBusyChange={setImporting}
          />
        </li>

        <li>
          <strong>Check, then {essayLanguage ? "apply" : "put it in the paper"}</strong>
          {!draft && <span className="msg-note"> Grok&apos;s draft appears here.</span>}
          {draft && <div className="msg-import-draft">
            {draft.warnings.length > 0 && <ul className="msg-warning">
              {draft.warnings.map((warning, index) => <li key={index}>{warning}</li>)}
            </ul>}
            <p className="msg-note">
              {essayLanguage
                ? `Found essays ${draft.essays.map(essay => essay.number).join(", ")}.`
                : `Found ${draft.document.paper.sections.length} DBQ${draft.document.paper.sections.length === 1 ? "" : "s"} with ${draft.document.blocks.length} question${draft.document.blocks.length === 1 ? "" : "s"}. Pictures become blank spaces to fill in Word.`}
              {" "}Compare it with the original before using it.
            </p>

            {essayLanguage && essayTargets && <fieldset className="msg-import-places">
              <legend>Which essay should each one go to?</legend>
              {draft.essays.map((essay, i) => <label className="msg-field" key={essay.number}>
                <span>
                  Imported essay {essay.number}
                  <small> · {essay.criteria.filter(Boolean).length} of 8 bands, {essay.points.length} point{essay.points.length === 1 ? "" : "s"}</small>
                </span>
                <select value={String(essayPlaces[i] ?? "skip")} disabled={blocked} onChange={event => {
                  const value = event.target.value;
                  setEssayPlaces(previous => previous.map((place, j) => j !== i ? place
                    : value === "new" || value === "skip" ? value : Number(value)));
                }}>
                  {essayTargets.map((target, j) => <option key={j} value={j}>
                    Essay {j + 1}{target.trim() ? `: ${target.trim().slice(0, 50)}${target.trim().length > 50 ? "…" : ""}` : " (no question yet)"}
                  </option>)}
                  {essayTargets.length < 10 && <option value="new">Add as a new essay</option>}
                  <option value="skip">Leave it out</option>
                </select>
              </label>)}
              <label className="pv-check msg-checkbox">
                <input type="checkbox" checked={keepQuestions} onChange={event => setKeepQuestions(event.target.checked)} />
                <span>Keep the questions already in the paper. Only empty questions take the imported wording.</span>
              </label>
            </fieldset>}

            {!essayLanguage && placement && <fieldset className="msg-import-places">
              <legend>Where should each DBQ go?</legend>
              {importSummary(draft.document).map(item => <label className="msg-field" key={item.index}>
                <span>
                  DBQ {item.index + 1}{item.topic && `: ${item.topic}`}
                  <small> · {item.sources} source{item.sources === 1 ? "" : "s"}, {item.questions} question{item.questions === 1 ? "" : "s"}
                    {item.scheme ? ", with marking scheme" : ""}</small>
                </span>
                <select value={places[item.index]?.type === "replace" ? places[item.index].sectionId : places[item.index]?.type ?? "skip"}
                  disabled={blocked} onChange={event => {
                    const value = event.target.value;
                    setPlaces(previous => previous.map((place, i) => i !== item.index ? place
                      : value === "add" || value === "skip" ? { type: value } : { type: "replace", sectionId: value }));
                  }}>
                  {targets.map(target => <option key={target.id} value={target.id}>Replace {target.label}</option>)}
                  <option value="add">Add as a new DBQ</option>
                  <option value="skip">Leave it out</option>
                </select>
              </label>)}
            </fieldset>}

            <div className="msg-actions">
              {!essayLanguage && placement ? <>
                <button type="button" className="msg-primary" disabled={blocked} onClick={placeDraft}>Put them in these places</button>
                {placement.onPlaceOnPage && <button type="button" disabled={blocked} onClick={() => {
                  placement.onPlaceOnPage(draft.document);
                  setDraft(null);
                  setMessage("Choose where each DBQ goes on the paper.");
                }}>Choose places on the paper</button>}
                <button type="button" disabled={blocked} onClick={applyDraft}>Replace every DBQ</button>
              </> : <button type="button" className="msg-primary" disabled={blocked} onClick={applyDraft}>Apply</button>}
              <button type="button" disabled={blocked} onClick={() => setDraft(null)}>Discard</button>
            </div>

            <details>
              <summary>See the data Grok returned</summary>
              <textarea readOnly rows={12} value={JSON.stringify(essayLanguage ? draft.essays : draft.document, null, 2)}
                style={{ width: "100%", fontFamily: "monospace" }} />
              {draft.inspectedFiles.length > 0 && <textarea readOnly rows={6} value={JSON.stringify(draft.inspectedFiles, null, 2)}
                aria-label="Pages Grok says it read" style={{ width: "100%", fontFamily: "monospace" }} />}
            </details>
          </div>}
        </li>
      </ol>

      <details className="msg-descriptor-details">
        <summary>Other ways: paste a reply from another AI</summary>
        <div className="msg-descriptor-body">
          {!essayLanguage && <>
            <p className="msg-note">
              Copy the prompt into any AI chat, attach the pages there, and paste its complete reply below.
            </p>
            <div className="msg-actions">
              <button type="button" disabled={blocked} onClick={copyPrompt}>Copy the prompt</button>
            </div>
            <textarea ref={promptRef} readOnly rows={4} aria-label="Import prompt" value={GENERATOR_MANUAL_PROMPT}
              style={{ width: "100%", fontFamily: "monospace" }} />
          </>}
          <label className="msg-field">
            <span>Paste the reply</span>
            <textarea rows={8} value={pastedResult} disabled={blocked}
              placeholder={essayLanguage ? '{"warnings":[],"essays":[...]}' : '{"warnings":[],"document":{...}}'}
              onPaste={event => {
                if (blocked || essayLanguage) return;
                const reply = event.clipboardData.getData("text/plain");
                if (!reply.trim()) return;
                event.preventDefault();
                setPastedResult(reply);
                receiveDraft({ text: reply });
              }}
              onChange={event => {
                setPastedResult(event.target.value);
                setDraft(null);
              }}
              style={{ width: "100%", fontFamily: "monospace" }} />
          </label>
          <div className="msg-actions">
            <button type="button" className="msg-primary" disabled={blocked || !pastedResult.trim()} onClick={checkPastedResult}>
              Check pasted result
            </button>
            <button type="button" disabled={blocked || !pastedResult} onClick={() => {
              setPastedResult("");
              setDraft(null);
              setMessage("");
            }}>Clear</button>
          </div>
        </div>
      </details>

      {rawAiResult && <details className="msg-descriptor-details" open={Boolean(rawAiError) || undefined}>
        <summary>{rawAiError ? "The last reply could not be used" : "The last reply"}</summary>
        <div className="msg-descriptor-body">
          {rawAiError && <p className="msg-warning" style={{ whiteSpace: "pre-wrap" }}>{rawAiError}</p>}
          <p className="msg-note">Copy or download this report to get help. It may contain private information.</p>
          <textarea ref={diagnosticRef} readOnly rows={8} aria-label="Diagnostic report" value={diagnosticReport()}
            style={{ width: "100%", fontFamily: "monospace" }} />
          <div className="msg-actions">
            <button type="button" disabled={blocked} onClick={copyDiagnosticReport}>Copy report</button>
            <button type="button" disabled={blocked} onClick={downloadDiagnosticReport}>Download report</button>
            <button type="button" disabled={blocked} onClick={() => {
              setPastedResult(rawAiResult);
              setDraft(null);
              setMessage("The reply is in the paste box under “Other ways”. Edit it there, then check it again.");
            }}>Edit the reply</button>
            <button type="button" className="msg-danger" disabled={blocked} onClick={() => {
              if (!window.confirm("Clear the last reply? Download it first if you need it.")) return;
              setRawAiResult("");
              setRawAiError("");
              setMessage("");
            }}>Clear</button>
          </div>
        </div>
      </details>}
    </section>
  );
}
