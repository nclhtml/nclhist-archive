import { initialBlocks, makeEssayQuestion, makeExamSettings, makeJuniorExam } from "./markingSchemeModel.js";
import { initialPaper } from "./paperModel.js";

/*
 * Unsaved generator work, kept in this browser (IndexedDB) until it is saved to a slot.
 * Each open editor has its own copy, so two tabs do not overwrite each other.
 */

const DATABASE = "document-generator-recovery";
const STORE = "drafts";
const DAYS_KEPT = 14;

export const KIND_LABELS = {
  practiceDbq: "DBQ practice / quiz",
  practiceEssay: "Essay practice / quiz",
  seniorExam: "S4–S6 exam",
  juniorExam: "S1–S3 exam"
};

/** The wording and settings of a document, without identifiers or the step that was open. */
export function fingerprint(document) {
  const { kind, junior, editor, exam, essays, essaySchemes = {} } = document;
  return JSON.stringify(
    { kind, junior, paper: editor?.paper, blocks: editor?.blocks, languageMode: editor?.languageMode,
      exam, essays, essaySchemes: Object.values(essaySchemes) },
    (key, value) => key === "id" || key === "paperSectionId" ? undefined : value
  );
}

function blankDocument({ kind, exam }) {
  if (kind === "juniorExam") return { kind, junior: makeJuniorExam() };
  const editor = { languageMode: "en", paper: initialPaper(), blocks: initialBlocks() };
  if (kind === "seniorExam") return { kind, editor, exam: makeExamSettings(exam.setup) };
  return kind === "practiceEssay" ? { kind, editor, essays: [makeEssayQuestion()] } : { kind, editor };
}

/** True while nothing has been written. Essay-only documents hold no DBQs, so their stored shape differs. */
export function isUntouched(document) {
  const blank = blankDocument(document);
  if (document.editor && !document.editor.blocks.length) {
    const { topic } = blank.editor.paper.sections[0];
    blank.editor.paper = { ...blank.editor.paper, sections: [{ id: "", topic, topicZh: undefined, sources: [] }] };
    blank.editor.blocks = [];
  }
  return fingerprint(document) === fingerprint(blank);
}

/** The copies to offer: this person's, recent, newest first, and not open in another tab. */
export function copiesToOffer(copies, { uid, now, openSessions = [] }) {
  return copies
    .filter(copy => copy.uid === uid && !openSessions.includes(copy.session) && !isExpired(copy, now))
    .sort((a, b) => b.savedAt - a.savedAt);
}

export const isExpired = (copy, now) => now - copy.savedAt > DAYS_KEPT * 86400000;

const settled = request => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

let opening;
function open() {
  opening ??= (() => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "key" });
    return settled(request);
  })().catch(error => {
    opening = undefined;
    throw error;
  });
  return opening;
}

/** Commits at once, because the page may be closing. */
async function change(update) {
  const transaction = (await open()).transaction(STORE, "readwrite");
  const done = settled(update(transaction.objectStore(STORE)));
  transaction.commit();
  return done;
}

export const putCopy = copy => change(store => store.put(copy));
export const removeCopy = key => change(store => store.delete(key));

async function openSessions() {
  const { held = [] } = await navigator.locks?.query() ?? {};
  return held.map(lock => lock.name);
}

export async function readCopies(uid) {
  const now = Date.now();
  const copies = await settled((await open()).transaction(STORE).objectStore(STORE).getAll());
  await Promise.all(copies.filter(copy => isExpired(copy, now)).map(copy => removeCopy(copy.key)));
  return copiesToOffer(copies, { uid, now, openSessions: await openSessions() });
}
