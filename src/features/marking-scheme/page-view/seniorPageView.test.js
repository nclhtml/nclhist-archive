import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

import { prepareExamDbqs, renumberDbqSources } from "../generatorImportHelpers.js";
import { makeAnswer, makeAnswerGroup, makeBlock, makeExamSettings } from "../markingSchemeModel.js";
import { defaultPlaces, importSummary, placeImportedDbqs, placesProblem } from "../dbqImport.js";
import { initialPaper, localizePaper, makePaperSource, paperSectionId } from "../paperModel.js";
import { automaticMarks, parseRich, saveRich, toggleBold } from "./richText.js";
import {
  examQuestions, insertItem, insertOptions, letterSources, moveItem, numberQuestions, paperGroups, patchDraft, questionLabel,
  removeItem, setWords, sourcesInOrder
} from "./seniorEdits.js";
import { checkSenior, seniorCoverText, seniorFlow } from "./seniorPaper.js";
import {
  essayScheme, insertEssayPoint, joinEssayPoint, schemeFlow, setEssaySchemeText, splitEssayPoint
} from "./schemeEdits.js";
import { makeEssayQuestion } from "../markingSchemeModel.js";
import {
  addColumn, addRow, cellArea, mergeCells, moveColumnEdge, pasteCells, removeColumn, removeRow, setCell, splitCell
} from "./tableEdits.js";

const require = createRequire(import.meta.url);
const functionsRequire = createRequire(new URL("../../../../functions/package.json", import.meta.url));
const { readExam, examPreviewData } = require("../../../../functions/marking-scheme/examPaper.cjs");
const { exportQuestionPaper } = require("../../../../functions/marking-scheme/questionPaper.cjs");
const JSZip = functionsRequire("jszip");

const SETUPS = ["two", "twoEssay", "fourDbq", "essayPaper"];
const COUNTS = { two: 2, twoEssay: 2, fourDbq: 4, essayPaper: 2 };

/** A complete paper worth 15 marks in each DBQ: (a), (b), (c) in exams and (a), (b)(i), (b)(ii) in practice. */
function complete(setup) {
  const paper = initialPaper();
  let draft = { paper, blocks: setup ? examQuestions(paper.sections[0].id) : [makeBlock()], exam: setup ? makeExamSettings(setup) : null };
  if (draft.exam) {
    Object.assign(draft.exam, { date: "2026-06-22", startTime: "08:30", academicYear: "2026-2027" });
    draft.exam.essays = draft.exam.essays.map((essay, i) => ({ ...essay, en: `Essay **${i}**`, zh: `論述 ${i}` }));
  }
  while (draft.paper.sections.length < (setup ? COUNTS[setup] : 2)) draft = insertItem(draft, null, "group").draft;
  for (const { section } of paperGroups(draft)) {
    if (!setup) {
      draft = insertItem(draft, { sectionId: section.id, id: section.id }, "question").draft;
      draft = insertItem(draft, { sectionId: section.id, id: section.id }, "sub").draft;
    }
    draft = patchDraft(draft, { id: section.id }, { topic: "Topic", topicZh: "課題" });
    for (const { id } of section.sources) draft = patchDraft(draft, { id }, { extract: "Text", extractZh: "文字" });
    paperGroups(draft).find(group => group.section.id === section.id).questions.forEach((block, i) => {
      draft = patchDraft(draft, { id: block.id }, { paperQuestion: `Question ${i}`, paperQuestionZh: `題目 ${i}`, marks: "5" });
    });
  }
  return draft;
}

/** What the Word download sends for this draft. */
function request(draft, language) {
  const editor = { paper: draft.paper, blocks: draft.blocks };
  const { paper, blocks } = draft.exam ? prepareExamDbqs(editor) : renumberDbqSources(editor);
  return {
    language,
    paper: localizePaper(paper, language),
    blocks: blocks.map(block => ({
      number: block.number, part: block.part, sub: block.sub, marks: block.marks,
      paperQuestion: language === "zh" ? block.paperQuestionZh : block.paperQuestion,
      paperSectionId: paperSectionId(block, paper)
    }))
  };
}

