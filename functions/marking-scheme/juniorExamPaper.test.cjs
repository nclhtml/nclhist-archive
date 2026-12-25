"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const JSZip = require("jszip");
const { exportJuniorExamPaper } = require("./juniorExamPaper.cjs");
const photo = { data: "/9j/2Q==", width: 60, height: 40 };

function assertPlainPhotoPlaceholders(body, count) {
  const placeholders = (body.match(/<w:p>.*?<\/w:p>/g) ?? [])
    .filter(paragraph => /\[Insert (?:photo|figure or map) here\]/.test(paragraph));
  assert.equal(placeholders.length, count);
  for (const paragraph of placeholders) {
    const text = Array.from(paragraph.matchAll(/<w:t\b[^>]*>([^<]*)<\/w:t>/g), match => match[1]);
    assert.equal(text.length, 1);
    assert.match(text[0], /^\[Insert (?:photo|figure or map) here\]$/);
    assert.doesNotMatch(paragraph, /<w:pBdr\b|<w:br\b|<w:drawing\b/);
  }
}

const cover = {
  form: "S3",
  schoolEn: "KOWLOON TRUE LIGHT SCHOOL",
  termEn: "Second Term Examination",
  academicYear: "2025-2026",
  date: "2026-06-15",
  startTime: "09:50",
  durationHours: "1",
  durationMinutes: "0"
};
const question = {
  prompt: "Which statements are correct?\r\n(1) First statement\r\n\r\nSecond statement",
  options: ["Option alpha", "Option beta", "Option gamma", "Option delta"],
  singleColumn: false
};
const mc = { type: "mc", title: "Multiple-choice Questions", marks: "2", onMcSheet: true, questions: [question] };
const matching = { type: "outline", title: "Matching", marks: "3", onMcSheet: true, questionCount: "3" };
const dbq = { type: "outline", title: "Data-Based Questions", marks: "9", onMcSheet: false };

async function word(sections, useMcSheet) {
  const { base64, filename } = await exportJuniorExamPaper({ cover, sections, useMcSheet });
  const zip = await JSZip.loadAsync(base64, { base64: true });
  const body = await zip.file("word/document.xml").async("string");
  const footer = await zip.file("word/footer1.xml").async("string");
  return { body, filename, footer };
}

test("the S3 sample exports a complete six-section, 50-mark paper with the reference layout", async () => {
  const { juniorDraft } = require("./generatorDocuments.cjs");
  const draft = juniorDraft(require("./s3UniformTest.json"));
  const { base64, filename } = await exportJuniorExamPaper({
    ...draft, cover: { ...draft.cover, termEn: draft.titleChoice, durationHours: "0", durationMinutes: draft.duration }
  });
  const zip = await JSZip.loadAsync(base64, { base64: true });
  const body = await zip.file("word/document.xml").async("string");
  assert.equal(filename, "S3-history-exam-question-paper-en.docx");
  assert.match(body, /8:20 am – 9:00 am/);
  assert.match(body, /Full mark:.*>50<\/w:t>/);
  assert.match(body, /This paper consists of six sections/);
  assert.match(body, /Write all answers on the answer sheet/);
  assert.doesNotMatch(body, /MC answer sheet/);
  assert.equal(draft.sections[0].questions.length, 12);
  assert.equal(draft.sections[0].questions[9].singleColumn, true);
  assert.match(body, /Germany and Britian.*questions 6-7.*Kaiser William II.*questions 9-10.*Professor Haeckel.*Table A: Extreme nationalist ideas.*Table B: Flags.*Figure C: Map of Europe/);
  assert.equal(body.match(/<w:pageBreakBefore/g).length, 6);
  assert.equal((body.match(/\[Insert (?:photo|figure or map) here\]/g) ?? []).length, 6);
  assertPlainPhotoPlaceholders(body, 6);
  assert.match(body, /Section F: Data-Based Questions.*1\. Study Source A.*\(9 marks\).*2\. Study Source B.*\(11 marks\)/);
  // PDF v2 body text in reading order, excluding whitespace and labels inside the map and cartoon.
  const text = Array.from(body.matchAll(/<w:t\b[^>]*>([^<]*)<\/w:t>/g), match => match[1])
    .join("").replace(/\[Insert (?:photo|figure or map) here\]|\s/g, "");
  assert.match(text, /ClassNo\.:/);
  assert.match(text, /\(20marks\)Answerthefollowingquestionsincompletesentences/);
  // The PDF leaves out the colon and the plural; both are corrected in the generator.
  const original = text.replace("ClassNo.:", "ClassNo.")
    .replace("(20marks)Answerthefollowingquestionsin", "(20marks)Answerthefollowingquestionin");
  assert.equal(require("node:crypto").createHash("sha256").update(original).digest("hex"),
    "ade2938959c0e5d7cb2f20c23756765fa68c802986c3ae1a775fb91ab660ed99");
});

