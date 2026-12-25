"use strict";

const functions = require("firebase-functions/v1");
const {
  AlignmentType, BorderStyle, HeightRule, LineRuleType, Paragraph, Tab, TabStopType, Table,
  TableCell, TableRow, TextRun, VerticalAlign, WidthType
} = require("docx");
const { readExamCover, heading, coverDetails, numberWord } = require("./examPaper.cjs");
const { packQuestionPaper } = require("./questionPaper.cjs");
const { juniorMedia, matchingBlocks, juniorWritten, juniorDbqSets, schemeAnswers } = require("./generatorDocuments.cjs");

const OPTION_INDENT = 720;
const OPTION_COLUMN = (11906 - 2 * 1080 - OPTION_INDENT) / 2;
const NO_BORDER = { style: BorderStyle.NONE, size: 0 };
const LINE = { style: BorderStyle.SINGLE, size: 6, color: "000000" };
const TEXT_WIDTH = 11906 - 2 * 1080;

function fail(message) {
  throw new functions.https.HttpsError("invalid-argument", message);
}

function requiredText(value, maxLength, label) {
  if (typeof value !== "string" || !value.trim() || value.length > maxLength) {
    fail(`${label} must contain 1 to ${maxLength} characters.`);
  }
  return value.trim();
}

function positiveInteger(value, max, label) {
  if (typeof value !== "string" || !/^\d+$/.test(value) || Number(value) < 1 || Number(value) > max) {
    fail(`${label} must be a whole number between 1 and ${max}.`);
  }
  return Number(value);
}