async function exportPaper(draft, language = "en") {
  const essayOnly = draft.exam?.setup === "essayPaper";
  const data = essayOnly ? { language } : request(draft, language);
  const exam = draft.exam && readExam(draft.exam, language, data.paper, data.blocks, "paper");
  return exportQuestionPaper(data, exam);
}
const exports = draft => exportPaper(draft).then(() => true, () => false);
const labels = draft => paperGroups(draft).map(({ questions }) => questions.map(block => questionLabel(questions, block.id)));
const errors = draft => checkSenior(draft, ["en"]).filter(issue => issue.level === "error");
const letters = draft => draft.paper.sections.map(section => section.sources.map(source => source.label).join("")).join();

test("exam cover, essay and footer wording matches the server in both languages", () => {
  const variants = {
    two: [{}, { date: "", startTime: "", academicYear: "" }, { timingEn: "Extra **time**", timingZh: "加時" }],
    fourDbq: [{ startTime: "11:00", durationHours: "2" }, { startTime: "13:05" }],
    essayPaper: [{}],
    twoEssay: [
      {}, { dbqWeight: "", essayWeight: "" }, { essayAttempts: "2", essayMarks: "20" },
      { durationHours: "1", durationMinutes: "6" }, { durationHours: "3", durationMinutes: "0", startTime: "12:00" }
    ]
  };
  for (const setup of SETUPS) {
    for (const change of variants[setup]) {
      for (const language of ["en", "zh"]) {
        const draft = complete(setup);
        Object.assign(draft.exam, change);
        const { paper, blocks } = setup === "essayPaper" ? {} : request(draft, language);
        const server = examPreviewData(readExam(draft.exam, language, paper, blocks, "paper"));
        const page = seniorCoverText(draft, language);
        const special = language === "zh" ? draft.exam.timingZh : draft.exam.timingEn;
        assert.deepEqual([page.term, page.form + page.paper, page.kind], server.heading.slice(1));
        assert.deepEqual(page.date ?? { before: "", suffix: "", after: "" }, server.date);
        assert.equal(page.duration.replace(/\s+/g, " "), server.duration);
        assert.equal(page.session, server.session);
        assert.equal(page.fullMark, String(server.fullMark));
        assert.deepEqual([...page.instructions, special].filter(Boolean), server.instructions);
        assert.equal(page.instructionsTitle, server.labels.instructions);
        assert.equal(page.dbqLeadIn, server.dbqLeadIn);
        assert.deepEqual(page.essay && [page.essay.title, page.essay.instruction],
          server.essay && [server.essay.title, server.essay.instruction]);
        assert.deepEqual([page.end, page.footer], [server.endLabel, server.footerLabel]);
      }
    }
  }
});

test("new questions, sub-questions and deletions keep the labels in order", () => {
  let draft = { paper: initialPaper(), blocks: [makeBlock()], exam: null };
  const first = draft.blocks[0].id;
  assert.deepEqual(labels(draft), [[""]]);
  draft = insertItem(draft, { id: first }, "question").draft;
  const second = draft.blocks[1].id;
  assert.deepEqual(labels(draft), [["(a)", "(b)"]]);
  draft = insertItem(draft, { id: first }, "sub").draft;
  draft = insertItem(draft, { id: first }, "sub").draft;
  assert.deepEqual(labels(draft), [["(a)(i)", "(a)(ii)", "(a)(iii)", "(b)"]]);
  assert.deepEqual(draft.blocks.map(block => [block.part, block.sub]), [["a", "i"], ["", "ii"], ["", "iii"], ["b", ""]]);

  const shared = insertItem(draft, { id: first }, "shared").draft;
  assert.deepEqual(labels(shared), [["(a)", "(a)(i)", "(a)(ii)", "(a)(iii)", "(b)"]]);
  assert.equal(shared.blocks[0].id === first, false);

  const moved = moveItem(draft, { id: second }, -1);
  assert.deepEqual([labels(moved)[0][0], moved.blocks[0].id], ["(a)", second]);
  assert.equal(moveItem(draft, { id: second }, 1), draft);
  assert.deepEqual(moveItem(draft, { id: first }, 1).blocks[1].id, first);

  const fewer = removeItem(removeItem(draft, { id: first }), { id: draft.blocks[1].id });
  assert.deepEqual(labels(fewer), [["(a)", "(b)"]]);
  assert.deepEqual(removeItem(fewer, { id: second }).blocks.length, 1);
});

