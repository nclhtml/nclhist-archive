import {
  automaticPresetKey, getPresetLevels, makeAnswer, makeAnswerGroup, makeLevel, showExamplesForBlock
} from "../markingSchemeModel.js";
import { essayDraftKey } from "../markingSchemeModel.js";
import { dbqLimit, essayList, hasEssayPart, localField, paperGroups, patchDraft } from "./seniorEdits.js";

/*
 * Marking-scheme editing on the page. Each question has one scheme: its level descriptors,
 * then answer groups (an optional heading and its answers).
 *
 * Fields on the page are named:
 *   ms-question, ms-llabel.<level>, ms-ldesc.<level>, ms-lmarks.<level>,
 *   ms-head.<group>, ms-ans.<group>.<answer>, ms-clue.<group>.<answer>
 */
export const SCHEME = "scheme";

export function parseField(field = "") {
  const [kind, first, second] = field.split(".");
  return { kind, level: kind?.startsWith("ms-l") ? first : null, group: kind?.startsWith("ms-l") ? null : first ?? null, answer: second ?? null };
}

const fieldsOf = language => ({
  question: localField("question", language),
  description: localField("description", language),
  heading: localField("heading", language),
  text: language === "zh" ? "textZh" : "text",
  clues: language === "zh" ? "cluesZh" : "clues"
});

const replace = (list, id, change) => list.map(item => item.id === id ? { ...item, ...change(item) } : item);
const inserted = (list, index, item) => [...list.slice(0, index), item, ...list.slice(index)];

/** Changes one question's scheme. change(block) returns the fields to change. */
export const changeBlock = (draft, blockId, change) => patchDraft(draft, { id: blockId }, change);

/** Saves the wording typed into one scheme field, in the language being edited. */
export function setSchemeText(draft, blockId, field, language, text) {
  const names = fieldsOf(language);
  const { kind, level, group, answer } = parseField(field);
  return changeBlock(draft, blockId, block => {
    switch (kind) {
      case "ms-question": return { [names.question]: text };
      // Editing a descriptor makes the levels the teacher's own.
      case "ms-llabel": return { presetMode: "custom", levels: replace(block.levels, level, () => ({ label: text })) };
      case "ms-ldesc": return { presetMode: "custom", levels: replace(block.levels, level, () => ({ [names.description]: text })) };
      case "ms-lmarks": return { presetMode: "custom", levels: replace(block.levels, level, () => ({ marks: text })) };
      case "ms-head": return { answerGroups: replace(block.answerGroups, group, () => ({ [names.heading]: text })) };
      case "ms-ans":
      case "ms-clue": return {
        answerGroups: replace(block.answerGroups, group, item => ({
          answers: replace(item.answers, answer, () => ({ [kind === "ms-ans" ? names.text : names.clues]: text }))
        }))
      };
      default: return {};
    }
  });
}

export const answerField = (groupId, answerId) => `ms-ans.${groupId}.${answerId}`;

/** Where to start typing a question's answers: its first answer, or a new one. */
export function firstAnswerPlace(draft, blockId) {
  const block = draft.blocks.find(item => item.id === blockId);
  const group = block.answerGroups[0];
  if (group?.answers[0]) return { draft, field: answerField(group.id, group.answers[0].id) };
  const created = group ? null : makeAnswerGroup();
  const answer = makeAnswer();
  const next = changeBlock(draft, blockId, current => ({
    answerGroups: created ? [{ ...created, answers: [answer] }]
      : replace(current.answerGroups, group.id, item => ({ answers: [...item.answers, answer] }))
  }));
  return { draft: next, field: answerField((created ?? group).id, answer.id) };
}

/** Enter in an answer: the words after the caret start a new answer below it. */
export function splitAnswer(draft, blockId, groupId, answerId, language, before, after) {
  const { text } = fieldsOf(language);
  const answer = { ...makeAnswer(), [text]: after };
  const next = changeBlock(draft, blockId, block => ({
    answerGroups: replace(block.answerGroups, groupId, group => {
      const at = group.answers.findIndex(item => item.id === answerId);
      const answers = group.answers.map(item => item.id === answerId ? { ...item, [text]: before } : item);
      return { answers: inserted(answers, at + 1, answer) };
    })
  }));
  return { draft: next, field: answerField(groupId, answer.id) };
}

/**
 * Backspace at the start of an answer joins it to the answer above, as Word joins paragraphs.
 * An answer with supporting details is not joined, so its details are not lost.
 */
