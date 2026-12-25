import { alphabeticLabel, romanLabel } from "../../../../functions/marking-scheme/juniorLabels.mjs";
import { renumberDbqSources } from "../generatorImportHelpers.js";
import {
  cleanLeadingText, makeBlock, makeEssayQuestion, parenthesized, patchBlock
} from "../markingSchemeModel.js";
import { defaultWorksheetSettings, makePaperSection, makePaperSource, paperSectionId } from "../paperModel.js";

/*
 * The draft is { paper, blocks, exam }. exam is null for DBQ practice.
 * A "group" is one DBQ: a paper section and the questions that belong to it.
 */

export const EXAM_GROUPS = { two: 2, twoEssay: 2, fourDbq: 4, essayPaper: 0 };
export const MAX_ESSAYS = 10;
export const minimumEssays = exam => exam?.setup === "essayPaper" ? 2 : 1;
export const hasEssays = exam => exam?.setup === "twoEssay" || exam?.setup === "essayPaper";

/*
 * An essay practice worksheet has draft.essays and no exam. Exam essays are in draft.exam.essays.
 */
export const essayList = draft => draft.exam?.essays ?? draft.essays ?? [];
export const hasEssayPart = draft => hasEssays(draft.exam) || Array.isArray(draft.essays);
export const withEssays = (draft, essays) =>
  draft.exam ? { ...draft, exam: { ...draft.exam, essays } } : { ...draft, essays };
/** How many DBQs the paper may hold. */
export const dbqLimit = draft => draft.essays ? 0 : draft.exam ? EXAM_GROUPS[draft.exam.setup] : 40;

/** Where the wording of a field is saved in the language being edited. */
export const localField = (field, language) => language === "zh" ? `${field}Zh` : field;

const replace = (list, id, change) => list.map(item => item.id === id ? change(item) : item);
const changes = (patch, item) => typeof patch === "function" ? patch(item) : patch;
const merged = patch => item => ({ ...item, ...changes(patch, item) });
const swapped = (list, a, b) => list.map((item, i) => i === a ? list[b] : i === b ? list[a] : item);
const inserted = (list, index, item) => [...list.slice(0, index), item, ...list.slice(index)];

/** Changes one saved item, whatever kind it is. */
export function patchDraft(draft, { sectionId, id }, patch) {
  if (sectionId === "essays") return withEssays(draft, replace(essayList(draft), id, merged(patch)));
  if (draft.blocks.some(block => block.id === id)) {
    return { ...draft, blocks: replace(draft.blocks, id, block => patchBlock(block, changes(patch, block))) };
  }
  return {
    ...draft,
    paper: {
      ...draft.paper,
      sections: draft.paper.sections.map(section => section.id === id ? merged(patch)(section)
        : section.sources.some(source => source.id === id)
          ? { ...section, sources: replace(section.sources, id, merged(patch)) } : section)
    }
  };
}

/** Saved DBQ wording never starts a line with spaces, the same as in Basic view. */
export const setWords = (draft, place, field, text) => patchDraft(draft, place, { [field]: cleanLeadingText(text) });

/** A new exam DBQ starts with questions (a), (b) and (c). */
export const examQuestions = sectionId => ["a", "b", "c"].map(part => makeBlock({ paperSectionId: sectionId, part }));

export const paperGroups = ({ paper, blocks }) => paper.sections.map(section => ({
  section, questions: blocks.filter(block => paperSectionId(block, paper) === section.id)
}));

/** { group, index, source, question } for an item in a DBQ, or null. */
export function findItem(draft, id) {
  for (const [index, group] of paperGroups(draft).entries()) {
    const source = group.section.sources.find(item => item.id === id);
    const question = group.questions.find(item => item.id === id);
    if (group.section.id === id || source || question) return { group, index, source, question };
  }
  return null;
}

/* Question labels */

const bare = value => parenthesized(value).slice(1, -1).toLowerCase();

/**
 * Groups rows into parts: { lead, subs }.
 * lead prints beside (b) alone; subs are (b)(i), (ii)...
 */
function toParts(rows) {
  const parts = [];
  for (const row of rows) {
    if (!bare(row.sub)) parts.push({ lead: row, subs: [] });
    else if (bare(row.part) || !parts.length) parts.push({ lead: null, subs: [row] });
    else parts.at(-1).subs.push(row);
  }
  return parts;
}

function toRows(parts) {
  return parts.flatMap(({ lead, subs }, index) => {
    const part = alphabeticLabel(index).toLowerCase();
    const rows = subs.map((row, i) => [row, i || lead ? "" : part, romanLabel(i)]);
    return lead ? [[lead, part, ""], ...rows] : rows;
  });
}

