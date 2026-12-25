import { dbqQuestionLabel } from "../../../../functions/marking-scheme/juniorDbq.mjs";
import { matchingLayout } from "../../../../functions/marking-scheme/juniorMatching.mjs";
import {
  insertMatchingBlock, makeDbqPrompt, makeDbqQuestion, makeDbqSet, makeDbqSource, makeJuniorQuestion,
  makeJuniorSection, makeMatchingBlock, makeMatchingItem, makeQuestionSource, makeWrittenItem,
  removeJuniorQuestion, removeMatchingBlock
} from "../markingSchemeModel.js";

const LISTS = ["questions", "matching", "items", "answers", "written", "dbqSets", "sources", "subquestions"];
// Lists the saved-document format requires to keep at least one entry.
const NEVER_EMPTY = ["questions", "items", "answers", "sources"];

const apply = (item, patch) => ({ ...item, ...(typeof patch === "function" ? patch(item) : patch) });

export function updateSection(draft, sectionId, patch) {
  return {
    ...draft,
    sections: draft.sections.map(section => section.id === sectionId ? apply(section, patch) : section)
  };
}

function patchTree(node, id, patch) {
  if (node.id === id) return apply(node, patch);
  for (const key of LISTS) {
    if (!Array.isArray(node[key])) continue;
    const next = node[key].map(child => patchTree(child, id, patch));
    if (next.some((child, i) => child !== node[key][i])) return { ...node, [key]: next };
  }
  return node;
}

export function patchItem(draft, sectionId, id, patch) {
  return {
    ...draft,
    sections: draft.sections.map(section => section.id === sectionId ? patchTree(section, id, patch) : section)
  };
}

/** Outermost first: [{ item, key, list, index }]. Empty when id is the section itself or is gone. */
export function findPath(node, id) {
  for (const key of LISTS) {
    const list = node?.[key];
    if (!Array.isArray(list)) continue;
    for (const [index, item] of list.entries()) {
      const step = { item, key, list, index };
      if (item.id === id) return [step];
      const inner = findPath(item, id);
      if (inner.length) return [step, ...inner];
    }
  }
  return [];
}

export const findSection = (draft, id) => draft.sections.find(section => section.id === id);

export function canRemove({ key, list }) {
  return !NEVER_EMPTY.includes(key) || list.length > 1;
}

export function removeItem(draft, sectionId, id) {
  const section = findSection(draft, sectionId);
  const path = findPath(section, id);
  const step = path.at(-1);
  if (!step || !canRemove(step)) return draft;
  const { key, list } = step;
  const next = key === "matching" ? removeMatchingBlock(list, id)
    : section.type === "mc" ? removeJuniorQuestion(list, id)
      : list.filter(item => item.id !== id);
  return patchItem(draft, sectionId, path.at(-2)?.item.id ?? sectionId, { [key]: next });
}

export function removeSection(draft, id) {
  return draft.sections.length === 1 ? draft
    : { ...draft, sections: draft.sections.filter(section => section.id !== id) };
}

export const replaceAt = (list, index, value) => list.map((item, i) => i === index ? value : item);

const splice = (list, index, item) => [...list.slice(0, index), item, ...list.slice(index)];

const FIRST_ITEM = {
  matching: "match-columns", chronology: "written", blanks: "written", short: "written", dbq: "dbq-set"
};
const WRITTEN_NAMES = { chronology: "Sequence", blanks: "Statement", short: "Question" };
const WRITTEN_FIELDS = { chronology: "topic", blanks: "statement", short: "prompt" };

/** Adds a section after the current one, with its first item ready to type in. */
/** Insert kind for a new section of a type: NEW_SECTION + type. */
export const NEW_SECTION = "section:";

export function insertSection(draft, afterId, type) {
  if (draft.sections.length >= 26) return null;
  const section = makeJuniorSection(type);
  const after = draft.sections.findIndex(item => item.id === afterId);
  const next = { ...draft, sections: splice(draft.sections, after < 0 ? draft.sections.length : after + 1, section) };
  const first = FIRST_ITEM[type] && insertItem(next, section.id, null, FIRST_ITEM[type]);
  if (first) return first;
  return {
    draft: next,
    sectionId: section.id,
    ...(type === "mc" ? { id: section.questions[0].id, field: "line0" } : { id: section.id, field: "title" })
  };
}