export function joinAnswer(draft, blockId, groupId, answerId, language) {
  const { text, clues } = fieldsOf(language);
  const block = draft.blocks.find(item => item.id === blockId);
  const group = block.answerGroups.find(item => item.id === groupId);
  const at = group.answers.findIndex(item => item.id === answerId);
  const above = group.answers[at - 1];
  const answer = group.answers[at];
  const others = language === "zh" ? ["text", "clues"] : ["textZh", "cluesZh"];
  if (!above || answer[clues]?.trim() || others.some(key => answer[key]?.trim())) return null;
  const caret = (above[text] ?? "").length;
  const next = changeBlock(draft, blockId, current => ({
    answerGroups: replace(current.answerGroups, groupId, item => ({
      answers: item.answers.filter(entry => entry.id !== answerId)
        .map(entry => entry.id === above.id ? { ...entry, [text]: (entry[text] ?? "") + (answer[text] ?? "") } : entry)
    }))
  }));
  return { draft: next, field: answerField(groupId, above.id), caret };
}

export function schemeInsertOptions(block, field) {
  const { level, group } = parseField(field);
  const inGroup = group && block.answerGroups.some(item => item.id === group);
  return [
    { kind: "ms-answer", label: inGroup ? "Answer in this group" : "Answer", disabled: false },
    { kind: "ms-group", label: "Heading with answers", disabled: block.answerGroups.length >= 60 },
    { kind: "ms-level", label: level ? "Level descriptor below this one" : "Level descriptor", disabled: block.levels.length >= 60 }
  ];
}

/** Adds an answer, an answer group or a level next to the place being edited. */
export function insertSchemeItem(draft, blockId, field, kind) {
  const block = draft.blocks.find(item => item.id === blockId);
  const { level, group, answer } = parseField(field);
  const groupAt = block.answerGroups.findIndex(item => item.id === group);

  if (kind === "ms-level") {
    const created = makeLevel();
    const at = block.levels.findIndex(item => item.id === level);
    return {
      draft: changeBlock(draft, blockId, current => ({
        presetMode: "custom", levels: inserted(current.levels, at < 0 ? current.levels.length : at + 1, created)
      })),
      field: `ms-llabel.${created.id}`
    };
  }
  if (kind === "ms-group" || !block.answerGroups.length) {
    const created = makeAnswerGroup();
    return {
      draft: changeBlock(draft, blockId, current => ({
        answerGroups: inserted(current.answerGroups, groupAt < 0 ? current.answerGroups.length : groupAt + 1, created)
      })),
      field: `ms-head.${created.id}`
    };
  }
  const target = block.answerGroups[groupAt < 0 ? block.answerGroups.length - 1 : groupAt];
  const created = makeAnswer();
  const at = target.answers.findIndex(item => item.id === answer);
  return {
    draft: changeBlock(draft, blockId, current => ({
      answerGroups: replace(current.answerGroups, target.id, item => ({
        answers: inserted(item.answers, at < 0 ? item.answers.length : at + 1, created)
      }))
    })),
    field: answerField(target.id, created.id)
  };
}

/** What a delete button in the settings removes, or null when nothing in the scheme is selected. */
export function schemePart(block, field) {
  const { kind, level, group, answer } = parseField(field);
  if (level && block.levels.some(item => item.id === level)) return { type: "level", id: level };
  const found = block.answerGroups.find(item => item.id === group);
  if (!found) return null;
  if (answer && kind !== "ms-head" && found.answers.some(item => item.id === answer)) {
    return { type: "answer", id: answer, group: group };
  }
  return { type: "group", id: group };
}

export function removeSchemePart(draft, blockId, part) {
  return changeBlock(draft, blockId, block => part.type === "level"
    ? { presetMode: "custom", levels: block.levels.filter(item => item.id !== part.id) }
    : part.type === "group" ? { answerGroups: block.answerGroups.filter(item => item.id !== part.id) }
      : { answerGroups: replace(block.answerGroups, part.group, item => ({ answers: item.answers.filter(entry => entry.id !== part.id) })) });
}

/** Same choices as the descriptor preset in the forms. Replaces the levels in both languages. */
export function setPreset(draft, blockId, mode) {
  return changeBlock(draft, blockId, block => ({
    presetMode: mode,
    levels: mode === "none" ? [] : getPresetLevels(mode === "auto" ? automaticPresetKey(block.marks) : mode)
  }));
}

export const hasAnswers = block => block.answerGroups.some(group =>
  group.answers.some(answer => answer.text?.trim() || answer.textZh?.trim()));

/*
 * Essay marking schemes: eight rubric bands and optional suggested points, saved per essay and language.
 * Fields: es-crit.<band>, es-point.<point>, es-head.<point>
 */
