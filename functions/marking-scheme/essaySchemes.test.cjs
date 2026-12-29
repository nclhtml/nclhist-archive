"use strict";

const assert = require("node:assert/strict");
const { before, test } = require("node:test");
const { PDFDocument } = require("pdf-lib");
const JSZip = require("jszip");

const root = "poe_private/essay_references/";
const bookPath = "skillbooks_private/test-book.pdf";
const book = { id: "test-book", path: bookPath, pageCount: 4 };
const config = {
  books: { essay: { en: book, zh: book } },
  sections: { essay: [{ id: "compare", titleEn: "Comparison", en: "4, 2", zh: "4, 2" }] }
};
const records = new Map([["skillbook_private/config", config]]);
const files = new Map();
const reads = [];
const bucket = {
  file(path) {
    return {
      getMetadata: async () => [{ size: files.get(path).length, generation: "1" }],
      download: async () => {
        reads.push(path);
        return [files.get(path)];
      }
    };
  },
  getFiles: async ({ prefix }) => [[...files.keys()]
    .filter(name => name.startsWith(prefix)).map(name => ({ name }))]
};

function reference(path) {
  return {
    get: async () => ({ exists: records.has(path), data: () => records.get(path) }),
    set: async value => records.set(path, { ...records.get(path), ...value }),
    collection: () => ({})
  };
}

const adminPath = require.resolve("firebase-admin");
const cachedAdmin = require.cache[adminPath];
require.cache[adminPath] = {
  exports: {
    storage: () => ({ bucket: () => bucket }),
    firestore: () => ({
      doc: reference,
      collection: path => ({ doc: id => reference(`${path}/${id}`) })
    })
  }
};
const { handleEssayAction } = require("./essaySchemes.cjs");
const { markingSchemeApi } = require("./api.cjs");
if (cachedAdmin) require.cache[adminPath] = cachedAdmin;
else delete require.cache[adminPath];

before(async () => {
  const source = await PDFDocument.create();
  for (const width of [100, 200, 300, 400]) source.addPage([width, 500]);
  files.set(bookPath, Buffer.from(await source.save()));
  const notes = await PDFDocument.create();
  notes.addPage();
  const singlePage = Buffer.from(await notes.save());
  for (const lang of ["en", "zh"]) {
    files.set(`${root}${lang}/notes/topic.pdf`, singlePage);
    files.set(`${root}${lang}/rubrics/compare-type/1.pdf`, singlePage);
    files.set(`${root}${lang}/rubrics/compare-type/2.pdf`, singlePage);
  }
});

const input = {
  type: "compare-type",
  question: "Compare A and B.",
  topic: "topic",
  language: "en",
  consent: true,
  jobId: "12345678-1234-1234-1234-123456789abc"
};
const rubric = { rows: ["A", "B", "C", "D", "E", "E/F", "F", "U"]
  .map(band => ({ band, criteria: `Criteria for ${band}` })) };
const point = text => ({ text, page: 1, quote: "A historical fact" });
const english = size => Array(size).fill("evidence").join(" ");
const chinese = size => `${"史".repeat(size - 1)}， 史。`;

function mockPoe(reply) {
  const messages = [];
  return {
    messages,
    acquireLock: async () => async () => {},
    reserveAttempt: async () => {},
    fetch: async (_url, options) => {
      messages.push(JSON.parse(options.body).messages[0].content);
      return {
        ok: true,
        json: async () => ({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(reply) } }] })
      };
    }
  };
}

async function saveMatch(language) {
  const { sections } = await handleEssayAction({ action: "list", language }, {});
  const { id: sectionId, revision } = sections[0];
  await handleEssayAction({ ...input, action: "saveSkillMatch", language, sectionId, revision }, {});
  return { sectionId, revision };
}