function readSections(sections, useMcSheet, { dbqQuestionLabel, juniorMcContent, writtenMarksLabel }) {
  if (!Array.isArray(sections) || sections.length < 1 || sections.length > 26) {
    fail("Add between 1 and 26 sections to the paper.");
  }

  let nextMcNumber = 1;
  return sections.map((section, index) => {
    const letter = String.fromCharCode(65 + index);
    const label = `Section ${letter}`;
    if (!section || !["mc", "matching", "outline", "chronology", "blanks", "short", "dbq"].includes(section.type) ||
        typeof section.onMcSheet !== "boolean") {
      fail(`${label} has an invalid question type or answer sheet setting.`);
    }

    const title = requiredText(section.title, 180, `${label} title`);
    const marks = positiveInteger(section.marks, 1000, `${label} marks`);
    const isWritten = ["chronology", "blanks", "short"].includes(section.type);
    const onMcSheet = !isWritten && section.type !== "dbq" && useMcSheet && section.onMcSheet;
    const first = onMcSheet ? nextMcNumber : 1;
    let questions = [];
    let matching;
    let written;
    let dbqSets;
    let count = 0;

    function requireMarks(item, name) {
      if (!writtenMarksLabel(item.marks)) fail(`${name}: enter the marks.`);
    }

    if (section.type === "mc") {
      if (!Array.isArray(section.questions) || !section.questions.length || section.questions.length > 100) {
        fail(`${label} needs between 1 and 100 multiple-choice questions.`);
      }

      questions = section.questions.map((question, i) => {
        const name = `${label}, question ${first + i}`;
        if (!question || !Array.isArray(question.options) || question.options.length !== 4 ||
            typeof question.singleColumn !== "boolean") {
          fail(`${name} must have four options and a valid option layout.`);
        }
        const prompt = requiredText(question.prompt, 4000, `${name} prompt`);
        const options = question.options.map((option, j) =>
          requiredText(option, 1000, `${name}, option ${"ABCD"[j]}`));
        const media = juniorMedia(question, section.questions.length - i);
        if (media.source && !media.source.extract.trim() && !media.source.photo &&
            !media.source.photoPlaceholder && !media.source.instruction.trim()) {
          fail(`${name}: enter a source or remove the empty source.`);
        }
        return { ...juniorMcContent(prompt, options), singleColumn: question.singleColumn,
          pageBreakBefore: question.pageBreakBefore === true, ...media };
      });
      count = questions.length;
    } else if (section.type === "matching") {
      const result = matchingBlocks(section.matching);
      matching = result.blocks;
      count = result.count;
      if (!count || count > 100) fail(`${label} needs between 1 and 100 numbered matching items.`);
      matching.forEach((block, index) => {
        const name = `${label}, matching layout ${index + 1}`;
        if (block.kind !== "figure") {
          [...block.items, ...(block.answers ?? [])].forEach((item, i) => {
            if (!item.text.trim() && !item.photo && !item.photoPlaceholder) {
              fail(`${name}: enter text or reserve space for a photo for item ${i + 1}.`);
            }
          });
        }
      });
    } else if (section.type === "dbq") {
      dbqSets = juniorDbqSets(section.dbqSets);
      if (!dbqSets.length) fail(`${label} needs at least one DBQ set.`);
      dbqSets.forEach((set, i) => {
        const name = `${label}, DBQ set ${i + 1}`;
        if (set.marks.trim()) positiveInteger(set.marks.trim(), 1000, `${name} marks`);
        set.sources.forEach((source, j) => {
          if (!source.extract.trim() && !source.photoPlaceholder) {
            fail(`${name}, source ${j + 1}: enter an extract or reserve space for a photo.`);
          }
        });
        set.questions.forEach((question, j) => {
          if (!question.subquestions.length) {
            const questionName = `${name}, question ${dbqQuestionLabel(j)}`;
            requiredText(question.prompt, 2000, questionName);
            requireMarks(question, questionName);
          }
          question.subquestions.forEach((part, k) => {
            const questionName = `${name}, question ${dbqQuestionLabel(j, k)}`;
            requiredText(part.prompt, 2000, questionName);
            requireMarks(part, questionName);
          });
        });
      });
    } else if (isWritten) {
      written = juniorWritten(section.written, section.type);
      if (!written.length) fail(`${label} needs at least one written question.`);
      written.forEach((item, i) => {
        const name = `${label}, question ${i + 1}`;
        if (section.type === "chronology") {
          requiredText(item.topic, 2000, `${name} topic`);
          item.events.forEach((event, j) => requiredText(event, 2000, `${name}, event ${"ABC"[j]}`));
        } else if (section.type === "short") {
          requiredText(item.prompt, 2000, `${name} prompt`);
          if (written.length > 1) requireMarks(item, name);
        } else if (!item.statement.includes("[blank]")) {
          fail(`${name}: add at least one [blank] to the statement.`);
        }
      });
    } else if (onMcSheet) {
      count = positiveInteger(section.questionCount, 100, `${label} MC answer sheet question count`);
    }

    if (onMcSheet) nextMcNumber += count;
    const instruction = section.instruction && !onMcSheet
      ? requiredText(section.instruction, 2000, `${label} instruction`) : "";
    return { label, title, marks, onMcSheet, first, count, questions, matching, written, dbqSets,
      type: section.type, instruction, pageBreakBefore: section.pageBreakBefore === true };
  });
}

function sentenceList(values) {
  if (values.length < 3) return values.join(" and ");
  return `${values.slice(0, -1).join(", ")} and ${values.at(-1)}`;
}

function sectionList(sections) {
  return `Section${sections.length === 1 ? "" : "s"} ${sentenceList(
    sections.map(section => section.label.slice(-1))
  )}`;
}

function answerSheetInstructions(sections) {
  const mc = sections.filter(section => section.onMcSheet);
  if (mc.length === 0) return ["Attempt all sections on the answer sheet."];

  const written = sections.filter(section => !section.onMcSheet);
  const last = mc.at(-1).first + mc.at(-1).count - 1;
  const range = last === 1 ? "Question 1" : `Questions 1 \u2013 ${last}`;
  const lines = [`Attempt ${sectionList(mc)} (${range}) on the MC answer sheet.`];
  if (written.length) lines.push(`Attempt ${sectionList(written)} on the answer sheet.`);
  return lines;
}

