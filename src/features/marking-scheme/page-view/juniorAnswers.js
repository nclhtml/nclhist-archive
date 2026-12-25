import { hintLines, inkText, joinHint } from "../../../../functions/marking-scheme/juniorAnswerSheet.mjs";
import { matchingLayout } from "../../../../functions/marking-scheme/juniorMatching.mjs";
import { juniorAnswerSheet, letter, numberedMatchingItems } from "../juniorSections.js";
import { findPath, patchItem } from "./juniorEdits.js";

/** The second pane of the S1-S3 page view: the answer sheet, or the marking scheme drawn on the same layout. */
export const ANSWERS = "answers";
export const MARKS = "junior-scheme";

/** The answer sheet or marking scheme as one list in print order. */
export function answerFlow(draft, pane = ANSWERS) {
  const blocks = juniorAnswerSheet(draft, { scheme: pane === MARKS });
  const flow = [{ key: "as-cover", type: "as-cover", sectionId: "cover", id: "cover", pane }];
  for (const block of blocks) {
    const add = (type, id, extra) =>
      flow.push({ key: `${type}-${id}`, type, sectionId: block.sectionId, id, pane, block, ...extra });
    add("as-block", block.sectionId, { keepNext: block.kind === "lines" });
    if (block.kind !== "lines") continue;
    block.groups.forEach((group, g) => {
      if (group.title) add("as-group", group.id, { group, first: g === 0, keepNext: true });
      group.items.forEach((entry, i) => add("as-lines", entry.id, { entry, first: i === 0 }));
    });
  }
  flow.push({ key: "as-end", type: "as-end", sectionId: null, id: "as-end", pane, static: true });
  return flow;
}

/** The answer space of an item, or null when it has none of its own. */
export function findAnswerEntry(blocks, id) {
  for (const block of blocks) {
    for (const group of block.groups ?? []) {
      const entry = group.items.find(item => item.id === id);
      if (entry) return { block, group, entry };
    }
  }
  return null;
}

/** The answer-sheet item to show beside a part of the question paper. */
export function answerTarget(draft, flow, id) {
  if (flow.some(item => item.id === id && !item.static)) return id;
  const section = draft.sections.find(item => item.id === id || findPath(item, id).length);
  if (!section) return null;
  const path = findPath(section, id);
  if (section.type === "dbq" && path.length) {
    const question = path.find(step => step.key === "questions")?.item;
    if (question) return question.subquestions[0]?.id ?? question.id;
    return path[0].item.id;
  }
  return flow.find(item => item.type === "as-block" && (item.block.sectionIds ?? [item.sectionId]).includes(section.id))?.id
    ?? null;
}

/** The footer of the answer sheet or marking scheme: the question paper's, ending in AS or MS. */
export const answerFooter = (footer, pane = ANSWERS) => footer.replace(/QP$/, pane === MARKS ? "MS" : "AS");

/** Saves one marking scheme box, sequence slot or line. Lines left as null keep following the answer sheet. */
export function setSchemeAnswer(draft, sectionId, ownerId, slot, value) {
  return patchItem(draft, sectionId, ownerId, item => {
    const list = Array.from({ length: Math.max(slot + 1, item.schemeAnswers?.length ?? 0) },
      (_, i) => item.schemeAnswers?.[i] ?? null);
    list[slot] = value;
    while (list.length && (list.at(-1) === null || list.at(-1) === "")) list.pop();
    return { schemeAnswers: list.length ? list : undefined };
  });
}

/**
 * The marking scheme's own number of lines in an answer space, which may be more or fewer than the answer
 * sheet's. Wording in lines that are removed is removed too. The answer sheet's number is not saved.
 */
export function setSchemeRows(draft, sectionId, entry, rows) {
  return patchItem(draft, sectionId, entry.id, item => {
    const list = (item.schemeAnswers ?? []).slice(0, rows).map(value => value ?? null);
    while (list.length && (list.at(-1) === null || list.at(-1) === "")) list.pop();
    return { schemeAnswers: list.length ? list : undefined, schemeRows: rows === entry.sheetRows ? undefined : rows };
  });
}

const SCHEME_LISTS = ["questions", "matching", "items", "answers", "written", "dbqSets", "subquestions"];

function withoutScheme(node) {
  const { schemeAnswers, schemeRows, ...rest } = node;
  let changed = schemeAnswers !== undefined || schemeRows !== undefined;
  for (const key of SCHEME_LISTS) {
    if (!Array.isArray(rest[key])) continue;
    const list = rest[key].map(withoutScheme);
    if (list.some((item, i) => item !== rest[key][i])) {
      rest[key] = list;
      changed = true;
    }
  }
  return changed ? rest : node;
}

/** The paper with every marking scheme answer and line count removed. The answer sheet is kept. */
export const clearScheme = draft => ({ ...draft, sections: draft.sections.map(withoutScheme) });

export const hasScheme = draft => clearScheme(draft).sections.some((section, i) => section !== draft.sections[i]);

const hintPatch = (entry, change) => ({ answerHint: joinHint(change(entry.hints.slice())) || undefined });

/** The answer sheet's guidance: one line of wording per ruled line. */
export const setHintLine = (draft, sectionId, entry, row, text) =>
  patchItem(draft, sectionId, entry.id, hintPatch(entry, lines => { lines[row] = text; return lines; }));

/** Enter in a line of guidance: the rest of the line moves down. */
export const splitHintLine = (draft, sectionId, entry, row, before, after) =>
  patchItem(draft, sectionId, entry.id, hintPatch(entry, lines => {
    lines.splice(row, 1, before, after);
    return lines;
  }));

/** Backspace at the start of a line of guidance joins it to the line above. */
export const joinHintLine = (draft, sectionId, entry, row) =>
  patchItem(draft, sectionId, entry.id, hintPatch(entry, lines => {
    lines.splice(row - 1, 2, lines[row - 1] + lines[row]);
    return lines;
  }));

export const hintCount = entry => hintLines(joinHint(entry.hints)).length;

const answerLetters = value => new Set((inkText(value).toUpperCase().match(/\b[A-Z]\b/g) ?? []));

/**
 * Where the marking scheme's letters point on the question paper, for checking answers: options maps a
 * multiple-choice question to its chosen letters, and choices maps a lettered matching item to the positions
 * (from 0, in the section) of the numbered items whose answer it is.
 */
export function answerKey(draft) {
  const options = new Map();
  const choices = new Map();
  for (const section of draft.sections) {
    if (section.type === "mc") {
      for (const question of section.questions) {
        const letters = answerLetters(question.schemeAnswers?.[0]);
        if (letters.size) options.set(question.id, letters);
      }
    }
    if (!section.matching?.length) continue;
    const layout = matchingLayout(section.matching);
    const sets = [];
    section.matching.forEach((block, i) => {
      if (layout[i].first || !sets.length) sets.push([]);
      sets.at(-1).push(block);
    });
    const numbers = new Map(numberedMatchingItems(section.matching).map((item, i) => [item.id, i]));
    const letteredItems = block => block.kind === "columns" ? block.answers
      : block.kind === "table" && block.labels === "letters" ? block.items : [];
    for (const set of sets) {
      const lettered = set.flatMap(block => letteredItems(block).map((item, i) => ({ item, label: letter(i) })));
      for (const item of numberedMatchingItems(set)) {
        for (const chosen of answerLetters(item.schemeAnswers?.[0])) {
          for (const match of lettered.filter(entry => entry.label === chosen)) {
            choices.set(match.item.id, [...(choices.get(match.item.id) ?? []), numbers.get(item.id)]);
          }
        }
      }
    }
  }
  return { options, choices };
}