test("rubric request does not need notes or a match and accepts only rubric rows", async () => {
  const poe = mockPoe(rubric);
  reads.length = 0;
  const result = await handleEssayAction({ ...input, topic: undefined, action: "generateRubric" }, poe);
  assert.equal(result.valid, true);
  assert.equal(result.draft.criteria.length, 8);
  assert.equal(result.draft.points, undefined);
  assert.deepEqual(reads, [`${root}en/rubrics/compare-type/1.pdf`, `${root}en/rubrics/compare-type/2.pdf`]);
  assert.deepEqual(poe.messages[0].slice(1).map(item => item.file.filename), ["rubric-1.pdf", "rubric-2.pdf"]);
  const mixed = await handleEssayAction({
    ...input, action: "checkRubric", rawText: JSON.stringify({ ...rubric, points: [] })
  }, poe);
  assert.equal(mixed.valid, false);
  assert.equal(poe.messages.length, 1);
});

test("points request uses only notes and the matched physical pages in configured order", async () => {
  const match = await saveMatch("en");
  reads.length = 0;
  const poe = mockPoe({ points: [point(english(40)), point(english(41))] });
  const result = await handleEssayAction({ ...input, ...match, action: "generatePoints" }, poe);
  assert.deepEqual(result.draft.points, [point(english(40))]);
  assert.match(result.draft.warnings[0], /40 words/);
  assert.equal(result.draft.criteria, undefined);
  assert.deepEqual(reads, [`${root}en/notes/topic.pdf`, bookPath]);
  const attachments = poe.messages[0].slice(1).map(item => item.file);
  assert.deepEqual(attachments.map(file => file.filename), ["revision-notes.pdf", "essay-skill-book-excerpt.pdf"]);
  const excerpt = await PDFDocument.load(Buffer.from(attachments[1].file_data.split(",")[1], "base64"));
  assert.deepEqual(excerpt.getPages().map(page => page.getWidth()), [400, 200]);
});

test("edited Chinese AI JSON enforces the inclusive limit without contacting Poe", async () => {
  const match = await saveMatch("zh");
  const request = { ...input, ...match, action: "checkPoints", language: "zh" };
  const poe = mockPoe();
  const result = await handleEssayAction({
    ...request, rawText: JSON.stringify({ points: [point(chinese(80)), point(chinese(81))] })
  }, poe);
  assert.deepEqual(result.draft.points, [point(chinese(80))]);
  assert.match(result.draft.warnings[0], /80 characters/);
  assert.equal(poe.messages.length, 0);
});

test("a missing or stale skill-book match fails before Poe is called", async () => {
  const match = await saveMatch("en");
  const poe = mockPoe();
  for (const payload of [{ ...match, type: "not-matched" }, { ...match, revision: "stale" }]) {
    await assert.rejects(handleEssayAction({ ...input, ...payload, action: "generatePoints" }, poe),
      { code: "failed-precondition" });
  }
  await assert.rejects(handleEssayAction({ ...input, action: "generateFinishedRubric" }, poe),
    { code: "failed-precondition" });
  assert.equal(poe.messages.length, 0);
});

test("an invalid configured range is reported without disabling rubric drafts", async () => {
  const section = config.sections.essay[0];
  const original = section.en;
  section.en = "400";
  try {
    const listing = await handleEssayAction({ action: "list", language: "en" }, {});
    assert.equal(listing.sections.length, 0);
    assert.match(listing.issues[0], /400/);
    assert.equal(listing.types.find(type => type.id === input.type).ready, true);
  } finally {
    section.en = original;
  }
});