test("labels written by hand are left alone until they are numbered on request", () => {
  const paper = initialPaper();
  const draft = { paper, exam: null, blocks: [makeBlock({ part: "c" }), makeBlock({ part: "(e)" })] };
  const next = insertItem(draft, { id: draft.blocks[1].id }, "question").draft;
  assert.deepEqual(labels(next), [["(c)", "(e)", "(f)"]]);
  assert.equal(next.blocks[0], draft.blocks[0].paperSectionId === paper.sections[0].id ? draft.blocks[0] : next.blocks[0]);
  assert.deepEqual(labels(numberQuestions(next, paper.sections[0].id)), [["(a)", "(b)", "(c)"]]);
});

test("source letters run through the paper and wording that names them follows", () => {
  const draft = complete("two");
  assert.equal(letters(draft), "AB,CD");
  const [one, two] = draft.paper.sections;
  const block = paperGroups(draft)[1].questions[0];
  const asked = patchDraft(draft, { id: block.id }, { paperQuestion: "Compare Sources C and D." });
  const added = insertItem(asked, { id: one.sources[0].id }, "source-table").draft;
  assert.equal(letters(added), "ABC,DE");
  const wording = value => value.blocks.find(item => item.id === block.id);
  assert.equal(wording(added).paperQuestion, "Compare Sources D and E.");
  assert.equal(wording(added).question, "Compare Sources D and E.");
  assert.equal(wording(moveItem(asked, { id: two.sources[0].id }, 1)).paperQuestion, "Compare Sources D and C.");
  assert.equal(letters(moveItem(asked, { id: two.id }, -1)), "AB,CD");
  assert.equal(wording(moveItem(asked, { id: two.id }, -1)).paperQuestion, "Compare Sources A and B.");

  const clash = patchDraft(draft, { id: one.sources[1].id }, { label: "A" });
  assert.equal(sourcesInOrder(clash), false);
  assert.equal(letters(letterSources(clash)), "AB,CD");
});

test("DBQ numbers follow the paper; practice papers may start at any number", () => {
  const numbers = draft => paperGroups(draft).map(({ questions }) => questions.map(block => block.number).join(""));
  let draft = complete(null);
  assert.deepEqual(numbers(draft), ["1", "2"]);
  draft = patchDraft(draft, { id: draft.blocks[0].id }, { number: "4" });
  draft = insertItem(draft, { id: draft.paper.sections[0].id }, "group").draft;
  assert.deepEqual(numbers(removeItem(draft, { id: draft.paper.sections[1].id })), ["2", "3"]);
  assert.deepEqual(numbers(removeItem(complete("fourDbq"), { id: "none" })), ["1", "2", "3", "4"]);
});

test("deleting a DBQ deletes only its own questions", () => {
  const draft = complete("two");
  const next = removeItem(draft, { id: draft.paper.sections[0].id });
  assert.equal(next.blocks.length, 3);
  assert.ok(next.blocks.every(block => block.paperSectionId === draft.paper.sections[1].id));
  assert.equal(removeItem(next, { id: next.paper.sections[0].id }), next);
});

test("an exam offers another DBQ or essay only while it has room", () => {
  const option = (draft, kind) => insertOptions(draft, null).at(-1).options.find(item => item.kind === kind);
  assert.equal(option(complete("two"), "group").disabled, true);
  assert.equal(option(complete("fourDbq"), "essay"), undefined);
  assert.equal(option(complete("essayPaper"), "group"), undefined);
  assert.equal(option(complete("twoEssay"), "essay").disabled, false);
  const { exam, ...rest } = complete("twoEssay");
  const alone = { ...rest, exam: { ...exam, essays: exam.essays.slice(0, 1) } };
  assert.equal(removeItem(alone, { sectionId: "essays", id: exam.essays[0].id }), alone);
});