test("the standard DBQ instruction follows the number of sets; other wording is kept", async () => {
  const set = { marks: "", sources: [{ extract: "Text" }], questions: [{ prompt: "Why?", marks: "3", subquestions: [] }] };
  const section = { ...dbq, type: "dbq" };
  const typed = "Answer the following question in complete sentences.";
  assert.match((await word([{ ...section, dbqSets: [set] }], false)).body, />Answer the following question in complete sentences\.</);
  assert.match((await word([{ ...section, instruction: typed, dbqSets: [set, set] }], false)).body,
    />Answer the following questions in complete sentences\.</);
  const { body } = await word([{ ...section, instruction: "Use full sentences.", dbqSets: [set, set] }], false);
  assert.match(body, />Use full sentences\.</);
  assert.doesNotMatch(body, /Answer the following/);
});

test("Word cover totals marks and routes sections to the correct answer sheets", async () => {
  const { body, filename, footer } = await word([mc, matching, dbq], true);
  assert.match(filename, /-draft-en\.docx$/);
  assert.match(body, /Second Term Examination \(2025-2026\)/);
  assert.match(body, /9:50 am – 10:50 am/);
  assert.match(body, /1\u00a0hour/);
  assert.match(body, /Full mark:.*>14<\/w:t>/);
  assert.match(body, /This paper consists of three sections/);
  assert.match(body, /Attempt Sections A and B \(Questions 1 – 4\) on the MC answer sheet\./);
  assert.match(body, /Attempt Section C on the answer sheet\./);
  assert.match(body, /Section B: Matching \(3 marks\)/);
  assert.match(body, /Draft: Add questions for this section in Word\./);
  assert.match(footer, /2025-2026 \/ Second Term Examination \/ S3 \/ HIST \/ QP/);
  assert.match(footer, /NUMPAGES/);
});

test("MC-only export indents Roman-labelled statements and lays out A/B above C/D", async () => {
  const { body, filename } = await word([mc], false);
  assert.doesNotMatch(filename, /-draft-/);
  assert.match(body, /This paper consists of one section\./);
  assert.match(body, /Attempt all sections on the answer sheet\./);
  assert.doesNotMatch(body, /MC answer sheet/);
  assert.match(body, /Which statements are correct\?.*w:left="900" w:hanging="480".*>\(i\)<\/w:t>.*>First statement<\/w:t>/);
  assert.match(body, />\(ii\)<\/w:t>.*>Second statement<\/w:t>/);
  assert.doesNotMatch(body, />\(1\) First statement<\/w:t>/);
  assert.match(body, /<w:tr>[^]*Option alpha[^]*Option beta[^]*<\/w:tr><w:tr>[^]*Option gamma[^]*Option delta[^]*<\/w:tr>/);
});

