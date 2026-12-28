import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getFunctions, httpsCallable } from "firebase/functions";
import { PDFDocument } from "pdf-lib";
import { auth } from "../../firebase.js";
import { useAuth } from "../../main.jsx";
import {
  essayDraftKey, essaySchemeForExport, makeEssayQuestion, worksheetTitle
} from "./markingSchemeModel.js";
import { WorksheetSettings } from "./QuestionPaper.jsx";
import { localizePaper } from "./paperModel.js";
import GeneratorDocumentTools from "./GeneratorDocumentTools.jsx";
import { CriteriaLines } from "./page-view/SchemeBlock.jsx";

const LANGUAGES = [
  ["en", "English"],
  ["zh", "繁體中文"]
];
const MAX_PDF = 4 * 1024 * 1024;
const MAX_EDITOR_POINTS = 40;
const BANDS = [
  ["A", "23–25"], ["B", "20–22"], ["C", "17–19"], ["D", "14–16"],
  ["E", "11–13"], ["E/F", "9–10"], ["F", "5–8"], ["U", "0–4"]
];
const EMPTY_SCHEME = { criteria: BANDS.map(() => ""), points: [] };
const EMPTY_REFERENCES = { types: [], topics: [], sections: [], matches: {}, issues: [] };
const EMPTY_LIBRARY = {
  en: EMPTY_REFERENCES,
  zh: EMPTY_REFERENCES
};
const PART_LABELS = { rubric: "rubric table", points: "suggested points" };

const normalizeId = value => value.trim().toLowerCase().replace(/\s+/g, "-");
const validId = value => /^[a-z0-9][a-z0-9-]{0,49}$/.test(value);
const pretty = value => value.replace(/-/g, " ");
const languageName = lang => lang === "zh" ? "Traditional Chinese" : "English";
const union = (a, b) => [...new Set([...a, ...b])].sort();

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function downloadWord({ base64, filename }) {
  const bytes = Uint8Array.from(atob(base64), character => character.charCodeAt(0));
  downloadBlob(new Blob([bytes], {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  }), filename);
}

function downloadReply(rawText, filename) {
  // Keep the original text if it is incomplete or enclosed in Markdown.
  // Give it a .json extension only when the downloaded file itself parses.
  try {
    JSON.parse(rawText);
    downloadBlob(new Blob([rawText], { type: "application/json;charset=utf-8" }), `${filename}.json`);
  } catch {
    downloadBlob(new Blob([rawText], { type: "text/plain;charset=utf-8" }), `${filename}.txt`);
  }
}

function asBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("The browser could not read the file."));
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.readAsDataURL(blob);
  });
}

async function uploadPayload(file, allowPhoto) {
  const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
  let pdfBlob = file;

  if (!file.size) throw new Error("This file is empty.");
  if (file.size > MAX_PDF) throw new Error("Choose a file of at most 4 MiB.");

  if (!isPdf) {
    if (!allowPhoto || !/\.(jpe?g|png)$/i.test(file.name)) {
      throw new Error(allowPhoto ? "Choose a JPG, PNG, or PDF." : "Choose a revision notes PDF.");
    }

    try {
      const pdf = await PDFDocument.create();
      const bytes = await file.arrayBuffer();
      const image = /\.png$/i.test(file.name)
        ? await pdf.embedPng(bytes)
        : await pdf.embedJpg(bytes);
      const landscape = image.width > image.height;
      const [width, height] = landscape ? [842, 595] : [595, 842];
      const page = pdf.addPage([width, height]);
      const size = image.scaleToFit(width - 40, height - 40);

      page.drawImage(image, {
        x: (width - size.width) / 2,
        y: (height - size.height) / 2,
        width: size.width,
        height: size.height
      });

      pdfBlob = new Blob([await pdf.save()], { type: "application/pdf" });
    } catch {
      throw new Error("This photo could not be read. Save a fresh JPG or PNG and try again.");
    }
  }

  if (pdfBlob.size > MAX_PDF) {
    throw new Error("The prepared PDF exceeds 4 MiB. Crop the photo or use a smaller file.");
  }

  return asBase64(pdfBlob);
}

