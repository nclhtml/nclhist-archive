import { alphabeticLabel, romanLabel } from "./juniorLabels.mjs";
import { writtenMarksLabel } from "./juniorWritten.mjs";

/*
 * The S1-S3 answer sheet and marking scheme, worked out from the question paper. The page, the Basic view
 * preview and the Word export all draw this layout, so they always agree.
 *
 * Each section is { id, letter, title, marks, type, onMcSheet, first, count, owners, written, dbqSets,
 * schemeAnswers }, where onMcSheet is whether it is really answered on the MC answer sheet, first is its first
 * question number (null if unknown) and count is its number of numbered questions. owners lists the
 * multiple-choice questions or numbered matching items as { id, schemeAnswers }. type "outline" has no
 * questions yet.
 *
 * Marking scheme answers are saved in schemeAnswers on the item they answer: one entry per box, sequence slot
 * or answer line. On an answer line, null means the line still shows the answer sheet's guidance.
 * Answers are red; {{wording}} is black. schemeRows, when saved, is the marking scheme's own number of lines.
 */

export const MAX_ANSWER_ROWS = 60;
export const SEQUENCE_SLOTS = 3;

/** [one row up to, rows of] for boxes: questions split into 10s, or 12s when there are more than 20. */
const BOXES = { questions: [12, 10], blanks: [5, 4] };
const LONG_LIST = 20;
export const SEQUENCES_PER_ROW = 3;

const marksText = marks => `(${marks || "—"} ${Number(marks) === 1 ? "mark" : "marks"})`;
const sentence = values => values.length < 3 ? values.join(" and ")
  : `${values.slice(0, -1).join(", ")} and ${values.at(-1)}`;

function chunks(list, size) {
  const rows = [];
  for (let i = 0; i < list.length; i += size) rows.push(list.slice(i, i + size));
  return rows;
}

function boxRows(cells, kind) {
  const [single, size] = BOXES[kind];
  if (cells.length <= single) return [cells];
  return chunks(cells, kind === "questions" && cells.length > LONG_LIST ? single : size);
}

/** Black wording in red answers: [{ text, black }]. */
export function inkRuns(value) {
  const runs = [];
  let end = 0;
  for (const match of String(value ?? "").matchAll(/\{\{([^{}\n]+)\}\}/g)) {
    if (match.index > end) runs.push({ text: value.slice(end, match.index), black: false });
    runs.push({ text: match[1], black: true });
    end = match.index + match[0].length;
  }
  if (end < String(value ?? "").length) runs.push({ text: value.slice(end), black: false });
  return runs;
}

export const blackInk = text => text.trim() ? `{{${text}}}` : "";
export const inkText = value => String(value ?? "").replace(/\{\{([^{}\n]+)\}\}/g, "$1");

/** The answer sheet's guidance, one entry per line. */
export const hintLines = hint => String(hint ?? "").replace(/\r\n?/g, "\n").replace(/\n+$/, "").split("\n")
  .filter((line, i, all) => all.length > 1 || line);
export const joinHint = lines => lines.join("\n").replace(/\n+$/, "");

/** The sum of the numbers in a marks entry: "3" is 3, "Similarity: 1 mark; Difference: 2 marks" is 3. */
export function markCount(value) {
  return (String(value ?? "").match(/\d+/g) ?? []).reduce((sum, number) => sum + Number(number), 0);
}

/** One line for each mark up to 2, then two lines for each mark. */
export function defaultAnswerRows(marks) {
  const count = markCount(marks);
  if (!count) return 2;
  return Math.min(MAX_ANSWER_ROWS, count <= 2 ? count : count * 2);
}

export function answerRows(item, marks) {
  const rows = Number(item.answerRows);
  return Number.isInteger(rows) && rows >= 1 && rows <= MAX_ANSWER_ROWS ? rows : defaultAnswerRows(marks);
}

const schemeList = item => Array.isArray(item?.schemeAnswers) ? item.schemeAnswers : [];
const schemeValue = (item, slot) => schemeList(item)[slot] ?? "";

const heading = section => `Section ${section.letter}: ${section.title} ${marksText(section.marks)}`;

/** "(3 marks)", or "(2+4 marks)" for a breakdown, so it fits the narrow marks column. */
function answerMarks(marks) {
  const numbers = String(marks ?? "").match(/\d+/g) ?? [];
  if (numbers.length < 2) return writtenMarksLabel(numbers[0] ?? "");
  return `(${numbers.join("+")} marks)`;
}

/**
 * One question's ruled space. hints has the guidance of each line. In the marking scheme, ink has the wording
 * of each line: the scheme's own, or the guidance in black for lines the scheme has not changed.
 */