const NO_SET = "Add a DBQ set first";

/** Where Insert puts something when nothing suitable is selected: the last set, question or table. */
function targetPath(section, selectedId, kind) {
  const path = findPath(section, selectedId);
  const at = key => path.find(step => step.key === key)?.item;
  let target;
  if (["dbq-question", "dbq-source", "dbq-sub"].includes(kind)) {
    const set = at("dbqSets") ?? section.dbqSets?.at(-1);
    if (kind === "dbq-sub") target = !at("questions") && set?.questions.at(-1);
    else target = !at("dbqSets") && set;
  } else if (kind === "match-item" && !at("items") && !at("answers")) {
    const block = at("matching") ?? section.matching?.findLast(item => item.items);
    target = block?.items?.at(-1);
  }
  return target ? findPath(section, target.id) : path;
}

/** What Insert offers at the current place in the paper. */
export function insertOptions(section, selectedId) {
  if (!section) return [];
  const path = findPath(section, selectedId);
  const within = (steps, key) => steps.find(step => step.key === key);
  const at = key => within(path, key);
  const count = key => section[key]?.length ?? 0;

  if (section.type === "mc") {
    const question = at("questions")?.item;
    return [
      { kind: "mc-question", label: "Question", disabled: count("questions") >= 100 },
      { kind: "mc-statement", label: "Statement (i), (ii)…", disabled: !question, hint: "Click a question first" },
      { kind: "mc-extract", label: "Extract above this question", disabled: !question, hint: "Click a question first" },
      { kind: "photo", label: "Photo space above this question", disabled: !question, hint: "Click a question first" }
    ];
  }
  if (section.type === "matching") {
    const full = count("matching") >= 40;
    const items = targetPath(section, selectedId, "match-item");
    const list = within(items, "answers") ?? within(items, "items");
    const limit = list?.key === "answers" || within(items, "matching")?.item.labels === "letters" ? 26 : 100;
    return [
      { kind: "match-columns", label: "Two columns to match", disabled: full },
      { kind: "match-table", label: "Table", disabled: full },
      { kind: "match-figure", label: "Figure or map space", disabled: full },
      { kind: "match-item", label: at("matching") ? "Item in this table" : "Item in the last table",
        disabled: !list || list.list.length >= limit, hint: "Add two columns or a table first" },
      { kind: "photo", label: "Photo space in this item", disabled: !at("answers") && !at("items"),
        hint: "Click an item in a table first" }
    ];
  }
  if (WRITTEN_NAMES[section.type]) {
    return [
      { kind: "written", label: WRITTEN_NAMES[section.type], disabled: count("written") >= 100 },
      ...(section.type === "blanks"
        ? [{ kind: "blank", label: "Lettered blank", disabled: !at("written"), hint: "Click inside a statement first" }]
        : [])
    ];
  }
  if (section.type === "dbq") {
    const step = within(targetPath(section, selectedId, "dbq-question"), "dbqSets");
    const set = step?.item;
    const question = within(targetPath(section, selectedId, "dbq-sub"), "questions");
    const place = set && section.dbqSets.length > 1 ? ` in set ${step.index + 1}` : "";
    return [
      { kind: "dbq-question", label: `Question${place}`, disabled: !set || set.questions.length >= 26, hint: NO_SET },
      { kind: "dbq-sub", label: `Sub-question (i), (ii)…${question ? ` in ${dbqQuestionLabel(question.index)}` : ""}`,
        disabled: !question || question.item.subquestions.length >= 26, hint: NO_SET },
      { kind: "dbq-source", label: `Second source${place}`, disabled: !set || set.sources.length >= 2,
        hint: set ? "A set has at most two sources" : NO_SET },
      { kind: "photo", label: "Photo space in this source", disabled: !at("sources"), hint: "Click a source first" },
      { kind: "dbq-set", label: "New DBQ set", disabled: count("dbqSets") >= 26 }
    ];
  }
  return [];
}