function paragraph(text, {
  label, left = 0, hanging = 0, before = 0, after = 0, keepNext = false,
  bold = false, italics = false, center = false, right = false, line = 250, lineRule, runs, tabStops, pageBreakBefore
} = {}) {
  const lines = Array.isArray(text) ? text : [text];
  return new Paragraph({
    alignment: center ? AlignmentType.CENTER : right ? AlignmentType.RIGHT : AlignmentType.LEFT,
    indent: left ? { left, hanging } : undefined,
    tabStops: label ? [{ type: TabStopType.LEFT, position: left }] : tabStops,
    keepLines: true,
    pageBreakBefore: pageBreakBefore || undefined,
    keepNext,
    spacing: { before, after, line, lineRule },
    children: [
      ...(label ? [new TextRun({ children: [label, new Tab()], bold })] : []),
      ...(runs ?? lines.map((line, i) => new TextRun({ text: line, break: i ? 1 : undefined, bold, italics })))
    ]
  });
}

function photoPlaceholder({ keepNext = false, figure = false } = {}) {
  return paragraph(figure ? "[Insert figure or map here]" : "[Insert photo here]", {
    center: true, keepNext, before: 120, after: 120
  });
}

function cell(width, children, border = LINE, margins = { left: 90, right: 90, top: 45, bottom: 45 }) {
  return new TableCell({
    width: { type: WidthType.DXA, size: width },
    borders: { top: border, bottom: border, left: border, right: border },
    margins,
    children
  });
}

function grid(widths, rows) {
  return new Table({
    width: { type: WidthType.DXA, size: TEXT_WIDTH }, layout: "fixed", columnWidths: widths,
    borders: {
      top: NO_BORDER, left: NO_BORDER, right: NO_BORDER, bottom: NO_BORDER,
      insideHorizontal: NO_BORDER, insideVertical: NO_BORDER
    },
    rows: rows.map(children => new TableRow({ children, cantSplit: true }))
  });
}

function boxedExtract(text, keepNext = false) {
  const lines = text.split(/\r\n|\r|\n/);
  const children = lines.map((line, i) => paragraph(line, { keepNext: keepNext && i === lines.length - 1 }));
  return grid([TEXT_WIDTH], [[cell(TEXT_WIDTH, children)]]);
}

async function matchingChildren(blocks, first) {
  const { matchingLayout } = await import("./juniorMatching.mjs");
  const children = [];
  let next = first;
  for (const { block, instruction, heading, rightHeading } of matchingLayout(blocks)) {
    if (instruction) {
      children.push(paragraph(instruction.split(/\r?\n/), { before: 180, after: 100, keepNext: true }));
    }
    if (heading && block.kind !== "columns") {
      children.push(paragraph(heading, { bold: true, before: 120, keepNext: true }));
    }
    if (block.kind === "figure") {
      children.push(photoPlaceholder({ figure: true }));
      continue;
    }
    function itemCell(item, width, label) {
      if (!item) return cell(width, [paragraph("")], NO_BORDER);
      const content = [paragraph(item.text.split(/\r?\n/), { label: `${label}.`, left: 360, hanging: 360 })];
      if (item.photo || item.photoPlaceholder) content.push(photoPlaceholder());
      return cell(width, content);
    }
    if (block.kind === "columns") {
      const gutter = 480;
      const width = (TEXT_WIDTH - gutter) / 2;
      const gap = () => cell(gutter, [paragraph("")], NO_BORDER);
      const rows = [[
        cell(width, [paragraph(heading, { bold: true, keepNext: true })]), gap(),
        cell(width, [paragraph(rightHeading, { bold: true, keepNext: true })])
      ]];
      for (let i = 0; i < Math.max(block.items.length, block.answers.length); i++) {
        rows.push([itemCell(block.items[i], width, next + i), gap(),
          itemCell(block.answers[i], width, String.fromCharCode(65 + i))]);
      }
      next += block.items.length;
      children.push(grid([width, gutter, width], rows));
    } else {
      const width = Math.floor(TEXT_WIDTH / block.columns);
      const rows = [];
      for (let i = 0; i < block.items.length; i += block.columns) {
        rows.push(Array.from({ length: block.columns }, (_, j) =>
          itemCell(block.items[i + j], width, block.labels === "numbers" ? next + i + j : String.fromCharCode(65 + i + j))));
      }
      if (block.labels === "numbers") next += block.items.length;
      children.push(grid(Array(block.columns).fill(width), rows));
    }
    children.push(paragraph("", { after: 40 }));
  }
  return children;
}