function SchemePreview({ draft, lang, number }) {
  const zh = lang === "zh";

  return (
    <div className="msg-preview-scroll" lang={zh ? "zh-Hant" : "en"}>
      <p style={{ whiteSpace: "pre-wrap" }}><strong>{number}. {draft.question}</strong></p>
      {draft.criteria && <table className="qp-preview-source-table" style={{ minWidth: 440 }}>
        <colgroup>
          <col style={{ width: "76%" }} />
          <col style={{ width: "13%" }} />
          <col style={{ width: "11%" }} />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">{zh ? "評分準則" : "Criteria"}</th>
            <th scope="col">{zh ? "最高表現等級" : "Highest band of performance"}</th>
            <th scope="col">{zh ? "分數" : "Marks"}</th>
          </tr>
        </thead>
        <tbody>
          {BANDS.map(([band, marks], i) => (
            <tr key={band}>
              <td><CriteriaLines text={draft.criteria[i]} placeholder="" /></td>
              <td style={{ textAlign: "center", verticalAlign: "middle" }}>{band}</td>
              <td style={{ textAlign: "center", verticalAlign: "middle" }}>{marks}</td>
            </tr>
          ))}
        </tbody>
      </table>}

      {draft.points?.some(point => point.text.trim()) ? (
        <>
          <p>{zh ? "可論及以下方面：" : "The following aspects may be covered:"}</p>
          <ul>
            {draft.points.map((point, i) => point.text.trim() && (
              <li key={i}>
                {point.heading && <><strong>{point.heading}</strong><br /></>}
                {point.text}
                {point.quote && <details>
                  <summary>
                    {zh ? `核對引文 — 筆記 PDF 第 ${point.page} 頁` : `Check quotation — notes PDF page ${point.page}`}
                  </summary>
                  <blockquote>{point.quote}</blockquote>
                </details>}
              </li>
            ))}
          </ul>
        </>
      ) : draft.points && (
        <p className="msg-note">
          {zh ? "沒有建議論點。" : "No suggested points."}
        </p>
      )}

      {draft.warnings?.map((warning, i) => (
        <p className="msg-warning" key={i}>{warning}</p>
      ))}
    </div>
  );
}