test("MC export normalizes pasted labels and option references without rewriting parenthesized years", async () => {
  const labelled = {
    ...question,
    prompt: "Which statements are correct?\n(1) First statement\n(II) Second statement\nThird statement\n(iv) Fourth statement",
    options: ["(1) and (3) only", "(ii) and (4) only", "Events in (1918)", "None"]
  };
  const { body } = await word([{ ...mc, questions: [labelled] }], false);
  assert.match(body, />\(i\)<.*>First statement<.*>\(ii\)<.*>Second statement<.*>\(iii\)<.*>Third statement<.*>\(iv\)<.*>Fourth statement</);
  assert.match(body, />A\.<.*>\(i\) and \(iii\) only<.*>B\.<.*>\(ii\) and \(iv\) only<.*>C\.<.*>Events in \(1918\)</);
});

test("stacked MC options continue numbering after another MC answer sheet section", async () => {
  const section = { ...mc, questions: [{ ...question, singleColumn: true }] };
  const { body } = await word([matching, section], true);
  assert.match(body, />4\.<\/w:t>[^]*>Which statements are correct\?/);
  const options = body.slice(body.indexOf("Second statement"), body.indexOf("END OF PAPER"));
  assert.doesNotMatch(options, /<w:tbl>/);
  assert.match(options, />A\.<\/w:t>[^]*Option alpha[^]*>D\.<\/w:t>[^]*Option delta/);
});

test("export reports missing options and missing MC answer sheet question counts", async () => {
  await assert.rejects(word([{ ...mc, questions: [{ ...question, options: ["", "B", "C", "D"] }] }], true),
    /Section A, question 1, option A/);
  await assert.rejects(word([mc, { ...matching, questionCount: "" }], true), /Section B MC answer sheet question count/);
  await assert.doesNotReject(word([mc, { ...matching, questionCount: "" }], false));
});

test("the cover uses the timetable for each junior form without assigning mock durations", async () => {
  const { juniorExamDuration } = await import("../../src/features/marking-scheme/markingSchemeModel.js");
  for (const form of ["S1", "S2", "S3"]) {
    assert.equal(juniorExamDuration(form, "First Term Uniform Test"), "40");
    assert.equal(juniorExamDuration(form, "Second Term Test"), "40");
    for (const title of ["First Term Examination", "Second Term Examination"]) {
      assert.equal(juniorExamDuration(form, title), form === "S2" ? "45" : "60");
    }
    for (const title of ["Pre-Mock Examination", "Mock Examination", "custom"]) {
      assert.equal(juniorExamDuration(form, title), "");
    }
  }
});

test("shared source and legacy inline photos export as editable placeholders in the right positions", async () => {
  const illustrated = {
    ...question, photo, continuation: "Now consider these.",
    source: { span: 2, instruction: "Read and answer {questions}.", extract: "First line\n\nLast line", photoPlaceholder: true }
  };
  const { body } = await word([{ ...mc, questions: [illustrated, question] }], true);
  const content = body.slice(body.indexOf("Read and answer"));
  assert.match(content, /^Read and answer questions 1–2\./);
  assert.match(content, /First line.*Last line.*\[Insert photo here\].*>1\.<.*Which statements.*\[Insert photo here\].*Now consider these.*>\(i\)<.*Option alpha/);
  assert.doesNotMatch(content, /<w:drawing>/);
  assert.equal(content.match(/First line/g).length, 1);
});

test("matching counts only numbered items across columns, tables and figures with or without an MC sheet", async () => {
  const section = {
    ...matching, type: "matching", matching: [
      { kind: "columns", title: "Events", rightTitle: "Countries", items: [{ text: "First event" }],
        answers: [{ text: "First country" }, { text: "Second country" }] },
      { kind: "table", labels: "numbers", columns: 2, items: [{ text: "Second event" }, { photoPlaceholder: true }] },
      { kind: "table", labels: "letters", columns: 2, items: [{ text: "First choice" }, { text: "Second choice" }] },
      { kind: "figure", title: "Map of Europe" }
    ]
  };
  for (const useSheet of [true, false]) {
    const { body, filename } = await word([mc, section], useSheet);
    assert.doesNotMatch(filename, /draft/);
    const part = body.slice(body.indexOf("Section B: Matching"));
    assert.match(part, /Events.*Countries/);
    assert.match(part, useSheet ? />2\.<.*First event.*>3\.<.*Second event.*>4\.</ : />1\.<.*First event.*>2\.<.*Second event.*>3\.</);
    assert.match(part, /\[Insert photo here\].*>A\.<.*First choice.*>B\.<.*Second choice.*Map of Europe.*\[Insert figure or map here\]/);
    assert.doesNotMatch(part, /<w:drawing>/);
    if (useSheet) assert.match(body, /Questions 1 – 4/);
    else assert.match(body, /Attempt all sections on the answer sheet/);
  }
});