/** Returns the new draft and the place to start typing, or null if nothing can be added. */
export function insertItem(draft, sectionId, selectedId, kind) {
  const section = findSection(draft, sectionId);
  if (!section) return null;
  const path = targetPath(section, selectedId, kind);
  const at = key => path.find(step => step.key === key);
  const result = (next, id, field) => ({ draft: next, sectionId, id, field });
  const add = (parentId, key, list, index, item, field) =>
    result(patchItem(draft, sectionId, parentId, { [key]: splice(list, index, item) }), item.id, field);
  const after = (key, list) => at(key) ? at(key).index + 1 : list.length;

  switch (kind) {
    case "mc-question": {
      const item = makeJuniorQuestion();
      const index = after("questions", section.questions);
      const questions = section.questions.map((question, i) =>
        // Adding inside a group that shares a source keeps the group together.
        question.source && i < index && index < i + question.source.span
          ? { ...question, source: { ...question.source, span: question.source.span + 1 } }
          : question);
      return result(updateSection(draft, sectionId, { questions: splice(questions, index, item) }), item.id, "line0");
    }
    case "mc-statement": {
      const question = at("questions")?.item;
      if (!question) return null;
      const prompt = `${question.prompt}\n`;
      return result(patchItem(draft, sectionId, question.id, { prompt }), question.id,
        `line${prompt.split(/\r\n|\r|\n/).length - 1}`);
    }
    case "mc-extract": {
      const question = at("questions")?.item;
      if (!question) return null;
      return result(question.source ? draft
        : patchItem(draft, sectionId, question.id, { source: makeQuestionSource() }), question.id, "source.extract");
    }
    case "photo": {
      const step = path.at(-1);
      if (!step) return null;
      const photo = { photoPlaceholder: true };
      if (section.type === "mc") {
        return result(patchItem(draft, sectionId, step.item.id, ({ source }) => ({
          source: { ...(source ?? makeQuestionSource()), ...photo }
        })), step.item.id, "source.instruction");
      }
      if (section.type === "dbq" ? step.key !== "sources" : !["items", "answers"].includes(step.key)) return null;
      return result(patchItem(draft, sectionId, step.item.id, photo), step.item.id,
        section.type === "dbq" ? "description" : "text");
    }
    case "match-item": {
      const step = at("answers") ?? at("items");
      if (!step) return null;
      return add(path.at(-2).item.id, step.key, step.list, step.index + 1, makeMatchingItem(), "text");
    }
    case "match-columns":
    case "match-table":
    case "match-figure": {
      const list = section.matching ?? [];
      const layout = matchingLayout(list);
      const set = at("matching") && layout[at("matching").index].set;
      const end = set ? layout.findLastIndex(entry => entry.set === set) + 1 : list.length;
      const block = makeMatchingBlock(kind.slice("match-".length));
      return result(updateSection(draft, sectionId, { matching: insertMatchingBlock(list, block, end) }),
        block.items?.[0].id ?? block.id, block.items ? "text" : "title");
    }
    case "written": {
      const list = section.written ?? [];
      return add(sectionId, "written", list, after("written", list), makeWrittenItem(section.type),
        WRITTEN_FIELDS[section.type]);
    }
    case "dbq-set": {
      const list = section.dbqSets ?? [];
      const set = makeDbqSet();
      return {
        ...add(sectionId, "dbqSets", list, after("dbqSets", list), set),
        id: set.sources[0].id, field: "description"
      };
    }
    case "dbq-source": {
      const set = at("dbqSets")?.item;
      return set && set.sources.length < 2
        ? add(set.id, "sources", set.sources, set.sources.length, makeDbqSource(), "description") : null;
    }
    case "dbq-question": {
      const set = at("dbqSets")?.item;
      return set ? add(set.id, "questions", set.questions, after("questions", set.questions), makeDbqQuestion(), "prompt")
        : null;
    }
    case "dbq-sub": {
      const question = at("questions")?.item;
      return question
        ? add(question.id, "subquestions", question.subquestions, after("subquestions", question.subquestions),
          makeDbqPrompt(), "prompt")
        : null;
    }
    default:
      return null;
  }
}