export default function EssaySchemeMaker({
  exam = null, setExam, examSchemes, setExamSchemes,
  practice, setPractice, practiceDrafts, setPracticeDrafts, practiceLanguage, setPracticeLanguage,
  worksheetPaper, setWorksheetPaper, disabled = false, part = "editor"
}) {
  // "poe": import and drafting with Grok. "editor": the form editor and downloads. "download": downloads only.
  const show = name => name === part || (name === "download" && part === "editor");
  const { realUser, impersonatedEmail, authLoading } = useAuth();
  const allowed = Boolean(
    !authLoading && !impersonatedEmail && realUser?.isAdmin &&
    auth.currentUser?.emailVerified &&
    auth.currentUser?.uid === realUser?.uid
  );

  const callEssay = useMemo(() => httpsCallable(
    getFunctions(auth.app, "us-central1"),
    "essaySchemeApi",
    { timeout: 310000 }
  ), []);

  const [library, setLibrary] = useState(EMPTY_LIBRARY);
  const [selected, setSelected] = useState(0);
  const [examLanguage, setExamLanguage] = useState(() => exam?.essays?.some(essay => essay.zh?.trim()) &&
    !exam?.essays?.some(essay => essay.en?.trim()) ? "zh" : "en");
  const lang = exam ? examLanguage : practiceLanguage;
  const setLang = exam ? setExamLanguage : setPracticeLanguage;
  const [choices, setChoices] = useState({});
  const [reviews, setReviews] = useState({});
  const [lastReview, setLastReview] = useState(null);
  const [typeInput, setTypeInput] = useState("");
  const [topicInput, setTopicInput] = useState("");
  const [uploadFeedback, setUploadFeedback] = useState(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [reviewPart, setReviewPart] = useState("rubric");
  const [matchChoices, setMatchChoices] = useState({});

  const mounted = useRef(false);
  const running = useRef(false);
  const libraryRequest = useRef(0);
  const libraryRef = useRef(null);

  const locked = disabled || busy || !allowed;
  const wrongMarks = exam?.setup === "twoEssay" && Number(exam.essayMarks) !== 25;
  const essays = exam?.essays ?? practice;
  const drafts = exam ? examSchemes : practiceDrafts;
  const setDrafts = exam ? setExamSchemes : setPracticeDrafts;
  const index = Math.max(0, Math.min(selected, essays.length - 1));

  const typeId = normalizeId(typeInput);
  const topicId = normalizeId(topicInput);
  const label = languageName(lang);

  function slotKey(i, language = lang) {
    return essayDraftKey(essays[i], language);
  }

  const heading = !exam && worksheetPaper?.worksheet?.enabled
    ? worksheetTitle(localizePaper(worksheetPaper, lang), lang)
    : "";

  function contextFor(i, language = lang) {
    const { type = "", topic = "" } = choices[slotKey(i, language)] ?? {};
    return {
      question: String(essays[i]?.[language] ?? "").trim(),
      type,
      topic
    };
  }

  const slot = slotKey(index);
  const context = contextFor(index);
  const match = library[lang].sections.find(section =>
    section.id === library[lang].matches[context.type]);

  function partRequest(part) {
    const { question, type, topic } = context;
    return part === "points"
      ? { question, type, topic, sectionId: match?.id, revision: match?.revision }
      : { question, type };
  }

  const partKey = part => JSON.stringify([slot, part, partRequest(part)]);
  const reviewSlot = `${slot}:${reviewPart}`;
  const storedReview = reviews[reviewSlot];
  const review = storedReview?.key === partKey(reviewPart) ? storedReview : null;
  const scheme = drafts[slot] ?? EMPTY_SCHEME;
  const staleReply = !review && (storedReview || lastReview);
  const types = union(
    library.en.types.map(item => item.id),
    library.zh.types.map(item => item.id)
  );
  const topics = union(library.en.topics, library.zh.topics);

  function typeRecord(language, id) {
    return library[language].types.find(item => item.id === id);
  }

  function missingRubrics(id) {
    const record = typeRecord(lang, id);
    return [
      ...(!record?.first ? [`${label} rubric 1`] : []),
      ...(!record?.second ? [`${label} rubric 2`] : [])
    ];
  }

  const canDraft = Boolean(context.question && !wrongMarks && context.type);
  const canRubric = canDraft && !missingRubrics(context.type).length;
  const canPoints = canDraft && Boolean(match && library[lang].topics.includes(context.topic));

  function updateScheme(update) {
    setDrafts(previous => ({
      ...previous,
      [slot]: update(previous[slot] ?? EMPTY_SCHEME)
    }));
  }

  const realUid = realUser?.uid;
  const request = useCallback(async (action, language, payload = {}) => {
    const uid = auth.currentUser?.uid;

    if (!allowed || !uid || uid !== realUid) {
      throw new Error("Use your real verified administrator account.");
    }

    const result = await callEssay({ ...payload, action, language });

    if (auth.currentUser?.uid !== uid) {
      throw new Error("The signed-in account changed. The response was not applied.");
    }

    return result.data;
  }, [allowed, callEssay, realUid]);

  const refreshLibrary = useCallback(async () => {
    const ticket = ++libraryRequest.current;
    const [en, zh] = await Promise.all([request("list", "en"), request("list", "zh")]);

    if (![en, zh].every(item => Array.isArray(item?.sections) && Array.isArray(item?.issues) && item?.matches)) {
      throw new Error("The shared library uses an older backend. Update the essay function to use the new AI tools.");
    }

    if (mounted.current && ticket === libraryRequest.current) {
      setLibrary({ en, zh });
    }
  }, [request]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      libraryRequest.current += 1;
    };
  }, []);

  useEffect(() => {
    if (!allowed || part !== "poe") return;
    let cancelled = false;

    refreshLibrary().catch(error => {
      if (!cancelled) setStatus(error.message || "Could not load the shared library.");
    });

    return () => { cancelled = true; };
  }, [allowed, part, refreshLibrary]);

  async function run(work, pending = "Working…") {
    if (locked || running.current) return;

    running.current = true;
    setBusy(true);
    setStatus(pending);

    try {
      await work();
    } catch (error) {
      if (mounted.current) setStatus(error.message || "The operation failed.");
    } finally {
      running.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  function changeChoice(field, value) {
    setChoices(previous => ({
      ...previous,
      [slot]: { ...previous[slot], [field]: value }
    }));
    setStatus("");
  }

  function upload(language, fileSlot, file) {
    if (!file || locked || running.current) return;

    const notes = fileSlot === "notes";
    const id = notes ? topicId : typeId;
    const report = (message, error = false) => {
      if (mounted.current) {
        setUploadFeedback({ language, fileSlot, id, message, error });
      }
    };

    if (!validId(id)) {
      report(`Enter a valid ${notes ? "revision topic" : "question type"} ID, then choose the file again.`, true);
      return;
    }

    const record = typeRecord(language, id);
    const exists = notes
      ? library[language].topics.includes(id)
      : fileSlot === "1" ? record?.first : record?.second;

    if (exists && !window.confirm(
      `Replace the shared ${languageName(language)} ${notes ? "notes" : `rubric ${fileSlot}`} for ${id}?`
    )) {
      report("Replacement cancelled. No file was changed.");
      return;
    }

    report(`Saving ${file.name}…`);

    run(async () => {
      let result;

      try {
        const base64 = await uploadPayload(file, !notes);
        result = await request("savePdf", language, { slot: fileSlot, id, base64 });

        if (result?.saved !== true) {
          throw new Error("The server did not confirm the save.");
        }
      } catch (error) {
        report(`Upload not confirmed: ${error.message || "Unknown error."}`, true);
        return;
      }

      if (!mounted.current) return;

      // Keep manual work and the most recent raw reply for recovery.
      setReviews({});

      try {
        await refreshLibrary();
        report(`Saved ${file.name} under ${id} (${result.pages} page(s)).`);
      } catch (error) {
        report(`File saved, but the list could not refresh: ${error.message}. Click Refresh shared library.`, true);
      }
    }, "");
  }

  function referenceInput(language, fileSlot, saved) {
    const notes = fileSlot === "notes";
    const id = notes ? topicId : typeId;
    const feedback = uploadFeedback?.language === language &&
      uploadFeedback?.fileSlot === fileSlot &&
      uploadFeedback?.id === id ? uploadFeedback : null;

    return (
      <div key={`${language}-${fileSlot}`}>
        <label className="msg-field">
          <span>
            {languageName(language)} {notes ? "revision notes" : `DSE rubric ${fileSlot}`}
            {" — "}{saved ? "saved; choose a file to replace" : "not uploaded"}
          </span>
          <input
            type="file"
            accept={notes
              ? ".pdf,application/pdf"
              : ".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"}
            onChange={event => {
              const file = event.target.files?.[0];
              event.target.value = "";
              upload(language, fileSlot, file);
            }}
          />
        </label>
        {feedback && (
          <p role="status" className={feedback.error ? "msg-warning" : "msg-note"}>
            {feedback.message}
          </p>
        )}
      </div>
    );
  }

  function saveMatch(language, section) {
    if (!section || !validId(typeId)) return;
    run(async () => {
      const result = await request("saveSkillMatch", language, {
        type: typeId, sectionId: section.id, revision: section.revision
      });
      if (result?.saved !== true) throw new Error("The server did not confirm the skill-book match.");
      await refreshLibrary();
      if (mounted.current) setStatus(`Saved the ${languageName(language)} skill-book match for ${pretty(typeId)}.`);
    }, "Saving the skill-book match…");
  }

  function generate(part) {
    if (locked || !(part === "rubric" ? canRubric : canPoints) || running.current) return;

    const references = part === "rubric"
      ? `two ${label} rubric examples`
      : `${label} revision notes and only the matched skill-book pages (${match.range})`;
    if (!window.confirm(
      `Send this question and ${references} to Grok?\n\n` +
      "No files from the other language will be sent. Continue only if you are authorized to share these files. This may use Grok API credits."
    )) return;

    run(async () => {
      const result = await request(part === "rubric" ? "generateRubric" : "generatePoints", lang, {
        ...partRequest(part),
        consent: true,
        jobId: crypto.randomUUID()
      });

      if (!mounted.current) return;

      if (typeof result?.valid !== "boolean" || typeof result.rawText !== "string") {
        throw new Error("The server did not return the expected draft. Check that the backend and website were both updated.");
      }

      if (!result.rawText.trim()) {
        setStatus(result.validationError || "Grok returned no reply text. Any previous response was kept.");
        return;
      }

      const next = {
        key: partKey(part),
        label: `Essay ${index + 1} — ${label} ${PART_LABELS[part]}`,
        filename: `essay-${index + 1}-${lang}-${part}-grok-response`,
        original: result.rawText,
        edited: result.rawText,
        draft: result.valid ? result.draft : null,
        error: result.valid ? "" : result.validationError
      };

      setReviews(previous => ({ ...previous, [`${slot}:${part}`]: next }));
      setReviewPart(part);
      setLastReview(next);
      setStatus(result.valid
        ? `Draft ready. Check the ${PART_LABELS[part]} before applying.`
        : "Draft not applied. The returned response and validation message are below.");
    }, `Generating the ${label} ${PART_LABELS[part]}…`);
  }

  function checkEditedJson() {
    if (locked || !review?.edited.trim()) return;

    run(async () => {
      const result = await request(reviewPart === "rubric" ? "checkRubric" : "checkPoints", lang, {
        ...partRequest(reviewPart),
        rawText: review.edited
      });

      if (!mounted.current) return;

      if (typeof result?.valid !== "boolean") {
        throw new Error("The server did not return a validation result.");
      }

      setReviews(previous => ({
        ...previous,
        [reviewSlot]: {
          ...review,
          draft: result.valid ? result.draft : null,
          error: result.valid ? "" : result.validationError
        }
      }));

      setStatus(result.valid
        ? "The edited JSON can be rendered. Review the draft before applying."
        : "The edited JSON still needs correction. Grok was not called.");
    }, "Checking the JSON without calling Grok…");
  }

  function applyDraft() {
    if (locked || running.current || wrongMarks || !review?.draft) return;

    const field = reviewPart === "rubric" ? "criteria" : "points";
    if (field === "points" && !review.draft.points.length) return;
    if (scheme[field].some(value => (typeof value === "string" ? value : value.text).trim())
      && !window.confirm(`Replace only the current ${PART_LABELS[reviewPart]} with this draft?`)) return;
    const content = field === "points"
      ? review.draft.points.map(({ text }) => ({ text }))
      : review.draft.criteria;
    updateScheme(previous => ({ ...previous, [field]: content }));
    setStatus(`Applied the ${label} ${PART_LABELS[reviewPart]} for Essay ${index + 1}.`);
  }

  function applyEssayImport(imported, { keepQuestions = false } = {}) {
    const updated = essays.slice();
    const importedByKey = new Map();
    for (const { number, question, criteria, points } of imported) {
      while (updated.length < number) updated.push(makeEssayQuestion());
      const current = updated[number - 1];
      if (question && !(keepQuestions && String(current[lang] ?? "").trim())) {
        updated[number - 1] = { ...current, [lang]: question };
      }
      importedByKey.set(essayDraftKey(current, lang), { criteria, points });
    }

    if (exam) setExam(previous => ({ ...previous, essays: updated }));
    else setPractice(updated);

    setDrafts(previous => {
      const next = { ...previous };
      for (const [key, { criteria, points }] of importedByKey) {
        const existing = previous[key] ?? EMPTY_SCHEME;
        next[key] = {
          criteria: criteria.map((value, i) => value || existing.criteria[i]),
          points: points.length ? points : existing.points
        };
      }
      return next;
    });
    setReviews(previous => Object.fromEntries(
      Object.entries(previous).filter(([key]) =>
        !importedByKey.has(key.slice(0, key.lastIndexOf(":")))
      )
    ));
    setSelected(imported[0].number - 1);
    setStatus("");
  }

  function exportDocument(paperOnly, oneEssay = false) {
    if (locked || wrongMarks || !essays.length) return;

    const indices = oneEssay ? [index] : essays.map((_, i) => i);
    const entries = [];

    for (const i of indices) {
      if (paperOnly) {
        const question = String(essays[i]?.[lang] ?? "").trim();

        if (!question) {
          setStatus(`Enter Essay ${i + 1} in ${label} first.`);
          return;
        }

        entries.push({ number: i + 1, question });
      } else {
        const scheme = essaySchemeForExport(drafts[slotKey(i)]);
        const { question } = contextFor(i);

        if (!question || !scheme) {
          setStatus(`Enter the ${label} question and complete all rubric bands for Essay ${i + 1}. Suggested points are optional.`);
          return;
        }

        entries.push({
          number: i + 1,
          question,
          ...scheme
        });
      }
    }

    run(async () => {
      const result = await request("word", lang, {
        paperOnly,
        heading,
        entries
      });

      if (mounted.current) {
        downloadWord(result);
        setStatus(`${label} Word document downloaded.`);
      }
    }, "Creating the Word document…");
  }

  function removeLastPracticeEssay() {
    const last = practice.length - 1;

    if (last < 1 || !window.confirm(`Remove Essay ${last + 1}?`)) return;

    setPractice(previous => previous.slice(0, -1));
    setSelected(previous => Math.min(previous, last - 1));

    for (const update of [setChoices, setDrafts, setReviews]) {
      update(previous => {
        const next = { ...previous };
        delete next[slotKey(last, "en")];
        delete next[slotKey(last, "zh")];
        for (const language of ["en", "zh"]) {
          for (const part of ["rubric", "points"]) delete next[`${slotKey(last, language)}:${part}`];
        }
        return next;
      });
    }
  }

  return (
    <section id={part === "editor" ? "msg-edit-essays" : undefined} className={part === "poe" ? "msg-essay-poe" : "msg-panel"}>
      {part === "editor" && <>
        <h2>{exam ? (exam.setup === "twoEssay" ? "Essay marking schemes — Part B" : "Essay marking schemes") : "Essay questions and marking schemes"}</h2>
        <p className="msg-note">Write each band of the rubric and any suggested points. Use Save document to keep your work.</p>
      </>}
      {part === "download" && <h2>Download Word documents</h2>}

      {!allowed && (
        <p className="msg-warning">Sign in with your own verified administrator account, not as another user.</p>
      )}

      <fieldset className="msg-editor-fieldset" disabled={locked}>
        <div className={part === "editor" ? "msg-essay-workspace" : undefined}>
        <div>
        <div className="msg-editor-controls">
          <label className="msg-field msg-compact-field">
            <span>Essay language</span>
            <select value={lang} onChange={event => {
              setLang(event.target.value);
              setStatus("");
            }}>
              {LANGUAGES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
            </select>
          </label>
          {part !== "download" && <label className="msg-field msg-compact-field">
            <span>Essay to work on</span>
            <select value={index} onChange={event => {
              setSelected(Number(event.target.value));
              setStatus("");
            }}>
              {essays.map((_, i) => <option key={i} value={i}>Essay {i + 1}</option>)}
            </select>
          </label>}
          {!exam && part === "editor" && (
            <div className="msg-actions">
              <button type="button" disabled={practice.length >= 10} onClick={() => {
                setSelected(practice.length);
                setPractice(previous => [...previous, makeEssayQuestion()]);
              }}>+ Add essay</button>
              <button type="button" disabled={practice.length < 2} onClick={removeLastPracticeEssay}>
                Remove last essay
              </button>
            </div>
          )}
        </div>
        {part === "editor" && <label className="msg-field">
          <span>{exam ? `${label} question (edit it in the Question paper step)` : `Write the essay question in ${label}`}</span>
          <textarea
            lang={lang === "zh" ? "zh-Hant" : "en"}
            rows={3}
            value={String(essays[index]?.[lang] ?? "")}
            readOnly={Boolean(exam)}
            maxLength={4000}
            onChange={event => {
              const value = event.target.value;
              setPractice(previous => previous.map((item, i) =>
                i === index ? { ...item, [lang]: value } : item
              ));
            }}
          />
        </label>}

        {exam && part === "editor" && !context.question && (
          <p className="msg-note">
            Enter this question in the Question paper step. Choose the corresponding Word document language in the Set up step to show its field.
          </p>
        )}
        {wrongMarks && (
          <p className="msg-warning">
            Set Marks per essay answered to 25 in the Question paper step. The DSE scale is not rescaled.
          </p>
        )}
        {!exam && worksheetPaper && part === "editor" && (
          <WorksheetSettings paper={worksheetPaper} setPaper={setWorksheetPaper} headingOnly />
        )}
        {show("poe") && <>
        <section className="msg-poe-step">
          <h4>Import essays from a PDF or photos</h4>
          <p className="msg-note">A paper with one or several essays works. You choose which essay each one goes to, in {label}.</p>
          <GeneratorDocumentTools
            key={lang}
            essayLanguage={lang}
            checkEssayImport={rawText => request("checkImport", lang, { rawText })}
            onImportEssays={applyEssayImport}
            essayTargets={essays.map(essay => String(essay?.[lang] ?? ""))}
            disabled={locked}
          />
        </section>
        <section className="msg-poe-step">
          <h4>Let Grok draft Essay {index + 1}</h4>
          <p className="msg-note">Choose the question type and topic, then generate the rubric or the suggested points. Check the draft before applying it.</p>
        <details className="msg-descriptor-details" ref={libraryRef}>
          <summary>Reference files for Grok (rubric examples and revision notes)</summary>
          <div className="msg-descriptor-body">
            <p className="msg-note">
              Each question type needs two DSE rubric examples (PDF, JPG or PNG). Each topic needs revision notes (PDF).
            </p>

            <label className="msg-field">
              <span>Question type ID {typeId && <>· ID used: <code>{typeId}</code></>}</span>
              <input
                list="essay-library-types"
                value={typeInput}
                maxLength={50}
                placeholder="e.g. single factor relative importance"
                onChange={event => setTypeInput(event.target.value)}
              />
              <datalist id="essay-library-types">
                {types.map(id => <option key={id} value={id} />)}
              </datalist>
            </label>

            <div className="qp-source-settings">
              {LANGUAGES.flatMap(([language]) => [
                referenceInput(language, "1", typeRecord(language, typeId)?.first),
                referenceInput(language, "2", typeRecord(language, typeId)?.second)
              ])}
            </div>

            <p className="msg-note">For suggested points, also choose the Essay Skill Book section for this question type.</p>
            <div className="qp-source-settings">
              {LANGUAGES.map(([language, name]) => {
                const { sections, matches, issues } = library[language];
                const choiceKey = `${typeId}:${language}`;
                const saved = sections.find(section => section.id === matches[typeId]);
                const choice = sections.find(section =>
                  section.id === (matchChoices[choiceKey] ?? saved?.id));

                return (
                  <div key={language}>
                    <label className="msg-field">
                      <span>{name} essay skill-book section</span>
                      <select value={choice?.id ?? ""} disabled={!validId(typeId) || !sections.length}
                        onChange={event => {
                          const id = event.target.value;
                          setMatchChoices(previous => ({ ...previous, [choiceKey]: id }));
                        }}>
                        <option value="">Choose a section</option>
                        {sections.map(section => (
                          <option key={section.id} value={section.id}>{section.title} — PDF pages {section.range}</option>
                        ))}
                      </select>
                    </label>
                    <p className="msg-note">
                      {saved ? `Saved: ${saved.title} (PDF pages ${saved.range}).`
                        : sections.length ? "No usable match saved for this type."
                        : "No configured essay skill-book pages in this language."}
                    </p>
                    {issues.map((issue, i) => <p className="msg-warning" key={i}>{issue}</p>)}
                    <button type="button" disabled={!choice || choice.id === saved?.id}
                      onClick={() => saveMatch(language, choice)}>
                      Save {name} match
                    </button>
                  </div>
                );
              })}
            </div>

            <label className="msg-field">
              <span>Revision topic ID {topicId && <>· ID used: <code>{topicId}</code></>}</span>
              <input
                list="essay-library-topics"
                value={topicInput}
                maxLength={50}
                placeholder="e.g. world wars"
                onChange={event => setTopicInput(event.target.value)}
              />
              <datalist id="essay-library-topics">
                {topics.map(id => <option key={id} value={id} />)}
              </datalist>
            </label>

            <div className="qp-source-settings">
              {LANGUAGES.map(([language]) =>
                referenceInput(language, "notes", library[language].topics.includes(topicId))
              )}
            </div>

            <button type="button" onClick={() => run(async () => {
              await refreshLibrary();
              if (mounted.current) setStatus("Shared library refreshed.");
            })}>
              Refresh the list
            </button>
          </div>
        </details>

        <div className="msg-form-grid">
          <label className="msg-field">
            <span>Essay question type</span>
            <select value={context.type} onChange={event => changeChoice("type", event.target.value)}>
              <option value="">Choose a type</option>
              {types.map(id => {
                const missing = missingRubrics(id);
                return (
                  <option key={id} value={id}>
                    {pretty(id)}{missing.length ? ` — missing: ${missing.join(", ")}` : ""}
                  </option>
                );
              })}
            </select>
          </label>

          <label className="msg-field">
            <span>Revision topic</span>
            <select value={context.topic} onChange={event => changeChoice("topic", event.target.value)}>
              <option value="">Choose a topic</option>
              {topics.map(id => (
                <option key={id} value={id}>
                  {pretty(id)}{library[lang].topics.includes(id) ? "" : ` — missing ${label} notes`}
                </option>
              ))}
            </select>
          </label>
        </div>

        {(!types.length || !topics.length || !match ||
          (context.type && missingRubrics(context.type).length > 0) ||
          (context.topic && !library[lang].topics.includes(context.topic))) && (
          <button type="button" onClick={() => {
            if (context.type) setTypeInput(context.type);
            if (context.topic) setTopicInput(context.topic);
            if (libraryRef.current) {
              libraryRef.current.open = true;
              libraryRef.current.scrollIntoView({ block: "start" });
            }
          }}>
            Open reference files
          </button>
        )}

        <div className="msg-actions">
          <button type="button" className="msg-primary" disabled={!canRubric} onClick={() => generate("rubric")}>
            Generate rubric table
          </button>
          <button type="button" className="msg-primary" disabled={!canPoints} onClick={() => generate("points")}>
            Generate suggested points
          </button>
          {review && <a href="#msg-essay-ai-review">Go to AI draft review</a>}
        </div>

        {context.type && !match && (
          <p className="msg-note">To draft points, choose a Skill Book section for this type under Reference files.</p>
        )}
        </section>
        </>}
        <p role="status" className="msg-note">{status}</p>

          {show("editor") && <section aria-label="Essay scheme editor">
            <h3>Manual editor</h3>
            {BANDS.map(([band, marks], i) => (
              <label className="msg-field" key={band}>
                <span>Band {band} ({marks}) — criteria</span>
                <textarea value={scheme.criteria[i]} rows={3} maxLength={5500}
                  lang={lang === "zh" ? "zh-Hant" : "en"}
                  onChange={event => {
                    const value = event.target.value;
                    updateScheme(previous => ({
                      ...previous, criteria: previous.criteria.map((line, j) => i === j ? value : line)
                    }));
                  }} />
              </label>
            ))}
            <h4>Suggested points (optional)</h4>
            {scheme.points.map((point, i) => (
              <div key={i}>
                <label className="msg-field">
                  <span>Heading before point {i + 1} (optional)</span>
                  <input value={point.heading ?? ""} maxLength={200} onChange={event => {
                    const heading = event.target.value;
                    updateScheme(previous => ({
                      ...previous, points: previous.points.map((item, j) =>
                        i === j ? { text: item.text, heading } : item)
                    }));
                  }} />
                </label>
                <label className="msg-field">
                  <span>Suggested point {i + 1}</span>
                  <textarea value={point.text} rows={2} maxLength={4000}
                    lang={lang === "zh" ? "zh-Hant" : "en"}
                    onChange={event => {
                      const text = event.target.value;
                      updateScheme(previous => ({
                        ...previous, points: previous.points.map((item, j) => i === j ? { text, heading: item.heading } : item)
                      }));
                    }} />
                </label>
                <button type="button" onClick={() => updateScheme(previous => ({
                  ...previous, points: previous.points.filter((_, j) => i !== j)
                }))}>Remove point {i + 1}</button>
              </div>
            ))}
            <button type="button" disabled={scheme.points.length >= MAX_EDITOR_POINTS}
              onClick={() => updateScheme(previous => ({
                ...previous, points: [...previous.points, { text: "" }]
              }))}>Add suggested point</button>
          </section>}
        </div>
          {show("editor") && <section className="msg-live-preview" aria-label="Live marking scheme preview">
            <h3>Live preview</h3>
            {heading && <p><strong>{heading}</strong></p>}
            <SchemePreview draft={{ ...scheme, question: context.question }} lang={lang} number={index + 1} />
            <button type="button" disabled={wrongMarks} onClick={() => exportDocument(false, true)}>
              Download this essay’s marking scheme
            </button>
          </section>}
        </div>

        {show("poe") && <>
        <div className="msg-actions">
          {Object.keys(PART_LABELS).map(part => {
            const entry = reviews[`${slot}:${part}`];
            return entry?.key === partKey(part) && (
              <button key={part} type="button" aria-pressed={reviewPart === part}
                onClick={() => setReviewPart(part)}>Review {PART_LABELS[part]}</button>
            );
          })}
        </div>
        {staleReply && (
          <details className="msg-import-draft">
            <summary>Previous AI response — {staleReply.label}</summary>
            <p className="msg-note">
              This reply is not attached to the current question and references.
              You can still inspect or download it.
            </p>
            <label className="msg-field">
              <span>Previous response</span>
              <textarea readOnly value={staleReply.original} style={{ minHeight: "12rem" }} />
            </label>
            <button type="button" onClick={() => downloadReply(staleReply.original, staleReply.filename)}>
              Download previous response
            </button>
          </details>
        )}

        {review && (
          <section id="msg-essay-ai-review" className="msg-import-draft">
            <h3>AI response — {review.label}</h3>

            {review.error && <p className="msg-warning" role="alert">{review.error}</p>}

            {review.draft && (
              <>
                <p className="msg-note">
                  {reviewPart === "rubric"
                    ? "Compare the criteria with the rubric examples before applying."
                    : "Check the notes quotations and whether the points use the right approach for this question type. Citations are for review only; only the point text is applied."}
                  {" "}The website checks the format, not the accuracy of Grok’s reading.
                </p>
                <SchemePreview draft={{ ...review.draft, question: context.question }} lang={lang} number={index + 1} />
              </>
            )}

            <div className="msg-actions">
              <button
                type="button"
                className="msg-primary"
                disabled={!review.draft || wrongMarks || (reviewPart === "points" && !review.draft.points.length)}
                onClick={applyDraft}
              >
                Apply {PART_LABELS[reviewPart]} only
              </button>
              <button type="button" onClick={() => downloadReply(review.original, review.filename)}>
                Download original AI response
              </button>
            </div>

            <details key={review.key} open={review.error ? true : undefined}>
              <summary>Inspect or edit the AI JSON</summary>
              <p className="msg-note">
                Editing this copy does not change the original reply or the applied scheme.
                Checking your edits does not call Grok.
              </p>
              <label className="msg-field">
                <span>AI response — editable copy</span>
                <textarea
                  value={review.edited}
                  spellCheck={false}
                  style={{ minHeight: "16rem", fontFamily: "monospace" }}
                  onChange={event => {
                    const edited = event.target.value;
                    setReviews(previous => ({
                      ...previous,
                      [reviewSlot]: { ...review, edited, draft: null, error: "" }
                    }));
                  }}
                />
              </label>
              <button type="button" disabled={!review.edited.trim()} onClick={checkEditedJson}>
                Check edited JSON — no Grok call
              </button>
            </details>
          </section>
        )}

        </>}

        {show("download") && <section id={exam ? undefined : "msg-downloads"} className="msg-download-panel">
          {part === "editor" && <h3>{exam ? "Optional: download only the essays" : "Download Word documents"}</h3>}
          <div className="msg-actions">
            <button type="button" className={exam ? undefined : "msg-primary"}
              disabled={wrongMarks} onClick={() => exportDocument(false)}>
              Download all essay marking schemes — {label}
            </button>
            {!exam && (
              <button type="button" onClick={() => exportDocument(true)}>Download {label} question paper</button>
            )}
          </div>
          {status && <p className="msg-note">{status}</p>}
        </section>}
      </fieldset>
    </section>
  );
}