test("the check finds what the Word export would reject, and nothing in a complete paper", async () => {
  for (const setup of [null, ...SETUPS]) {
    const draft = complete(setup);
    assert.deepEqual(checkSenior(draft, ["en", "zh"]), [], setup);
    assert.equal(await exports(draft), true, setup);
  }
  const change = (setup, patch) => { const draft = complete(setup); return { ...draft, exam: { ...draft.exam, ...patch } }; };
  const marks = (setup, value) => { const draft = complete(setup); return patchDraft(draft, { id: draft.blocks[0].id }, { marks: value }); };
  const heading = complete(null);
  const broken = [
    change("two", { schoolEn: " " }), change("two", { termEn: "" }), change("two", { durationHours: "", durationMinutes: "0" }),
    change("two", { durationHours: "0", durationMinutes: "0" }), change("two", { startTime: "23:30" }),
    change("twoEssay", { durationHours: "1", durationMinutes: "5" }), change("twoEssay", { essayAttempts: "3" }),
    change("twoEssay", { essayMarks: "" }), change("twoEssay", { dbqWeight: "50" }),
    change("essayPaper", { essays: complete("essayPaper").exam.essays.map((essay, i) => i ? essay : { ...essay, en: "" }) }),
    marks("two", "(5)"), marks("two", "4"), marks("fourDbq", "4"),
    removeItem(complete("two"), { id: complete("two").paper.sections[0].id }),
    { ...patchDraft(heading, { id: heading.blocks[0].id }, { marks: "some" }),
      paper: { ...heading.paper, worksheet: { ...heading.paper.worksheet, enabled: true } } },
    { ...heading, blocks: [] }
  ];
  const short = complete("two");
  broken[13] = removeItem(short, { id: short.paper.sections[0].id });
  const untitled = complete("fourDbq");
  broken.push(patchDraft(untitled, { id: untitled.paper.sections[2].id }, { topic: " " }));
  for (const [i, draft] of broken.entries()) {
    assert.equal(errors(draft).length, 1, `case ${i}: ${JSON.stringify(errors(draft))}`);
    assert.equal(await exports(draft), false, `case ${i} should not export`);
  }
});

test("notes point out missing sources and missing Chinese without stopping a download", async () => {
  const draft = complete("two");
  const [block] = draft.blocks;
  const unknown = patchDraft(draft, { id: block.id }, { paperQuestion: "According to Source E, why?" });
  assert.match(checkSenior(unknown, ["en"])[0].message, /mentions Source E/);
  const untranslated = patchDraft(draft, { id: block.id }, { paperQuestionZh: "" });
  const [issue] = checkSenior(untranslated, ["en", "zh"]);
  assert.deepEqual([issue.message, issue.level, issue.language], ["DBQ 1, question (a) is blank in Chinese.", "note", "zh"]);
  assert.equal(await exports(unknown), true);
});

test("the page starts new pages where the Word file does", async () => {
  for (const setup of [null, ...SETUPS]) {
    const draft = complete(setup);
    const zip = await JSZip.loadAsync((await exportPaper(draft)).base64, { base64: true });
    const xml = await zip.file("word/document.xml").async("string");
    assert.equal(seniorFlow(draft).filter(item => item.breakBefore).length, (xml.match(/<w:pageBreakBefore\/>/g) ?? []).length, setup);
  }
});

test("editing paper wording updates the marking scheme, and leading spaces are removed", () => {
  const draft = complete("two");
  const { id } = draft.blocks[0];
  const block = setWords(draft, { id }, "paperQuestion", "  New\n wording").blocks[0];
  assert.deepEqual([block.paperQuestion, block.question, block.questionZh], ["New\nwording", "New\nwording", "題目 0"]);
  assert.equal(patchDraft(draft, { id }, { marks: "8" }).blocks[0].levels.length > 0, true);
});

test("table edits keep both languages, merged areas and widths together", () => {
  const cells = [["a", "b"], ["c", "d"], ["e", "f"]];
  const table = { ...makePaperSource("A"), type: "table", cells, cellsZh: [["甲", ""], ["", ""], ["", "己"]] };
  const joined = mergeCells(table, 0, 0, "right");
  assert.deepEqual([joined.cells[0], joined.cellsZh[0], joined.merges], [["a\nb", ""], ["甲", ""], [{ row: 0, col: 0, rowSpan: 1, colSpan: 2 }]]);
  assert.equal(mergeCells(joined, 1, 0, "down").merges.length, 2);
  assert.equal(mergeCells(mergeCells(table, 1, 0, "down"), 0, 0, "down").cells[0][0], "a\nc\ne");
  assert.equal(mergeCells(mergeCells(table, 1, 1, "down"), 1, 0, "right"), null);
  assert.equal(mergeCells(table, 0, 1, "right"), null);
  assert.deepEqual(splitCell(joined, 0, 1).merges, []);

  const wider = addColumn(joined, 1);
  assert.deepEqual([wider.columns, wider.widths, wider.merges[0].colSpan, wider.cells[1]], [3, [25, 50, 75], 3, ["c", "", "d"]]);
  const narrower = removeColumn(removeColumn(wider, 0), 0);
  assert.deepEqual([narrower.cells.map(row => row[0]), narrower.cellsZh[0][0], narrower.merges, narrower.widths], [["a\nb", "d", "f"], "甲", [], [75]]);

  const tall = mergeCells(table, 0, 0, "down");
  assert.deepEqual([addRow(tall, 1).merges[0].rowSpan, addRow(tall, 0).merges[0].row, addRow(tall, 2).merges[0].rowSpan], [3, 1, 2]);
  const shorter = removeRow(tall, 0);
  assert.deepEqual([shorter.cells[0], shorter.cellsZh[0][0], shorter.merges], [["a\nc", "d"], "甲", []]);
  assert.deepEqual(cellArea(tall, 1, 0), tall.merges[0]);

  const pasted = pasteCells(table, 2, 1, [["x", "y"], ["z"]], "zh");
  assert.deepEqual([pasted.rows, pasted.columns, pasted.cellsZh[2], pasted.cellsZh[3], pasted.cells[2]],
    [4, 3, ["", "x", "y"], ["", "z", ""], ["e", "f", ""]]);
  assert.deepEqual(moveColumnEdge(table, 0, 0.5).widths, [75, 25]);
  assert.deepEqual(moveColumnEdge(table, 0, -1).widths, [4, 96]);
  assert.equal(setCell(table, 0, 0, "z", "en").cellsZh, table.cellsZh);
});

