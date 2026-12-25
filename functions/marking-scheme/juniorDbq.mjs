import { alphabeticLabel, romanLabel } from "./juniorLabels.mjs";
import { writtenInstruction, writtenMarksLabel } from "./juniorWritten.mjs";

const STANDARD_INSTRUCTION = /^\s*answer the following questions?(?:\(s\))? in complete sentences\.?\s*$/i;

/** The standard wording follows the number of DBQ sets. Any other wording is kept. */
export function dbqSectionInstruction(instruction, setCount) {
  return instruction?.trim() && !STANDARD_INSTRUCTION.test(instruction)
    ? instruction : writtenInstruction("short", setCount);
}

export function dbqQuestionLabel(index, subIndex) {
  const label = `(${alphabeticLabel(index).toLowerCase()})`;
  if (subIndex === undefined) return label;
  return `${label}(${romanLabel(subIndex)})`;
}

export function dbqPromptRows(question, index) {
  const parts = question.subquestions;
  return [
    ...(!parts.length || question.prompt.trim() || question.marks.trim()
      ? [{ ...question, label: dbqQuestionLabel(index) }] : []),
    ...parts.map((part, i) => ({ ...part, label: dbqQuestionLabel(index, i) }))
  ];
}

export function juniorDbqLayout(sets, uniformTest = false) {
  let nextSource = 0;
  return sets.map(set => {
    const sources = set.sources.map(source => ({ ...source, label: alphabeticLabel(nextSource++) }));
    const sourceList = sources.length === 1 ? `Source ${sources[0].label}`
      : `Sources ${sources.map(source => source.label).join(" and ")}`;
    const questions = set.questions.length === 1 ? "question (a)"
      : `questions (a) to ${dbqQuestionLabel(set.questions.length - 1)}`;
    const marks = writtenMarksLabel(set.marks);
    return {
      set,
      sources,
      instruction: `Study ${sourceList}${uniformTest ? "," : ""} and answer ${questions}.${marks ? ` ${marks}` : ""}`
    };
  });
}