const labelled = rows => rows.map(([row, part, sub]) =>
  bare(row.part) === part && bare(row.sub) === sub ? row : { ...row, part, sub });

/** True when labels already run (a), (b), (b)(i)... so they can be kept in order automatically. */
export function labelsInOrder(rows) {
  if (rows.length === 1 && !bare(rows[0].part) && !bare(rows[0].sub)) return true;
  return toRows(toParts(rows)).every(([row, part, sub], i) =>
    row === rows[i] && bare(row.part) === part && bare(row.sub) === sub);
}

/** Label as students read it: a later sub-question belongs to the last (b) above it. */
export function questionLabel(rows, id) {
  let part = "";
  for (const row of rows) {
    part = parenthesized(row.part) || part;
    if (row.id === id) return part + parenthesized(row.sub);
  }
  return "";
}

/** Rebuilds the draft from its groups, keeping the DBQ number on the first question of each. */
export function withGroups(draft, groups) {
  return {
    ...draft,
    paper: { ...draft.paper, sections: groups.map(group => group.section) },
    blocks: groups.flatMap(({ section, questions }) => {
      const number = questions.find(block => block.number.trim())?.number ?? "";
      return questions.map((block, i) => {
        const wanted = i ? "" : number;
        return block.number === wanted && block.paperSectionId === section.id
          ? block : { ...block, number: wanted, paperSectionId: section.id };
      });
    })
  };
}

const mapGroup = (draft, sectionId, change) => withGroups(draft, paperGroups(draft).map(group =>
  group.section.id === sectionId ? { ...group, ...change(group) } : group));

/** change(parts) returns new parts. Labels written out of order by hand are left alone. */
function changeParts(draft, sectionId, change, newId) {
  return mapGroup(draft, sectionId, ({ questions }) => {
    const parts = change(toParts(questions));
    if (labelsInOrder(questions)) return { questions: labelled(toRows(parts)) };
    const rows = parts.flatMap(({ lead, subs }) => lead ? [lead, ...subs] : subs);
    return {
      questions: rows.map((row, i) => {
        if (row.id !== newId) return row;
        const above = bare(questionLabel(rows.slice(0, i), rows[i - 1]?.id));
        return { ...row, part: /^[a-y]$/.test(above) ? String.fromCharCode(above.charCodeAt(0) + 1) : "" };
      })
    };
  });
}

export const numberQuestions = (draft, sectionId) =>
  mapGroup(draft, sectionId, ({ questions }) => ({ questions: labelled(toRows(toParts(questions))) }));

const rowsOf = ({ lead, subs }) => lead ? [lead, ...subs] : subs;
const partIndex = (parts, id) => parts.findIndex(part => rowsOf(part).some(row => row.id === id));

/** DBQ numbers follow the order of the paper. Practice papers may start at any number. */
export function numberGroups(draft) {
  const groups = paperGroups(draft);
  const numbers = groups.map(({ questions }) => questions.find(block => block.number.trim())?.number ?? "");
  const known = numbers.map(value => Number.parseInt(value, 10)).filter(Number.isInteger);
  if (!draft.exam && groups.length < 2) return draft;
  const first = draft.exam ? 1 : Math.min(...known, ...(known.length ? [] : [1]));
  return withGroups(draft, groups.map(({ section, questions }, index) => ({
    section,
    questions: questions.map((block, i) => ({ ...block, number: i ? "" : String(first + index) }))
  })));
}

export function setGroupNumber(draft, sectionId, number) {
  return mapGroup(draft, sectionId, ({ questions }) =>
    ({ questions: questions.map((block, i) => ({ ...block, number: i ? "" : number })) }));
}

export const setWorksheet = (draft, patch) => ({
  ...draft,
  paper: { ...draft.paper, worksheet: { ...defaultWorksheetSettings(), ...draft.paper.worksheet, ...patch } }
});

export const setExam = (draft, patch) => ({ ...draft, exam: { ...draft.exam, ...patch } });

/** Source letters run A, B, C... through the paper, as in Word, and wording that names them follows. */
export function letterSources(draft) {
  const unique = draft.paper.sections.map(section => {
    const used = new Set();
    let spare = 0;
    return {
      ...section,
      sources: section.sources.map(source => {
        let label = source.label.trim();
        // Two sources cannot share a letter while their references are being updated.
        while (!label || used.has(label.toUpperCase())) label = `NEW${++spare}`;
        used.add(label.toUpperCase());
        return label === source.label ? source : { ...source, label };
      })
    };
  });
  const { paper, blocks } = renumberDbqSources({ paper: { ...draft.paper, sections: unique }, blocks: draft.blocks });
  return { ...draft, paper, blocks };
}

