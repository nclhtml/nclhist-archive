import { makeId } from "./markingSchemeModel.js";

export function makePaperSource(label = "A") {
  return {
    id: makeId(),
    label,
    description: "",
    type: "extract",

    captionEnabled: false,
    caption: "",
    captionZh: "",

    extract: "",

    rows: 3,
    columns: 2,
    widths: [25, 75],
    cells: [
      ["", ""],
      ["", ""],
      ["", ""]
    ],
    headerRow: true,

    pictureHeight: 60
  };
}

export function makePaperSection() {
  return {
    id: makeId(),
    topic: "",
    sources: [
      makePaperSource("A"),
      makePaperSource("B")
    ]
  };
}

export function defaultWorksheetSettings() {
  /*
   * Use the computer's local date.
   *
   * September to December:
   * academic year starts in the current calendar year.
   *
   * January to August:
   * academic year started in the previous calendar year.
   */
  const today = new Date();

  const startYear = today.getMonth() >= 8
    ? today.getFullYear()
    : today.getFullYear() - 1;

  const endYear = String(startYear + 1).slice(-2);

return {
    enabled: false,
    academicYear: `${startYear}-${endYear}`,
    level: "S4",

    assessmentEn: "Quiz 4",
    assessmentZh: "小測4"
  };
}

export function initialPaper() {
  return {
    worksheet: defaultWorksheetSettings(),
    sections: [makePaperSection()]
  };
}

function numericQuestionMark(value) {
  const match = String(value ?? "").match(
    /^\s*[[(（]?\s*(\d+)\s*(?:marks?|分)?\s*[\])）]?\s*$/i
  );

  return match ? Number(match[1]) : null;
}

export function worksheetTotal(blocks) {
  let total = 0;

  for (const block of blocks) {
    const value = String(block.marks ?? "").trim();

    // Blank mark fields contribute zero.
    if (!value) continue;

    const mark = numericQuestionMark(value);

    if (mark === null) return null;

    total += mark;
  }

  return total;
}

function sourceName(source) {
  return source.label.trim();
}

export function sourceInstruction(
  sources,
  language = "en"
) {
  const labels = sources
    .map(sourceName)
    .filter(Boolean);

  if (!labels.length) return "";

  if (language === "zh") {
    return `細閱資料${labels.join("及")}。`;
  }

  if (labels.length === 1) {
    return `Study Source ${labels[0]}.`;
  }

  if (labels.length === 2) {
    return `Study Sources ${labels[0]} and ${labels[1]}.`;
  }

  return (
    `Study Sources ${labels.slice(0, -1).join(", ")}` +
    ` and ${labels[labels.length - 1]}.`
  );
}

export function paperSectionId(block, paper) {
  const exists = paper.sections.some(
    section => section.id === block.paperSectionId
  );

  return exists
    ? block.paperSectionId
    : paper.sections[0]?.id;
}

export function questionMarks(value, language = "en") {
  const text = String(value || "").trim();

  const match = text.match(
    /^\[?\s*(\d+)\s*(?:marks?|分)?\s*\]?$/i
  );

  if (!match) return text;

  const number = Number(match[1]);

  if (language === "zh") {
    return `(${number}分)`;
  }

  return `(${number}\u00A0${number === 1 ? "mark" : "marks"})`;
}

/*
 * A language-specific view of the same source structure.
 * Source labels, types, sizes and table dimensions are shared.
 * Text contents are separate.
 */
export function localizePaper(paper, language = "en") {
  if (language !== "zh") return paper;

  return {
    ...paper,

    sections: paper.sections.map(section => ({
      ...section,

      topic: section.topicZh || "",

      sources: section.sources.map(source => ({
        ...source,

description: source.descriptionZh || "",
        extract: source.extractZh || "",
        caption: source.captionZh || "",

        cells: Array.from(
          { length: source.rows },
          (_, row) =>
            Array.from(
              { length: source.columns },
              (_, column) =>
                source.cellsZh?.[row]?.[column] || ""
            )
        )
      }))
    }))
  };
}

export function resizedCells(cells, rows, columns) {
  return Array.from(
    { length: rows },
    (_, row) =>
      Array.from(
        { length: columns },
        (_, column) =>
          cells?.[row]?.[column] || ""
      )
  );
}