test("linked matching layouts share an automatic instruction; a new set uses its own instruction", async () => {
  const table = (labels, text) => ({ kind: "table", labels, columns: 1, items: [{ text }] });
  const section = {
    ...matching, type: "matching", matching: [
      table("numbers", "First set question"),
      table("letters", "First set choice"),
      { ...table("numbers", "Second set question"), startsNewSet: true, reuseChoices: true },
      { kind: "figure", photo },
      { ...table("numbers", "Third set question"), startsNewSet: true, instruction: "Use the glossary provided." }
    ]
  };
  const { body } = await word([mc, section], true);
  const first = "Match each item in Table A with the correct item in Table B.";
  const second = "Match each item in Table C with the correct label in Figure D. Labels in Figure D may be used more than once.";
  const from = body.indexOf(first);
  const next = body.indexOf(second);
  const last = body.indexOf("Use the glossary provided.");
  assert.ok(from > 0 && from < body.indexOf("First set question") && body.indexOf("First set choice") < next);
  assert.ok(next > 0 && next < body.indexOf("Second set question") && body.indexOf("Second set question") < last);
  assert.ok(last > 0 && last < body.indexOf("Third set question"));
  assert.equal(body.match(/may be used more than once/g).length, 1);
  assert.match(body, />2\.<.*First set question.*>3\.<.*Second set question.*>4\.<.*Third set question/);
});

test("paired columns force a new set on both sides even in drafts with no saved boundaries", async () => {
  const table = (labels, text) => ({ kind: "table", labels, columns: 1, items: [{ text }] });
  const section = { ...matching, type: "matching", matching: [
    table("numbers", "Before question"), table("letters", "Before choice"),
    { kind: "columns", items: [{ text: "Standalone question" }], answers: [{ text: "Standalone choice" }] },
    table("numbers", "After question"), { kind: "figure" }
  ] };
  const { body } = await word([section], false);
  assert.match(body, /item in Table A with the correct item in Table B\..*Before question.*item in Column C with the correct choice in Column D\..*Standalone question.*item in Table E with the correct label in Figure F\..*After question/);
});

test("Word headings share letters across matching sets and replace repeated legacy column defaults", async () => {
  const pair = { kind: "columns", title: "Column A", rightTitle: "Column B",
    items: [{ text: "Question" }], answers: [{ text: "Choice" }] };
  const section = { ...matching, type: "matching", matching: [
    pair,
    { kind: "table", labels: "numbers", items: [{ text: "Table question" }] },
    { kind: "table", labels: "letters", items: [{ text: "Table choice" }] },
    pair
  ] };
  const { body } = await word([section], false);
  const headings = [...body.matchAll(/>(Column [A-Z]+|Table [A-Z]+)<\/w:t>/g)].map(match => match[1]);
  assert.deepEqual(headings, ["Column A", "Column B", "Table C", "Table D", "Column E", "Column F"]);
  assert.match(body, /Match each item in Column E with the correct choice in Column F\./);
});