export const BANDS = [
  ["A", "23–25"], ["B", "20–22"], ["C", "17–19"], ["D", "14–16"],
  ["E", "11–13"], ["E/F", "9–10"], ["F", "5–8"], ["U", "0–4"]
];
export const MAX_POINTS = 40;
const emptyEssayScheme = () => ({ criteria: BANDS.map(() => ""), points: [] });

export function essayScheme(draft, essayId, language) {
  const essay = essayList(draft).find(item => item.id === essayId);
  return draft.essaySchemes?.[essayDraftKey(essay, language)] ?? emptyEssayScheme();
}

export function changeEssayScheme(draft, essayId, language, change) {
  const essay = essayList(draft).find(item => item.id === essayId);
  const key = essayDraftKey(essay, language);
  const current = draft.essaySchemes?.[key] ?? emptyEssayScheme();
  return { ...draft, essaySchemes: { ...draft.essaySchemes, [key]: { ...current, ...change(current) } } };
}

const fieldNumber = field => Number(field?.split(".")[1]);

export function setEssaySchemeText(draft, essayId, field, language, text) {
  const [kind] = field.split(".");
  const at = fieldNumber(field);
  return changeEssayScheme(draft, essayId, language, scheme => kind === "es-crit"
    ? { criteria: scheme.criteria.map((value, i) => i === at ? text : value) }
    : { points: scheme.points.map((point, i) => i !== at ? point
      : kind === "es-head" ? { text: point.text, heading: text } : { text, ...(point.heading ? { heading: point.heading } : {}) }) });
}

/** Adds a suggested point after the one being edited. Returns the field to type in. */
export function insertEssayPoint(draft, essayId, field, language, text = "") {
  const { points } = essayScheme(draft, essayId, language);
  if (points.length >= MAX_POINTS) return null;
  const after = field?.startsWith("es-") && !field.startsWith("es-crit") ? fieldNumber(field) + 1 : points.length;
  return {
    draft: changeEssayScheme(draft, essayId, language, scheme =>
      ({ points: inserted(scheme.points, after, { text }) })),
    field: `es-point.${after}`
  };
}

/** Enter in a point: the words after the caret start the next point. */
export function splitEssayPoint(draft, essayId, index, language, before, after) {
  const next = setEssaySchemeText(draft, essayId, `es-point.${index}`, language, before);
  return insertEssayPoint(next, essayId, `es-point.${index}`, language, after);
}

/** Backspace at the start of a point joins it to the point above. */
export function joinEssayPoint(draft, essayId, index, language) {
  const { points } = essayScheme(draft, essayId, language);
  if (!index || points[index].heading?.trim()) return null;
  const caret = points[index - 1].text.length;
  return {
    draft: changeEssayScheme(draft, essayId, language, scheme => ({
      points: scheme.points.filter((_, i) => i !== index)
        .map((point, i) => i === index - 1 ? { ...point, text: point.text + scheme.points[index].text } : point)
    })),
    field: `es-point.${index - 1}`,
    caret
  };
}

export function removeEssayPoint(draft, essayId, index, language) {
  return changeEssayScheme(draft, essayId, language, scheme => ({ points: scheme.points.filter((_, i) => i !== index) }));
}

export const essaySchemeDone = scheme => scheme.criteria.every(value => value.trim());

/** The marking scheme in print order. Each exam DBQ and each essay starts on a new page, as in Word. */
export function schemeFlow(draft) {
  const flow = [];
  const add = (type, sectionId, id, extra) => flow.push({ key: `${type}-${id}`, type, sectionId, id, pane: SCHEME, ...extra });
  if (draft.exam) add("ms-heading", "cover", "ms-heading", { static: true });
  else if (draft.essays) add("ms-essay-title", "heading", "ms-essay-title", { static: true });
  if (dbqLimit(draft)) {
    paperGroups(draft).forEach(({ section, questions }, position) => questions.forEach((block, index) => add(
      "ms-block", section.id, block.id, { position, breakBefore: Boolean(draft.exam) && position > 0 && index === 0 })));
    if (!flow.some(item => item.type === "ms-block")) add("ms-empty", null, "ms-empty", { static: true });
  }
  if (hasEssayPart(draft)) {
    const combined = draft.exam?.setup === "twoEssay";
    if (draft.exam) add("ms-essays", "essays", "ms-essays", { static: true, keepNext: true, breakBefore: combined });
    essayList(draft).forEach((essay, position) =>
      add("ms-essay", "essays", essay.id, { position, breakBefore: position > 0 }));
  }
  return flow;
}

export { showExamplesForBlock };
