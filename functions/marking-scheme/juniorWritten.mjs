import { alphabeticLabel } from "./juniorLabels.mjs";

const writtenInstructions = {
  chronology: "Arrange the events in chronological order, from earliest to latest. Write the letters in order on the answer sheet. Marks are awarded only if the entire sequence is correct.",
  blanks: "Write the most suitable answer for each lettered blank in the corresponding space on the answer sheet."
};

export function writtenInstruction(type, count) {
  if (type !== "short") return writtenInstructions[type];
  return `Answer the following ${count === 1 ? "question" : "questions"} in complete sentences.`;
}

export function writtenMarksLabel(value) {
  const input = value.replace(/\s+/g, " ").trim().replace(/^\((.*)\)$/, "$1").trim();
  if (!input) return "";
  const count = input.match(/^(\d+)(?:\s+marks?)?$/i)?.[1];
  return count ? `(${count} ${Number(count) === 1 ? "mark" : "marks"})` : `(${input})`;
}

export function blankStatements(items) {
  let index = 0;
  return items.map(({ statement }) => statement.split("[blank]").flatMap((text, i) =>
    i ? [{ label: alphabeticLabel(index++) }, { text }] : [{ text }]));
}