test("Word sequences and lettered blanks use their own numbering and the regular answer sheet", async () => {
  const sequence = { type: "chronology", title: "Sequencing", marks: "2", onMcSheet: true, written: [
    { topic: "Early voyages", events: ["First voyage", "Third voyage", "Second voyage"] }
  ] };
  const blanks = { type: "blanks", title: "Fill-in-the-blanks", marks: "3", onMcSheet: true, written: [
    { statement: "From [blank] to [blank]." },
    { statement: "They arrived in [blank]." }
  ] };
  const { body, filename } = await word([mc, sequence, blanks], true);
  assert.doesNotMatch(filename, /-draft-/);
  assert.match(body, /Attempt Sections B and C on the answer sheet/);
  assert.match(body, /earliest to latest.*>1\.<.*<w:b\/>.*Early voyages.*>A\.<.*First voyage.*>B\.<.*Third voyage.*>C\.<.*Second voyage/);
  assert.match(body, /lettered blank.*>1\.<.*From .*<w:u w:val="single"\/>.*\(A\).* to .*<w:u w:val="single"\/>.*\(B\).*>2\.<.*They arrived in.*<w:u w:val="single"\/>.*\(C\)/);
  assert.doesNotMatch(body, /\[blank\]/);
  await assert.rejects(word([{ ...sequence, written: [{ ...sequence.written[0], events: ["A", "B", ""] }] }], false),
    /question 1, event C/);
  await assert.rejects(word([{ ...blanks, written: [{ statement: "No marker." }] }], false), /question 1: add at least one/);
});

test("short questions export numbered prompts, instructions and right-tabbed marks on the regular answer sheet", async () => {
  const short = { type: "short", title: "Short Questions", marks: "6", onMcSheet: true, written: [
    { prompt: "Give a reason.", marks: "3" },
    { prompt: "Explain the similarity and difference.", marks: "(Similarity: 1 mark; Difference: 2 marks)" }
  ] };
  const { body, filename } = await word([mc, short], true);
  assert.doesNotMatch(filename, /-draft-/);
  assert.match(body, /Attempt Section B on the answer sheet/);
  assert.match(body, /Short Questions \(6 marks\).*Answer the following questions in complete sentences/);
  const rows = [...body.slice(body.indexOf("Short Questions")).matchAll(/<w:tr>.*?<\/w:tr>/g)].map(match => match[0]);
  assert.equal(rows.length, 2);
  assert.match(rows[0], />1\.<.*<w:tab w:val="right" w:pos="9326".*>Give a reason\.<.*<w:tab\/>.*>\(3\u00a0marks\)</);
  assert.match(rows[1], />2\.<.*<w:tab w:val="right" w:pos="9326".*>Explain the similarity and difference\.<.*<w:tab\/>.*>\(Similarity:\u00a01\u00a0mark;\u00a0Difference:\u00a02\u00a0marks\)</);
  const single = await word([{ ...short, written: [short.written[0]] }], false);
  assert.match(single.body, /Answer the following question in complete sentences/);
  await assert.rejects(word([{ ...short, written: [{ prompt: "", marks: "3" }] }], false), /Section A, question 1 prompt/);
});