test("bold wording survives editing and matches what Word marks by itself", () => {
  for (const saved of ["plain", "a ***b c*** d", "***one***\n***two***", "2 ** 3 *** 4", ""]) {
    assert.equal(saveRich(parseRich(saved, "en")), saved);
  }
  assert.equal(saveRich(parseRich("**x** ***y***", "exam")), "**x** ***y***");
  assert.deepEqual(parseRich("**x**", "en").text, "**x**");
  const { text, marks } = parseRich("first\nsecond", "en");
  assert.equal(saveRich({ text, marks: toggleBold(marks, text, 0, text.length) }), "***first***\n***second***");
  const bold = parseRich("ab ***cd***", "en");
  assert.equal(saveRich({ text: bold.text, marks: toggleBold(bold.marks, bold.text, 3, 5) }), "ab cd");
  assert.equal(automaticMarks(parseRich("One, tone, two", "en"), "en"), "aaa00000000aaa");
  assert.equal(automaticMarks(parseRich("指出兩項及一個", "zh"), "zh"), "00aa0aa");
});

test("a new exam DBQ starts with (a), (b) and (c); a practice DBQ with one question", () => {
  const paper = initialPaper();
  const exam = { paper, blocks: examQuestions(paper.sections[0].id), exam: makeExamSettings("fourDbq") };
  assert.deepEqual(labels(insertItem(exam, null, "group").draft)[1], ["(a)", "(b)", "(c)"]);
  assert.deepEqual(labels(insertItem(complete(null), null, "group").draft)[2], [""]);
});

test("imported DBQs replace only the DBQs chosen, with their marking scheme and renamed sources", () => {
  let imported = complete(null);
  const [, second] = paperGroups(imported);
  const asked = second.questions[0];
  imported = patchDraft(imported, { id: asked.id }, {
    paperQuestion: "According to Source D, why?",
    answerGroups: [makeAnswerGroup("Reasons", [makeAnswer("Source D shows fear.")])]
  });
  const draft = complete("two");
  const [one, two] = paperGroups(draft);
  const places = [{ type: "skip" }, { type: "replace", sectionId: one.section.id }];
  assert.equal(placesProblem(draft, imported, places), "");

  const next = placeImportedDbqs(draft, imported, places);
  const [first, kept] = paperGroups(next);
  assert.equal(first.section.id, one.section.id);
  assert.deepEqual(first.questions.map(block => block.paperQuestion), second.questions.map(block =>
    block.id === asked.id ? "According to Source B, why?" : block.paperQuestion));
  assert.equal(first.questions[0].answerGroups[0].answers[0].text, "Source B shows fear.");
  assert.equal(first.questions[0].number, "1");
  assert.deepEqual(kept.questions.map(block => block.paperQuestion), two.questions.map(block => block.paperQuestion));
  assert.equal(letters(next), "AB,CD");
  const ids = new Set(imported.blocks.map(block => block.id).concat(imported.paper.sections.flatMap(s => s.sources.map(x => x.id))));
  assert.ok(first.questions.every(block => !ids.has(block.id)) && first.section.sources.every(source => !ids.has(source.id)));
  assert.equal(importSummary(imported)[1].scheme, true);
});