function questionChildren(question, number, uniformTest) {
  const children = [];
  const { source } = question;
  if (source) {
    const range = source.span === 1 ? `question ${number}` : `questions ${number}${uniformTest ? "-" : "–"}${number + source.span - 1}`;
    if (source.instruction.trim()) children.push(paragraph(
      source.instruction.replaceAll("{questions}", range).split(/\r?\n/),
      { before: 240, after: 80, keepNext: true, pageBreakBefore: question.pageBreakBefore }
    ));
    if (source.extract.trim()) children.push(boxedExtract(source.extract));
    if (source.photo || source.photoPlaceholder) children.push(photoPlaceholder({ keepNext: true }));
  }
  children.push(paragraph(question.stem, {
    label: `${number}.`, left: 420, hanging: 420, before: 240,
    pageBreakBefore: question.pageBreakBefore && !source?.instruction.trim(),
    after: 140, keepNext: true
  }));
  if (question.photo) children.push(photoPlaceholder({ keepNext: true }));
  if (question.continuation?.trim()) children.push(paragraph(question.continuation.split(/\r?\n/), {
    left: 420, after: 140, keepNext: true
  }));

  question.statements.forEach(({ label, text }, index) => {
    children.push(paragraph(text, {
      label, left: 900, hanging: 480,
      after: index === question.statements.length - 1 ? 140 : 0, keepNext: true
    }));
  });

  function option(index, offset = 0) {
    return paragraph(question.options[index], {
      label: `${"ABCD"[index]}.`, left: offset + 360, hanging: 360,
      keepNext: index < (question.singleColumn ? 3 : 2)
    });
  }

  if (question.singleColumn) {
    children.push(...question.options.map((_, index) => option(index, OPTION_INDENT)));
  } else {
    children.push(new Table({
      indent: { size: OPTION_INDENT, type: WidthType.DXA },
      width: { size: OPTION_COLUMN * 2, type: WidthType.DXA },
      layout: "fixed",
      columnWidths: [OPTION_COLUMN, OPTION_COLUMN],
      borders: {
        top: NO_BORDER, bottom: NO_BORDER, left: NO_BORDER, right: NO_BORDER,
        insideHorizontal: NO_BORDER, insideVertical: NO_BORDER
      },
      rows: [0, 2].map(start => new TableRow({
        cantSplit: true,
        children: [start, start + 1].map(index => new TableCell({
          width: { size: OPTION_COLUMN, type: WidthType.DXA },
          margins: { top: 0, bottom: 0, left: 0, right: 180 },
          children: [option(index)]
        }))
      }))
    }));
  }
  return children;
}

function markedQuestions(questions, numberWidth, writtenMarksLabel) {
  // Keep the label outside the prompt so wrapped lines share the same Word tab stop.
  const promptWidth = TEXT_WIDTH - numberWidth;
  const margins = { left: 0, right: 0, top: 0, bottom: 0 };
  const rows = questions.map(item => {
    const marks = writtenMarksLabel(item.marks);
    const runs = item.prompt.trim().split(/\r\n|\r|\n/).map((text, j) =>
      new TextRun({ text, break: j ? 1 : undefined }));
    if (marks) runs.push(new TextRun({ children: [new Tab(), marks.replaceAll(" ", "\u00a0")] }));
    return [
      cell(numberWidth, [paragraph(item.label, { before: 160 })], NO_BORDER, margins),
      cell(promptWidth, [paragraph("", {
        before: 160, runs, tabStops: marks ? [{ type: TabStopType.RIGHT, position: promptWidth }] : undefined
      })], NO_BORDER, margins)
    ];
  });
  return grid([numberWidth, promptWidth], rows);
}