test("junior DBQs export each set's numbered instructions, inline source descriptions and grouped questions", async () => {
  const prompt = (prompt, marks = "", subquestions = []) => ({ prompt, marks, subquestions });
  const section = {
    ...dbq, type: "dbq", marks: "18", onMcSheet: true, dbqSets: [
      {
        marks: "14",
        sources: [
          { description: "A newspaper cartoon.", photoPlaceholder: true,
            caption: "Cartoon caption\nCaption credit", glossary: "*alliance: an agreement between countries." },
          { description: "From a diary.", extract: "A boxed extract.\nSecond line.", glossary: "*diary: a personal record." }
        ],
        questions: [
          prompt("", "", [{ prompt: "Describe the cartoon.", marks: "2" }, { prompt: "Explain its message.", marks: "3" }]),
          prompt("Compare the sources.", "4"),
          prompt("Explain the historical context.", "2"),
          prompt("Evaluate the diary.", "3")
        ]
      },
      {
        marks: "4",
        sources: [{ description: "From a speech.", extract: "An extract for set two." }],
        questions: [prompt("Explain the viewpoint.", "4")]
      }
    ]
  };
  const { body, filename } = await word([mc, section], true);
  assert.doesNotMatch(filename, /-draft-/);
  assert.match(body, /Attempt Section A \(Question 1\) on the MC answer sheet\..*Attempt Section B on the answer sheet\./);
  const content = body.slice(body.indexOf("Section B:"));
  const firstSet = content.slice(0, content.indexOf("2. Study"));
  const secondSet = content.slice(content.indexOf("2. Study"));
  assert.match(firstSet, /1\. Study Sources A and B and answer questions \(a\) to \(d\)\. \(14 marks\)/);
  assert.match(firstSet, /<w:b\/>[^<]*(?:<w:bCs\/>)?<\/w:rPr><w:t[^>]*>Source A:<\/w:t><\/w:r><w:r><w:t[^>]*> A newspaper cartoon\.<\/w:t>.*\[Insert photo here\]/);
  const caption = firstSet.match(/<w:p>.*?<\/w:p>/g).find(paragraph => paragraph.includes("Cartoon caption"));
  assert.match(caption, /<w:jc w:val="center"\/>.*>Cartoon caption<.*<w:br\/><w:t[^>]*>Caption credit</);
  assert.match(firstSet, /\[Insert photo here\].*Cartoon caption.*Caption credit.*\*alliance: an agreement between countries\..*Source B:/);
  assert.match(firstSet, /Source B:<\/w:t><\/w:r><w:r><w:t[^>]*> From a diary\.<\/w:t>.*<w:tcBorders>.*A boxed extract\..*Second line\..*<\/w:tbl>.*\*diary: a personal record\..*>\(a\)\(i\)</);
  assert.match(firstSet, />\(a\)\(i\)<.*Describe the cartoon\..*>\(2\u00a0marks\)<.*>\(a\)\(ii\)<.*Explain its message\..*>\(b\)<.*>\(c\)<.*>\(d\)<.*Evaluate the diary/);
  assert.doesNotMatch(firstSet, />\(a\)</);
  assert.match(secondSet, /2\. Study Source C and answer question \(a\)\. \(4 marks\).*Source C:.*>\(a\)<.*Explain the viewpoint/);
});

test("junior DBQ export reports missing content and rejects a third source", async () => {
  const section = {
    ...dbq, type: "dbq", dbqSets: [{
      sources: [{ description: "From a speech." }],
      questions: [{ prompt: "", subquestions: [{ prompt: "", marks: "3" }] }]
    }]
  };
  await assert.rejects(word([section], false), /DBQ set 1, source 1: enter an extract or reserve space for a photo/);
  section.dbqSets[0].sources[0].photoPlaceholder = true;
  await assert.rejects(word([section], false), /DBQ set 1, question \(a\)\(i\)/);
  section.dbqSets[0].sources.push({ extract: "Second" }, { extract: "Third" });
  await assert.rejects(word([section], false), /Invalid DBQ sources, or too many entries/);
});

test("short-question marks are compulsory only when the section contains multiple questions", async () => {
  const prompt = { prompt: "Describe one consequence.", marks: "" };
  const section = { type: "short", title: "Short Questions", marks: "3", onMcSheet: false, written: [prompt] };
  await assert.doesNotReject(word([section], false));
  await assert.rejects(word([{ ...section, written: [{ ...prompt, marks: "1" }, prompt] }], false),
    /Section A, question 2: enter the marks/);
});

test("junior DBQ export requires marks for standalone questions and subquestions", async () => {
  const empty = { prompt: "Explain the viewpoint.", marks: "()", subquestions: [] };
  const section = { ...dbq, type: "dbq", dbqSets: [{
    sources: [{ extract: "A brief extract." }], questions: [empty]
  }] };
  await assert.rejects(word([section], false), /DBQ set 1, question \(a\): enter the marks/);
  section.dbqSets[0].questions = [{ prompt: "Consider the extract.", subquestions: [
    { prompt: "Identify the speaker.", marks: "1" }, empty
  ] }];
  await assert.rejects(word([section], false), /DBQ set 1, question \(a\)\(ii\): enter the marks/);
});