export function sourcesInOrder({ paper }) {
  const labels = paper.sections.flatMap(section => section.sources.map(source => source.label.trim()));
  return labels.every((label, i) => label === alphabeticLabel(i));
}

/* Insert, delete and move */

const SOURCES = { "source-extract": "extract", "source-table": "table", "source-picture": "picture" };

/** What Insert offers at the current place in the paper. */
export function insertOptions(draft, selection) {
  const groups = paperGroups(draft);
  const { exam } = draft;
  const target = groups.length && dbqLimit(draft) !== 0
    ? findItem(draft, selection?.id) ?? { group: groups.at(-1), index: groups.length - 1 } : null;
  const list = [];
  if (target) {
    const { group } = target;
    const rows = group.questions;
    const label = questionLabel(rows, (target.question ?? rows.at(-1))?.id);
    const part = label.match(/^\([^)]*\)/)?.[0];
    const fullPaper = draft.blocks.length >= 150;
    const fullSources = group.section.sources.length >= 26;
    list.push({
      title: `In DBQ ${target.index + 1}`,
      here: Boolean(findItem(draft, selection?.id)),
      options: [
        { kind: "question", label: "Question", disabled: fullPaper },
        { kind: "sub", label: `Sub-question (i), (ii)…${part ? ` in ${part}` : ""}`, disabled: fullPaper || !rows.length,
          hint: "Add a question first" },
        { kind: "source-extract", label: "Source: extract", disabled: fullSources },
        { kind: "source-table", label: "Source: table", disabled: fullSources },
        { kind: "source-picture", label: "Source: picture space", disabled: fullSources }
      ]
    });
  }
  const needed = dbqLimit(draft);
  const paper = [];
  if (needed) {
    paper.push({ kind: "group", label: "New DBQ", disabled: groups.length >= needed,
      hint: exam ? `This exam has ${needed} DBQs` : undefined });
  }
  if (hasEssayPart(draft)) {
    paper.push({ kind: "essay", label: "Essay question", disabled: essayList(draft).length >= MAX_ESSAYS, hint: "Ten at most" });
  }
  if (!exam && !draft.paper.worksheet?.enabled) {
    paper.push({ kind: "worksheet", label: "Worksheet heading", disabled: false });
  }
  return [...list, { title: "In the paper", here: selection?.sectionId === "essays", options: paper }];
}

/** Returns { draft, sectionId, id, field } for the new item, ready to type in, or null. */
export function insertItem(draft, selection, kind) {
  if (kind === "worksheet") {
    return { draft: setWorksheet(draft, { enabled: true }), sectionId: "heading", id: "heading", field: "title" };
  }
  if (kind === "essay") {
    const essay = makeEssayQuestion();
    const list = essayList(draft);
    const at = list.findIndex(item => item.id === selection?.id);
    const essays = inserted(list, at < 0 ? list.length : at + 1, essay);
    return { draft: withEssays(draft, essays), sectionId: "essays", id: essay.id, field: "essay" };
  }

  const groups = paperGroups(draft);
  const found = findItem(draft, selection?.id);
  const { group, index } = found ?? { group: groups.at(-1), index: groups.length - 1 };
  const sectionId = group.section.id;

  if (kind === "group") {
    const section = makePaperSection();
    const questions = draft.exam ? examQuestions(section.id) : [makeBlock({ paperSectionId: section.id })];
    const next = letterSources(numberGroups(withGroups(draft, inserted(groups, index + 1, { section, questions }))));
    return { draft: next, sectionId: section.id, id: section.id, field: "topic" };
  }

  if (SOURCES[kind]) {
    const source = { ...makePaperSource("NEW"), type: SOURCES[kind] };
    const { sources } = group.section;
    const at = sources.findIndex(item => item.id === found?.source?.id);
    const next = letterSources(mapGroup(draft, sectionId, ({ section }) =>
      ({ section: { ...section, sources: inserted(sources, at < 0 ? sources.length : at + 1, source) } })));
    return { draft: next, sectionId, id: source.id, field: "description" };
  }

  const question = found?.question ?? group.questions.at(-1);
  const block = makeBlock({ paperSectionId: sectionId });
  const result = (next, id = block.id) => ({ draft: next, sectionId, id, field: "question" });
  const place = parts => partIndex(parts, question?.id);

  if (kind === "question") {
    return result(changeParts(draft, sectionId, parts =>
      inserted(parts, question ? place(parts) + 1 : parts.length, { lead: block, subs: [] }), block.id));
  }
  if (!question) return null;
  if (kind === "sub") {
    const next = numberIfPlain(draft, sectionId);
    return result(changeParts(next, sectionId, parts => parts.map((part, i) => {
      if (i !== place(parts)) return part;
      // The first sub-question turns (b) itself into (b)(i).
      if (!part.subs.length) return { lead: null, subs: [{ ...part.lead, sub: "i" }, { ...block, sub: "ii" }] };
      const at = part.subs.findIndex(row => row.id === question.id);
      const row = { ...block, sub: romanLabel(at < 0 ? part.subs.length : at + 1) };
      return { ...part, subs: inserted(part.subs, at < 0 ? part.subs.length : at + 1, row) };
    })));
  }
  if (kind === "shared") {
    return result(changeParts(draft, sectionId, parts => parts.map((part, i) =>
      i !== place(parts) || part.lead ? part : {
        lead: { ...block, part: part.subs[0].part },
        subs: part.subs.map((row, j) => j ? row : { ...row, part: "" })
      })));
  }
  return null;
}