function dbqChildren(sets, { juniorDbqLayout, dbqPromptRows }, writtenMarksLabel, uniformTest) {
  return juniorDbqLayout(sets, uniformTest).flatMap(({ set, sources, instruction }, index) => {
    const lead = paragraph(`${index + 1}. ${instruction}`, {
      before: 240, after: 120, keepNext: true, pageBreakBefore: uniformTest && index > 0
    });
    const sourceChildren = sources.flatMap(source => {
      const caption = source.caption.trim();
      const glossary = source.glossary.trim();
      const hasNotes = Boolean(caption || glossary);
      const description = paragraph("", {
        before: 120, after: 100, keepNext: true,
        runs: [
          new TextRun({ text: `Source ${source.label}:`, bold: true }),
          ...(source.description.trim() ? [new TextRun(` ${source.description.trim()}`)] : [])
        ]
      });
      return [
        description,
        ...(source.extract.trim() ? [boxedExtract(source.extract.trim(), hasNotes && !source.photoPlaceholder)] : []),
        ...(source.photoPlaceholder ? [photoPlaceholder({ keepNext: hasNotes })] : []),
        ...(caption ? [paragraph(caption.split(/\r\n|\r|\n/),
          { before: 80, after: 80, center: true, keepNext: Boolean(glossary) })] : []),
        ...(glossary ? [paragraph(glossary.split(/\r\n|\r|\n/), { before: 80, after: 80 })] : [])
      ];
    });
    const labelWidth = set.questions.some(question => question.subquestions.length) ? 720 : 480;
    return [lead, ...sourceChildren, markedQuestions(set.questions.flatMap(dbqPromptRows), labelWidth, writtenMarksLabel)];
  });
}

function writtenChildren(section, { blankStatements, writtenMarksLabel, writtenInstruction }, uniformTest) {
  const children = [paragraph(section.instruction || writtenInstruction(section.type, section.written.length), { keepNext: true })];
  if (section.type === "chronology") {
    section.written.forEach(({ topic, events }, i) => {
      children.push(paragraph(topic.trim(), {
        label: `${i + 1}.`, left: 420, hanging: 420, before: 160, bold: true, keepNext: true
      }));
      events.forEach((event, j) => children.push(paragraph(event.trim().split(/\r\n|\r|\n/), {
        label: `${"ABC"[j]}.`, left: 780, hanging: 360, keepNext: j < 2
      })));
    });
  } else if (section.type === "blanks") {
    blankStatements(section.written).forEach((parts, i) => {
      const runs = parts.flatMap(part => part.label
        ? [new TextRun({ text: `\u00a0\u00a0\u00a0${uniformTest ? part.label : `(${part.label})`}\u00a0\u00a0\u00a0`, underline: {} })]
        : part.text.split(/\r\n|\r|\n/).map((text, j) => new TextRun({ text, break: j ? 1 : undefined })));
      children.push(paragraph("", { label: `${i + 1}.`, left: 420, hanging: 420, before: 160, runs }));
    });
  } else {
    children.push(markedQuestions(section.written.map((item, i) => ({ ...item, label: `${i + 1}.` })), 420, writtenMarksLabel));
  }
  return children;
}