test("import places start in order, and impossible places are explained", () => {
  const paper = initialPaper();
  const one = { paper, blocks: examQuestions(paper.sections[0].id), exam: makeExamSettings("two") };
  const imported = complete(null);
  const places = defaultPlaces(one, imported);
  assert.deepEqual(places, [{ type: "replace", sectionId: paper.sections[0].id }, { type: "add" }]);
  assert.equal(paperGroups(placeImportedDbqs(one, imported, places)).length, 2);
  assert.match(placesProblem(one, imported, [{ type: "add" }, { type: "add" }]), /room for 2 DBQs/);
  assert.match(placesProblem(one, imported, [places[0], places[0]]), /same place/);
  assert.match(placesProblem(one, imported, [{ type: "skip" }, { type: "skip" }]), /at least one/);
  assert.match(placesProblem(one, imported, [{ type: "replace", sectionId: "gone" }, { type: "skip" }]), /deleted/);
});

test("essay worksheets keep their own essays: add, move, delete and check", () => {
  const first = { ...makeEssayQuestion(), en: "Why did the war begin?" };
  let draft = { paper: initialPaper(), blocks: [makeBlock()], exam: null, essays: [first], essaySchemes: {} };
  assert.deepEqual(seniorFlow(draft).filter(item => item.type === "essay").map(item => item.id), [first.id]);
  assert.equal(seniorFlow(draft).some(item => item.type === "group"), false);
  draft = insertItem(draft, { sectionId: "essays", id: first.id }, "essay").draft;
  assert.equal(draft.essays.length, 2);
  assert.deepEqual(checkSenior(draft, ["en"]).map(issue => issue.message), ["Essay 2: type the question."]);
  assert.equal(moveItem(draft, { sectionId: "essays", id: first.id }, 1).essays[1].id, first.id);
  assert.equal(removeItem(removeItem(draft, { sectionId: "essays", id: first.id }), { sectionId: "essays", id: draft.essays[1].id }).essays.length, 1);
});

test("essay rubric and points: typing, Enter, Backspace, and a new page for each essay", () => {
  const essays = [makeEssayQuestion(), makeEssayQuestion()];
  let draft = { paper: initialPaper(), blocks: [], exam: null, essays, essaySchemes: {} };
  const [{ id }] = essays;
  draft = setEssaySchemeText(draft, id, "es-crit.0", "en", "Balanced answer");
  draft = insertEssayPoint(draft, id, undefined, "en", "First and second").draft;
  draft = splitEssayPoint(draft, id, 0, "en", "First", " and second").draft;
  assert.deepEqual(essayScheme(draft, id, "en").points.map(point => point.text), ["First", " and second"]);
  draft = setEssaySchemeText(draft, id, "es-head.1", "en", "Reasons");
  assert.equal(joinEssayPoint(draft, id, 1, "en"), null, "a point with a heading is not joined");
  draft = setEssaySchemeText(draft, id, "es-head.1", "en", "");
  const joined = joinEssayPoint(draft, id, 1, "en");
  assert.deepEqual([essayScheme(joined.draft, id, "en").points.map(point => point.text), joined.caret], [["First and second"], 5]);
  assert.equal(essayScheme(draft, id, "zh").criteria[0], "", "each language has its own scheme");
  assert.deepEqual(schemeFlow(draft).filter(item => item.breakBefore).length, 1);
  const notes = checkSenior(draft, ["en"], { scheme: true }).map(issue => issue.message);
  assert.ok(notes.includes("Essay 1: the rubric has 7 empty bands yet."), notes.join());
  assert.ok(notes.includes("Essay 2: the rubric has no bands yet."));
});

test("an exam's essay schemes follow its DBQs, with Part B on a new page", () => {
  const draft = { ...complete("twoEssay"), essaySchemes: {} };
  const flow = schemeFlow(draft);
  const heading = flow.findIndex(item => item.type === "ms-essays");
  assert.ok(heading > flow.findLastIndex(item => item.type === "ms-block"));
  assert.equal(flow[heading].breakBefore, true);
  assert.equal(seniorCoverText(draft, "en").scheme.essays, "Part B (Essay-type questions) — 25 marks");
  assert.equal(seniorCoverText({ ...complete("essayPaper") }, "zh").scheme.essays, "論述題 (50 分)");
});