/** A single question may have no label, but its sub-questions need an (a) to belong to. */
function numberIfPlain(draft, sectionId) {
  const { questions } = paperGroups(draft).find(group => group.section.id === sectionId);
  return labelsInOrder(questions) ? numberQuestions(draft, sectionId) : draft;
}

export function canShareWording(draft, id) {
  const found = findItem(draft, id);
  if (!found?.question) return false;
  const parts = toParts(found.group.questions);
  const part = parts[partIndex(parts, id)];
  return !part.lead && part.subs.length > 0;
}

export function canRemove(draft, { sectionId, id }) {
  if (sectionId === "essays") {
    return essayList(draft).some(essay => essay.id === id) && essayList(draft).length > minimumEssays(draft.exam);
  }
  const found = findItem(draft, id);
  if (!found) return false;
  if (found.source) return true;
  return found.question ? found.group.questions.length > 1 : draft.paper.sections.length > 1;
}

export function removeItem(draft, place) {
  if (!canRemove(draft, place)) return draft;
  const { sectionId, id } = place;
  if (sectionId === "essays") {
    return withEssays(draft, essayList(draft).filter(essay => essay.id !== id));
  }
  const { group, source, question } = findItem(draft, id);
  if (source) {
    return letterSources(mapGroup(draft, group.section.id, ({ section }) =>
      ({ section: { ...section, sources: section.sources.filter(item => item.id !== id) } })));
  }
  if (question) {
    return changeParts(draft, group.section.id, parts => parts.flatMap(part => {
      if (!rowsOf(part).some(row => row.id === id)) return [part];
      const lead = part.lead?.id === id ? null : part.lead;
      const subs = part.subs.filter(row => row.id !== id);
      // A lone (i) goes back to being the whole question.
      if (!lead && subs.length === 1) return [{ lead: { ...subs[0], sub: "" }, subs: [] }];
      return lead || subs.length ? [{ lead, subs }] : [];
    }));
  }
  return letterSources(numberGroups(withGroups(draft, paperGroups(draft).filter(item => item.section.id !== id))));
}

/** Moves an item one place. Returns the same draft when it cannot go further. */
export function moveItem(draft, { sectionId, id }, delta) {
  const shifted = list => {
    const from = list.findIndex(item => item.id === id);
    return from + delta < 0 || from + delta >= list.length ? null : swapped(list, from, from + delta);
  };
  if (sectionId === "essays") {
    const essays = shifted(essayList(draft));
    return essays ? withEssays(draft, essays) : draft;
  }
  const found = findItem(draft, id);
  if (!found) return draft;
  const { group, index, source, question } = found;
  if (source) {
    const sources = shifted(group.section.sources);
    return sources ? letterSources(mapGroup(draft, group.section.id, ({ section }) => ({ section: { ...section, sources } })))
      : draft;
  }
  if (question) {
    const parts = toParts(group.questions);
    const at = partIndex(parts, id);
    const subs = parts[at].subs.some(row => row.id === id) && parts[at].subs.length > 1 ? shifted(parts[at].subs) : undefined;
    if (subs === null || (subs === undefined && !parts[at + delta])) return draft;
    return changeParts(draft, group.section.id, () => subs
      ? parts.map((part, i) => i === at ? { ...part, subs } : part) : swapped(parts, at, at + delta));
  }
  const groups = paperGroups(draft);
  if (!groups[index + delta]) return draft;
  return letterSources(numberGroups(withGroups(draft, swapped(groups, index, index + delta))));
}