/** Checks a request and reads the cover and sections the question paper and answer sheet share. */
async function readJuniorExam({ cover, sections: rawSections, useMcSheet }) {
  if (!cover || !["S1", "S2", "S3"].includes(cover.form)) fail("Choose S1, S2 or S3.");
  if (typeof useMcSheet !== "boolean") fail("Choose whether the paper uses an MC answer sheet.");

  const exam = readExamCover(cover);
  const [written, dbq, { juniorMcContent }] = await Promise.all([
    import("./juniorWritten.mjs"), import("./juniorDbq.mjs"), import("./juniorLabels.mjs")
  ]);
  const sections = readSections(rawSections, useMcSheet, {
    dbqQuestionLabel: dbq.dbqQuestionLabel, juniorMcContent, writtenMarksLabel: written.writtenMarksLabel
  });
  return { exam, sections, written, dbq, fullMark: sections.reduce((sum, section) => sum + section.marks, 0) };
}

async function exportJuniorExamPaper(request) {
  const uniformTest = request.printStyle === "uniformTest";
  const { exam, sections, written, dbq, fullMark } = await readJuniorExam(request);
  const draft = sections.some(section => section.type === "outline");
  const count = sections.length;
  const children = [
    ...heading(exam, false),
    coverDetails(exam, fullMark, !uniformTest, uniformTest),
    paragraph("Instructions:", { bold: true, before: 240, after: 100, keepNext: true }),
    paragraph(
      `This paper consists of ${numberWord(count)} section${count === 1 ? "" : "s"}. Students must complete all the questions.`,
      { label: "1.", left: 720, hanging: 360, after: 100, bold: true, keepNext: true }
    ),
    paragraph(uniformTest && !sections.some(section => section.onMcSheet)
      ? "Write all answers on the answer sheet." : answerSheetInstructions(sections), {
      label: "2.", left: 720, hanging: 360, bold: true, keepNext: true
    })
  ];

  for (const section of sections) {
    children.push(paragraph(
      `${section.label}: ${section.title} (${section.marks} ${section.marks === 1 ? "mark" : "marks"})`,
      { bold: true, before: 320, keepNext: true, pageBreakBefore: section.pageBreakBefore }
    ));

    if (section.matching) {
      children.push(...await matchingChildren(section.matching, section.first));
      continue;
    }
    if (section.written) {
      children.push(...writtenChildren(section, written, uniformTest));
      continue;
    }
    if (section.dbqSets) {
      children.push(paragraph(dbq.dbqSectionInstruction(section.instruction, section.dbqSets.length), { keepNext: true }));
      children.push(...dbqChildren(section.dbqSets, dbq, written.writtenMarksLabel, uniformTest));
      continue;
    }
    if (!section.questions.length) {
      children.push(paragraph("Draft: Add questions for this section in Word.", { italics: true }));
      continue;
    }

    children.push(paragraph(section.onMcSheet
      ? "Select the correct answer and blacken the box on the MC answer sheet."
      : section.instruction || "Select the correct answer and write it on the answer sheet.", { keepNext: true }));
    section.questions.forEach((question, i) => children.push(...questionChildren(question, section.first + i, uniformTest)));
  }
  children.push(paragraph(uniformTest ? "END OF QUESTION PAPER" : "END OF PAPER", { bold: true, center: true, before: 360 }));

  return {
    filename: `${exam.form}-history-exam-question-paper${draft ? "-draft" : ""}-en.docx`,
    base64: await packQuestionPaper(children, exam)
  };
}

/* Answer sheet: twips taken from the school's answer sheet. */
const CELL_LINE = 288; // 19.2 CSS px, the preview's 12pt type with 1.2 line height.
const RULED_ROW = 414; // 27.6 CSS px.
const STUDENT_ROW = Math.round(RULED_ROW * 1.1);
const BOX_WIDTH = { questions: 812, blanks: 1949 };
const BOX_HEIGHT = { questions: 575, blanks: 700 };
const SEQUENCE = [420, 2828];
const LINE_COLUMNS = [609, 7608, 1525];
const NIL = { style: BorderStyle.NIL, size: 0 };