test("manual Word export works without references and allows a point above the AI limit", async () => {
  const result = await handleEssayAction({
    action: "word",
    language: "en",
    partB: true,
    heading: "2026-27 History S5 Quiz 4",
    entries: [{
      number: 2,
      question: input.question,
      criteria: rubric.rows.map(row => row.criteria),
      points: [{ text: english(60), page: 1, quote: "Citation only, not for Word" }]
    }, {
      number: 3,
      question: "Explain C.",
      criteria: rubric.rows.map(row => row.criteria),
      points: []
    }]
  }, {});
  assert.equal(result.filename, "part-b-essay-marking-scheme-en.docx");
  const doc = await JSZip.loadAsync(result.base64, { base64: true });
  const xml = await doc.file("word/document.xml").async("string");
  assert.ok(xml.includes("2026-27 History S5 Quiz 4"));
  assert.ok(xml.includes(english(60)));
  assert.ok(!xml.includes("Citation only, not for Word"));
  assert.ok(xml.includes("Criteria for E/F"));
  assert.ok(xml.includes("Explain C."));
  const rubricColumns = [...xml.matchAll(/<w:gridCol w:w="(\d+)"\/>/g)]
    .slice(0, 3).map(([, width]) => Number(width));
  assert.equal(rubricColumns.reduce((sum, width) => sum + width, 0), 9746);
  assert.ok(rubricColumns[1] - 180 >= 1300, "Allow 65pt of text after cell padding for the English heading");
});

test("essay transcription accepts partial rubrics and original lengthy points without citations", async () => {
  const rawText = JSON.stringify({
    essays: [{
      number: 2,
      question: "",
      criteria: ["- First criterion\n- Second criterion", "", "", "", "", "", "", ""],
      points: [{ heading: "Other factors", text: english(60), quote: "Not editor content" }]
    }]
  });
  const result = await handleEssayAction({ action: "checkImport", language: "en", rawText }, {});
  assert.deepEqual(result.essays, [{
    number: 2,
    question: "",
    criteria: ["- First criterion\n- Second criterion", "", "", "", "", "", "", ""],
    points: [{ heading: "Other factors", text: english(60) }]
  }]);

  const { essays } = JSON.parse(rawText);
  await assert.rejects(handleEssayAction({
    action: "checkImport",
    language: "en",
    rawText: JSON.stringify({ essays: [...essays, ...essays] })
  }, {}), { code: "invalid-argument" });
});

const teacher = "teacher@example.invalid";
const teacherContext = { auth: { token: { email: teacher, email_verified: true } } };
records.set(`user_roles/${teacher}`, { role: "admin" });

test("junior question paper downloads without a marking scheme or answer key", async () => {
  const { base64, filename } = await markingSchemeApi.run({
    action: "exportJuniorExam",
    cover: {
      form: "S3", schoolEn: "Example School", termEn: "Second Term Examination",
      academicYear: "2026-2027", durationHours: "1", durationMinutes: "0"
    },
    useMcSheet: false,
    sections: [{
      type: "mc", title: "Multiple-choice Questions", marks: "1", onMcSheet: false,
      questions: [{ prompt: "Which happened first?", options: ["A", "B", "C", "D"], singleColumn: false }]
    }]
  }, teacherContext);
  const zip = await JSZip.loadAsync(base64, { base64: true });
  const body = await zip.file("word/document.xml").async("string");
  assert.match(filename, /S3-history-exam-question-paper-en\.docx$/);
  assert.match(body, /Which happened first\?/);
  assert.doesNotMatch(body, /Suggested Answer|Marking Scheme/);
});

function examRequest(setup, language) {
  const count = { two: 2, twoEssay: 2, fourDbq: 4, essayPaper: 0 }[setup];
  const sections = Array.from({ length: count }, (_, i) => ({ id: `dbq-${i + 1}` }));
  const exam = {
    setup, form: "S5", academicYear: "2026-2027",
    schoolEn: "Example School", schoolZh: "示範學校",
    termEn: "First Term Uniform Test", termZh: "上學期統一測驗",
    essayAttempts: "1", essayMarks: "25",
    essays: [{ en: "First essay", zh: "第一題論述" }, { en: "Second essay", zh: "第二題論述" }]
  };
  return {
    action: "exportExam", kind: "scheme", language, exam,
    paper: { sections },
    paperBlocks: sections.map(({ id }) => ({ paperSectionId: id, marks: "15" })),
    blocks: sections.map((_, i) => ({
      number: String(i + 1), part: "a", sub: "", marks: "15",
      question: `DBQ text ${i + 1}`, questionZh: `資料題題目 ${i + 1}`, levels: []
    })),
    essaySchemes: exam.essays.map(() => ({
      criteria: rubric.rows.map(row => row.criteria),
      points: [{ heading: "Other factors", text: "A suggested point" }]
    }))
  };
}

