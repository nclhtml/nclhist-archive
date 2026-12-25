"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const JSZip = require("jszip");
const { exportJuniorAnswerSheet, exportJuniorMarkingScheme } = require("./juniorExamPaper.cjs");

const sheet = () => import("./juniorAnswerSheet.mjs");
const layout = async (sections, options) => (await sheet()).answerSheetLayout(sections, options);
const section = (letter, type, extra) =>
  ({ id: letter, letter, title: type, marks: 5, type, onMcSheet: false, first: 1, count: 0, written: [], dbqSets: [], ...extra });
const labels = block => block.rows.map(row => row.map(cell => cell.label));

test("answer boxes keep up to 12 in a row, split 13 to 20 into 10s and more than 20 into 12s; blanks go 5 or 4s", async () => {
  const [twelve, thirteen, long, five, six] = await layout([
    section("A", "mc", { count: 12 }),
    section("B", "matching", { count: 13 }),
    section("C", "mc", { count: 25 }),
    section("D", "blanks", { written: [{ id: "w", statement: "[blank] [blank] [blank] [blank] [blank]" }] }),
    section("E", "blanks", { written: [{ id: "x", statement: "[blank] [blank] [blank]" }, { id: "y", statement: "[blank] and [blank] [blank]" }] })
  ]);
  assert.deepEqual(labels(twelve).map(row => row.length), [12]);
  assert.deepEqual(labels(thirteen), [["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"], ["11", "12", "13"]]);
  assert.deepEqual(labels(long).map(row => row.length), [12, 12, 1]);
  assert.deepEqual(labels(five), [["A", "B", "C", "D", "E"]]);
  assert.deepEqual(labels(six), [["A", "B", "C", "D"], ["E", "F"]]);
  assert.deepEqual(six.rows[1].map(cell => [cell.owner, cell.slot]), [["y", 1], ["y", 2]]);
});

test("sequences go three to a row", async () => {
  const [block] = await layout([section("A", "chronology", { written: Array.from({ length: 4 }, (_, i) => ({ id: `s${i}` })) })]);
  assert.equal(block.kind, "sequence");
  assert.deepEqual(labels(block), [["1.", "2.", "3."], ["4."]]);
});

test("written answers get lines by marks or guidance, saved line counts and ci, cii labels", async () => {
  const [short, dbq] = await layout([
    section("A", "short", { written: [
      { id: "s1", marks: "1" }, { id: "s2", marks: "2", answerHint: "one\ntwo\nthree" },
      { id: "s3", marks: "Similarity: 1 mark; Difference: 2 marks" },
      { id: "s4", marks: "10", answerRows: 3, answerHint: "\npositive/negative*" }
    ] }),
    section("B", "dbq", { dbqSets: [{ id: "set", marks: "", questions: [
      { id: "qa", marks: "4", subquestions: [] },
      { id: "qb", marks: "", subquestions: [{ id: "b1", marks: "1" }, { id: "b2", marks: "3" }] }
    ] }] })
  ]);
  const entries = short.groups[0].items;
  assert.deepEqual(entries.map(entry => entry.rows), [1, 3, 6, 3]);
  assert.deepEqual(entries[1].hints, ["one", "two", "three"]);
  assert.deepEqual(entries[3].hints, ["", "positive/negative*", ""]);
  assert.equal(entries[2].marks, "(1+2 marks)");
  assert.equal(entries[3].defaultRows, 20);
  const [group] = dbq.groups;
  assert.equal(group.title, "Question 1");
  assert.equal(group.marks, "(8 marks)");
  assert.deepEqual(group.items.map(entry => [entry.label, entry.rows]), [["a", 8], ["bi", 1], ["bii", 6]]);
});

test("sections on the MC answer sheet share one heading, but the marking scheme gives them their own boxes", async () => {
  const sections = [
    section("A", "mc", { title: "Multiple-choice questions", marks: 18, onMcSheet: true, count: 18 }),
    section("B", "matching", { title: "Matching", marks: 7, onMcSheet: true, first: 19, count: 2,
      owners: [{ id: "m1", schemeAnswers: ["C"] }, { id: "m2" }] }),
    section("C", "short", { written: [{ id: "s", marks: "5" }] })
  ];
  const blocks = await layout(sections);
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0].heading, "Sections A-B: Multiple-choice questions and Matching (25 marks)");
  assert.equal(blocks[0].instruction, "Attempt Sections A and B (Questions 1 \u2013 20) on the MC answer sheet.");
  const scheme = await layout(sections, { scheme: true });
  assert.deepEqual(scheme.map(block => block.kind), ["boxes", "boxes", "lines"]);
  assert.deepEqual(scheme[1].rows[0].map(cell => [cell.label, cell.value]), [["19", "C"], ["20", ""]]);
});