function answerCell(width, children, borders = {}, extra = {}) {
  return new TableCell({
    width: { type: WidthType.DXA, size: width },
    borders: { top: LINE, bottom: LINE, left: LINE, right: LINE, ...borders },
    margins: { left: 90, right: 90, top: 0, bottom: 0 },
    verticalAlign: VerticalAlign.CENTER,
    ...extra,
    children
  });
}

function answerTable(widths, rows, borders = {}) {
  return new Table({
    width: { type: WidthType.DXA, size: widths.reduce((sum, width) => sum + width, 0) },
    layout: "fixed", columnWidths: widths,
    borders: { top: LINE, bottom: LINE, left: LINE, right: LINE, insideHorizontal: LINE, insideVertical: LINE, ...borders },
    rows
  });
}

const RED = "FF0000";

function cellParagraph(text, options) {
  return paragraph(text, { line: CELL_LINE, lineRule: LineRuleType.EXACT, ...options });
}

/** Marking scheme wording: red answers with any {{black}} wording. */
function inkRuns(value, ink) {
  return ink.inkRuns(value).map(run => new TextRun({ text: run.text, ...(run.black ? {} : { color: RED }) }));
}

function boxesTable({ rows, size }, ink) {
  const width = BOX_WIDTH[size];
  const columns = Math.max(...rows.map(row => row.length));
  return answerTable(Array(columns).fill(width), rows.flatMap(cells => [
    new TableRow({ cantSplit: true, height: { value: 384, rule: HeightRule.ATLEAST },
      children: cells.map(cell => answerCell(width, [cellParagraph(cell.label, { center: true, keepNext: true })])) }),
    new TableRow({ cantSplit: true, height: { value: BOX_HEIGHT[size], rule: HeightRule.ATLEAST },
      children: cells.map(cell => answerCell(width, [cellParagraph("", { center: true,
        runs: ink ? inkRuns(cell.value, ink) : [] })])) })
  ]));
}

function sequenceTable({ rows }, ink) {
  const [labelWidth, lineWidth] = SEQUENCE;
  const none = { top: NO_BORDER, bottom: NO_BORDER, left: NO_BORDER, right: NO_BORDER };
  const columns = Math.max(...rows.map(row => row.length));
  // The two arrows sit at fixed places, a third and two thirds of the way along the line.
  // In the marking scheme the letters sit halfway between them.
  const at = sixths => ({ type: TabStopType.CENTER, position: Math.round(lineWidth * sixths / 6) - 90 });
  const tabStops = ink ? [1, 2, 3, 4, 5].map(at) : [2, 4].map(at);
  const line = cell => ink
    ? cell.values.flatMap((value, i) => [new TextRun({ children: [new Tab()] }), ...inkRuns(value, ink),
      ...(i < cell.values.length - 1 ? [new TextRun({ children: [new Tab(), "→"] })] : [])])
    : [new TextRun({ children: [new Tab(), "→", new Tab(), "→"] })];
  return answerTable(Array.from({ length: columns }, () => SEQUENCE).flat(), rows.map(cells => new TableRow({
    cantSplit: true,
    children: cells.flatMap(cell => [
      answerCell(labelWidth, [cellParagraph(cell.label, { center: true, before: 120, line: RULED_ROW })], none),
      answerCell(lineWidth, [cellParagraph("", { before: 120, line: RULED_ROW, tabStops, runs: line(cell) })],
        { ...none, bottom: LINE })
    ])
  })), { top: NO_BORDER, bottom: NO_BORDER, left: NO_BORDER, right: NO_BORDER, insideHorizontal: NO_BORDER, insideVertical: NO_BORDER });
}