function answerItem(item, label, marks, scheme) {
  const baseRows = answerRows(item, marks);
  const hints = hintLines(item.answerHint);
  const own = schemeList(item);
  const sheetRows = Math.min(MAX_ANSWER_ROWS, Math.max(baseRows, hints.length));
  const lastOwn = own.findLastIndex(value => value !== null && value !== undefined && value !== "");
  const ownRows = Number(item.schemeRows);
  const rows = !scheme ? sheetRows
    : Number.isInteger(ownRows) && ownRows >= 1 && ownRows <= MAX_ANSWER_ROWS ? ownRows
      : Math.min(MAX_ANSWER_ROWS, Math.max(sheetRows, lastOwn + 1));
  return {
    id: item.id, label, rows, sheetRows, baseRows, defaultRows: defaultAnswerRows(marks),
    hints: Array.from({ length: rows }, (_, i) => hints[i] ?? ""),
    ...(scheme ? {
      ink: Array.from({ length: rows }, (_, i) => typeof own[i] === "string" ? own[i] : blackInk(hints[i] ?? ""))
    } : {}),
    marks: answerMarks(marks)
  };
}

function shortGroups(section, scheme) {
  return [{
    id: section.id,
    title: "",
    marks: "",
    // A section with one question may give its marks to the section only.
    items: section.written.map((item, i) => answerItem(item, String(i + 1),
      item.marks?.trim() || (section.written.length === 1 ? String(section.marks) : ""), scheme))
  }];
}

function dbqGroups(section, scheme) {
  return section.dbqSets.map((set, i) => {
    const items = set.questions.flatMap((question, j) => {
      const letter = alphabeticLabel(j).toLowerCase();
      return question.subquestions.length
        ? question.subquestions.map((part, k) => answerItem(part, `${letter}${romanLabel(k)}`, part.marks, scheme))
        : [answerItem(question, letter, question.marks, scheme)];
    });
    const total = markCount(set.marks) || items.reduce((sum, item) => sum + markCount(item.marks), 0);
    return { id: set.id, title: `Question ${i + 1}`, marks: total ? marksText(total) : "", items };
  });
}

function mcSheetBlock(sections) {
  const letters = sections.map(section => section.letter);
  const indices = letters.map(letter => letter.charCodeAt(0));
  const consecutive = indices.every((value, i) => !i || value === indices[i - 1] + 1);
  const names = letters.length === 1 ? `Section ${letters[0]}`
    : consecutive ? `Sections ${letters[0]}-${letters.at(-1)}` : `Sections ${sentence(letters)}`;
  const total = sections.reduce((sum, section) => sum + Number(section.marks), 0);
  const last = sections.at(-1);
  const end = last.first === null || !Number.isFinite(last.count) ? null : last.first + last.count - 1;
  const range = end === 1 ? "Question 1" : `Questions 1 – ${end ?? "—"}`;
  return {
    kind: "mcSheet",
    sectionId: sections[0].id,
    sectionIds: sections.map(section => section.id),
    heading: `${names}: ${sentence(sections.map(section => section.title))} ${marksText(Number.isFinite(total) ? total : "")}`,
    instruction: `Attempt ${letters.length === 1 ? "Section" : "Sections"} ${sentence(letters)} (${range}) on the MC answer sheet.`
  };
}

/** Numbered boxes: one per multiple-choice question or numbered matching item, or per question of an outline. */
function questionBoxes(section) {
  const owners = section.owners?.length ? section.owners : null;
  return Array.from({ length: owners?.length ?? section.count }, (_, i) => {
    const owner = owners ? owners[i] : section;
    const slot = owners ? 0 : i;
    return { label: String((section.first ?? 1) + i), owner: owner.id, slot, value: schemeValue(owner, slot) };
  });
}

/**
 * The answer sheet as a list of blocks in print order. With scheme, the marking scheme: every section is
 * answered in its own boxes, even if students use the MC answer sheet.
 */
export function answerSheetLayout(sections, { scheme = false } = {}) {
  const onSheet = scheme ? [] : sections.filter(section => section.onMcSheet);
  const blocks = [];
  for (const section of sections) {
    if (onSheet.includes(section)) {
      if (section === onSheet[0]) blocks.push(mcSheetBlock(onSheet));
      continue;
    }
    const base = { sectionId: section.id, heading: heading(section) };
    if (section.type === "mc" || section.type === "matching" || (scheme && section.type === "outline" && section.count > 0)) {
      blocks.push({ ...base, kind: "boxes", size: "questions", rows: boxRows(questionBoxes(section), "questions") });
    } else if (section.type === "blanks") {
      const cells = section.written.flatMap(item => Array.from({ length: item.statement.split("[blank]").length - 1 },
        (_, slot) => ({ owner: item.id, slot, value: schemeValue(item, slot) })))
        .map((cell, i) => ({ ...cell, label: alphabeticLabel(i) }));
      blocks.push({ ...base, kind: "boxes", size: "blanks", rows: boxRows(cells, "blanks") });
    } else if (section.type === "chronology") {
      const cells = section.written.map((item, i) => ({
        label: `${i + 1}.`, owner: item.id,
        values: Array.from({ length: SEQUENCE_SLOTS }, (_, slot) => schemeValue(item, slot))
      }));
      blocks.push({ ...base, kind: "sequence", rows: chunks(cells, SEQUENCES_PER_ROW) });
    } else if (section.type === "short") {
      blocks.push({ ...base, kind: "lines", groups: shortGroups(section, scheme) });
    } else if (section.type === "dbq") {
      blocks.push({ ...base, kind: "lines", groups: dbqGroups(section, scheme) });
    } else {
      blocks.push({ ...base, kind: "outline" });
    }
  }
  return blocks;
}
