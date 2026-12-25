import { dbqSectionInstruction } from "../../../functions/marking-scheme/juniorDbq.mjs";
import { writtenInstruction } from "../../../functions/marking-scheme/juniorWritten.mjs";
import { answerSheetLayout } from "../../../functions/marking-scheme/juniorAnswerSheet.mjs";
import {
  JUNIOR_SECTION_TYPES, juniorExamDuration, juniorQuestionCount
} from "./markingSchemeModel.js";

export const CUSTOM_TITLE = "custom";

export const letter = index => String.fromCharCode(65 + index);
export const isWritten = item => ["chronology", "blanks", "short"].includes(item.type);
export const canUseMcSheet = item => item.type !== "dbq" && !isWritten(item);
export const usesMcSheet = item => canUseMcSheet(item) && item.onMcSheet;
export const isOutline = item => item.type !== "mc" && !item.matching?.length &&
  !item.written?.length && !item.dbqSets?.length;
export const sectionTitle = item => item.title || JUNIOR_SECTION_TYPES[item.type];
export const juniorTitle = draft =>
  draft.titleChoice === CUSTOM_TITLE ? draft.customTitle : draft.titleChoice;

/** Printed when the section has no instruction of its own. */
export function automaticInstruction(item) {
  if (item.type === "mc") return "Select the correct answer and write it on the answer sheet.";
  if (isOutline(item)) return "";
  if (item.type === "dbq") return dbqSectionInstruction("", item.dbqSets.length);
  return isWritten(item) ? writtenInstruction(item.type, item.written.length) : "";
}

export function sectionInstruction(item) {
  if (item.type === "dbq" && !isOutline(item)) return dbqSectionInstruction(item.instruction, item.dbqSets.length);
  return item.instruction || "";
}

/** Null means an earlier section's question count is not known yet. */
export function firstQuestionNumber({ sections, useMcSheet }, index) {
  if (!useMcSheet || !usesMcSheet(sections[index])) return 1;
  let number = 1;
  for (const previous of sections.slice(0, index)) {
    if (!usesMcSheet(previous)) continue;
    const count = juniorQuestionCount(previous);
    if (!Number.isInteger(count) || count < 1 || count > 100) return null;
    number += count;
  }
  return number;
}

/** The numbered items of a matching section, which take the question numbers. */
export const numberedMatchingItems = blocks => (blocks ?? []).flatMap(block =>
  block.kind === "columns" || (block.kind === "table" && block.labels === "numbers") ? block.items : []);

/**
 * The answer sheet's blocks for a draft, laid out the same way as the Word answer sheet.
 * With { scheme: true }, the marking scheme's.
 */
export function juniorAnswerSheet(draft, options) {
  return answerSheetLayout(draft.sections.map((item, index) => {
    const outline = isOutline(item);
    const count = juniorQuestionCount(item);
    return {
      id: item.id,
      letter: letter(index),
      title: sectionTitle(item),
      marks: item.marks,
      type: outline ? "outline" : item.type,
      onMcSheet: Boolean(draft.useMcSheet && usesMcSheet(item)),
      first: firstQuestionNumber(draft, index),
      count: Number.isInteger(count) && count > 0 ? count : 0,
      owners: outline ? [] : item.type === "mc" ? item.questions : numberedMatchingItems(item.matching),
      schemeAnswers: item.schemeAnswers,
      written: outline ? [] : item.written ?? [],
      dbqSets: outline ? [] : item.dbqSets ?? []
    };
  }), options);
}

export function setJuniorForm(draft, form) {
  return {
    ...draft,
    cover: { ...draft.cover, form },
    duration: juniorExamDuration(form, draft.titleChoice)
  };
}

export function setJuniorTitle(draft, titleChoice) {
  return { ...draft, titleChoice, duration: juniorExamDuration(draft.cover.form, titleChoice) };
}

export function juniorExportRequest(draft, action = "exportJuniorExam") {
  const minutes = Number(draft.duration);
  return {
    action,
    ...(draft.printStyle === "uniformTest" ? { printStyle: draft.printStyle } : {}),
    cover: {
      ...draft.cover,
      termEn: juniorTitle(draft),
      durationHours: String(Math.floor(minutes / 60)),
      durationMinutes: String(minutes % 60)
    },
    useMcSheet: draft.useMcSheet,
    sections: draft.sections.map(item => ({
      title: item.title,
      instruction: sectionInstruction(item),
      pageBreakBefore: Boolean(item.pageBreakBefore),
      marks: item.marks,
      type: isOutline(item) ? "outline" : item.type,
      onMcSheet: usesMcSheet(item),
      ...(item.schemeAnswers ? { schemeAnswers: item.schemeAnswers } : {}),
      ...(item.type === "mc"
        ? { questions: item.questions }
        : item.matching?.length ? { matching: item.matching }
          : item.written?.length ? { written: item.written }
            : item.dbqSets?.length ? { dbqSets: item.dbqSets } : { questionCount: item.questionCount })
    }))
  };
}