test("marking scheme lines follow the guidance in black until the scheme changes them", async () => {
  const { inkRuns } = await sheet();
  const [block] = await layout([section("A", "short", { written: [
    { id: "s", marks: "1", answerHint: "positive/negative*", schemeAnswers: [null, "Extra line"] }
  ] })], { scheme: true });
  const [entry] = block.groups[0].items;
  assert.deepEqual(entry.ink, ["{{positive/negative*}}", "Extra line"]);
  assert.deepEqual(inkRuns("The author held a {{positive/}}negative attitude"), [
    { text: "The author held a ", black: false }, { text: "positive/", black: true }, { text: "negative attitude", black: false }
  ]);
});

async function sampleWord(exporter, change = draft => draft) {
  const { juniorDraft } = require("./generatorDocuments.cjs");
  const draft = change(juniorDraft(require("./s3UniformTest.json")));
  const { base64, filename } = await exporter({
    ...draft, cover: { ...draft.cover, termEn: draft.titleChoice, durationHours: "0", durationMinutes: draft.duration }
  });
  const zip = await JSZip.loadAsync(base64, { base64: true });
  return {
    filename,
    body: await zip.file("word/document.xml").async("string"),
    footer: await zip.file("word/footer1.xml").async("string")
  };
}

test("the S3 sample exports a Word answer sheet with its heading, spaces and AS footer", async () => {
  const { body, footer, filename } = await sampleWord(exportJuniorAnswerSheet);
  assert.equal(filename, "S3-history-exam-answer-sheet-en.docx");
  assert.match(body, />Answer Sheet<\/w:t>/);
  assert.match(body, /Class.No\.:/);
  assert.match(body, /Section F: Data-Based Questions \(20 marks\)/);
  assert.match(body, /\u2192/);
  assert.match(body, /END OF PAPER/);
  assert.doesNotMatch(body, /This paper consists of/);
  assert.match(footer, /HIST \/ AS/);
});

test("Word centers answer-grid cells and gives student writing rows 10% more space than scheme rows", async () => {
  for (const [exporter, ruledHeight] of [[exportJuniorAnswerSheet, 455], [exportJuniorMarkingScheme, 414]]) {
    const { body } = await sampleWord(exporter);
    const [, mc, matching, , blanks, ...written] = body.match(/<w:tbl>.*?<\/w:tbl>/gs);
    assert.ok(written.length >= 2);
    for (const table of [mc, matching, blanks, ...written]) {
      const cells = table.match(/<w:tc>.*?<\/w:tc>/gs);
      assert.ok(cells.length > 0);
      for (const cell of cells) {
        assert.match(cell, /<w:vAlign w:val="center"/);
        assert.match(cell, /<w:spacing\b[^>]*w:line="288"[^>]*w:lineRule="exact"/);
      }
    }
    for (const table of written) {
      for (const row of table.match(/<w:tr>.*?<\/w:tr>/gs)) {
        assert.match(row, new RegExp(`<w:trHeight w:val="${ruledHeight}" w:hRule="atLeast"`));
      }
    }
  }
});

test("the marking scheme prints answers in red, black wording in black, and an MS footer", async () => {
  const { body, footer, filename } = await sampleWord(exportJuniorMarkingScheme, draft => {
    const mc = draft.sections.find(item => item.type === "mc");
    mc.questions[0].schemeAnswers = ["D"];
    const short = draft.sections.find(item => item.type === "short");
    short.written[0].schemeAnswers = ["While {{nationalism}} grew"];
    return draft;
  });
  assert.equal(filename, "S3-history-exam-marking-scheme-en.docx");
  assert.match(body, />Marking Scheme<\/w:t>/);
  assert.match(body, /<w:color w:val="FF0000"\/><\/w:rPr><w:t[^>]*>D<\/w:t>/);
  assert.match(body, /<w:color w:val="FF0000"\/><\/w:rPr><w:t[^>]*>While <\/w:t>/);
  assert.match(body, /<w:r><w:t[^>]*>nationalism<\/w:t>/);
  assert.match(footer, /HIST \/ MS/);
});