function linesTable(items, ink) {
  const [labelWidth, answerWidth, marksWidth] = LINE_COLUMNS;
  const words = (entry, row) => ink
    ? cellParagraph("", { runs: inkRuns(entry.ink[row], ink) }) : cellParagraph(entry.hints[row]);
  // Wording runs across the marks column, except in the last line, which has the marks.
  return answerTable(LINE_COLUMNS, items.flatMap(entry => Array.from({ length: entry.rows }, (_, row) => {
    const last = row === entry.rows - 1;
    return new TableRow({
      cantSplit: true,
      height: { value: ink ? RULED_ROW : STUDENT_ROW, rule: HeightRule.ATLEAST },
      children: [
        answerCell(labelWidth, [cellParagraph(row ? "" : entry.label)]),
        ...(last ? [
          answerCell(answerWidth, [words(entry, row)], { right: NIL }),
          answerCell(marksWidth, [cellParagraph(entry.marks, { right: true })], { left: NIL })
        ] : [answerCell(answerWidth + marksWidth, [words(entry, row)], {}, { columnSpan: 2 })])
      ]
    });
  })));
}

/** The numbered items of a matching section, which take the question numbers. */
const numberedItems = blocks => blocks.flatMap(block =>
  block.kind === "columns" || (block.kind === "table" && block.labels === "numbers") ? block.items : []);

/** The answer sheet, or with scheme the marking scheme, which shares its layout. */
async function exportJuniorSheet(request, scheme) {
  const uniformTest = request.printStyle === "uniformTest";
  const { exam, sections, fullMark } = await readJuniorExam(request);
  const ink = await import("./juniorAnswerSheet.mjs");
  const layout = ink.answerSheetLayout(sections.map((section, index) => {
    const raw = request.sections[index];
    return {
      id: section.label, letter: section.label.slice("Section ".length), title: section.title, marks: section.marks,
      type: section.type, onMcSheet: section.onMcSheet, first: section.first,
      count: section.type === "mc" ? section.questions.length : section.count,
      owners: section.type === "mc"
        ? raw.questions.map((question, i) => ({ id: `q${i}`, ...schemeAnswers(question) }))
        : section.type === "matching" ? numberedItems(section.matching) : [],
      ...schemeAnswers(raw),
      written: section.written ?? [], dbqSets: section.dbqSets ?? []
    };
  }), { scheme });
  const pen = scheme ? ink : null;
  const children = [
    ...heading(exam, false, scheme ? "Marking Scheme" : "Answer Sheet"),
    coverDetails(exam, fullMark, !uniformTest, uniformTest)
  ];

  for (const block of layout) {
    children.push(paragraph(block.heading, { bold: true, before: 320, after: 120, keepNext: true }));
    if (block.kind === "mcSheet") children.push(paragraph(block.instruction));
    else if (block.kind === "boxes") children.push(boxesTable(block, pen));
    else if (block.kind === "sequence") children.push(sequenceTable(block, pen));
    else if (block.kind === "outline") {
      children.push(paragraph(`Draft: Add ${scheme ? "the answers" : "answer spaces"} for this section in Word.`, { italics: true }));
    } else {
      block.groups.forEach((group, i) => {
        if (group.title) {
          children.push(paragraph("", { before: i ? 240 : 0, after: 80, keepNext: true,
            tabStops: [{ type: TabStopType.LEFT, position: 1440 }],
            runs: [new TextRun({ children: [group.title, ...(group.marks ? [new Tab(), group.marks] : [])] })] }));
        }
        children.push(linesTable(group.items, pen));
      });
    }
  }
  children.push(paragraph("END OF PAPER", { bold: true, center: true, before: 360 }));

  const draft = sections.some(section => section.type === "outline");
  return {
    filename: `${exam.form}-history-exam-${scheme ? "marking-scheme" : "answer-sheet"}${draft ? "-draft" : ""}-en.docx`,
    base64: await packQuestionPaper(children, exam, scheme ? "juniorScheme" : "answers")
  };
}

const exportJuniorAnswerSheet = request => exportJuniorSheet(request, false);
const exportJuniorMarkingScheme = request => exportJuniorSheet(request, true);

module.exports = { exportJuniorAnswerSheet, exportJuniorExamPaper, exportJuniorMarkingScheme };