test("exam marking scheme includes the correct parts, paper labels and page fields in both languages", async () => {
  for (const language of ["en", "zh"]) {
    for (const setup of ["two", "twoEssay", "fourDbq", "essayPaper"]) {
      const { base64, filename } = await markingSchemeApi.run(examRequest(setup, language), teacherContext);
      const doc = await JSZip.loadAsync(base64, { base64: true });
      const xml = await doc.file("word/document.xml").async("string");
      const footer = await doc.file("word/footer1.xml").async("string");
      const zh = language === "zh";
      const paperNumber = { fourDbq: 1, essayPaper: 2 }[setup];
      const combined = setup === "twoEssay";
      const essays = combined || setup === "essayPaper";
      const dbqText = zh ? "資料題題目" : "DBQ text";
      const essayText = zh ? "第一題論述" : "First essay";
      assert.equal(xml.includes(zh ? "甲部：" : "Part A ("), combined);
      assert.equal(xml.includes(zh ? "乙部：" : "Part B ("), combined);
      assert.equal(xml.includes(dbqText), setup !== "essayPaper");
      assert.equal(xml.includes(`${dbqText} 4`), setup === "fourDbq");
      assert.equal(xml.includes(essayText), essays);
      assert.equal(xml.includes("Other factors"), essays);
      assert.equal(xml.includes("Criteria for E/F"), essays);
      assert.ok(xml.includes(zh ? "參考答案" : "Suggested Answer"));
      assert.ok(footer.includes(zh ? "參考答案" : "AK(EMI)"));
      assert.match(footer, /<w:tab\/>/);
      assert.match(footer, />PAGE<\/w:instrText>/);
      assert.match(footer, />NUMPAGES<\/w:instrText>/);
      if (combined) assert.ok(xml.indexOf(dbqText) < xml.indexOf(essayText));
      if (paperNumber) {
        assert.ok(xml.includes(!zh ? `Paper ${paperNumber}` : paperNumber === 1 ? "試卷一" : "卷二"));
        assert.ok(footer.includes(!zh ? `Paper ${paperNumber}` : paperNumber === 1 ? "卷一" : "卷二"));
        assert.ok(filename.includes(`-paper-${paperNumber}-`));
      } else {
        assert.doesNotMatch(footer, /Paper [12]|卷[一二]/);
      }
    }
  }
});

test("combined scheme refuses to return only the DBQs when essay schemes are missing", async () => {
  const request = examRequest("twoEssay", "en");
  delete request.essaySchemes;
  await assert.rejects(markingSchemeApi.run(request, teacherContext), /all essay questions/);
});

test("essay import renumbers a misprinted duplicate into the gap and warns", () => {
  const { normalizeEssayImport } = require("./essaySchemes.cjs");
  const essay = number => ({ number, question: `Q${number}`, criteria: Array(8).fill(""), points: [] });
  const result = normalizeEssayImport({ essays: [1, 2, 3, 4, 5, 5, 7].map(essay) });
  assert.deepEqual(result.essays.map(e => e.number), [1, 2, 3, 4, 5, 6, 7]);
  assert.equal(result.essays[5].question, "Q5");
  assert.match(result.warnings[0], /imported as Essay 6/);
  assert.throws(() => normalizeEssayImport({ essays: [1, 1, 2].map(essay) }), /distinct question number/);
});
