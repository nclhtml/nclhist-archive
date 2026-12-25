"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");

const rows = new Map();
const snapshot = data => ({ exists: Boolean(data), data: () => data });
const reference = key => ({
  key, get: async () => snapshot(rows.get(key)),
  collection: name => ({ doc: id => reference(`${key}/${name}/${id}`) })
});
const firestore = Object.assign(() => ({
  doc: () => ({ collection: () => ({}) }),
  collection: name => ({
    doc: owner => ({
      get: async () => snapshot(name === "user_roles" && owner === "teacher@example.invalid"
        ? { role: "admin" } : undefined),
      collection: slots => {
        const prefix = `${name}/${owner}/${slots}/`;
        return {
          doc: id => reference(prefix + id),
          select: (...fields) => ({
            get: async () => ({
              docs: [...rows].filter(([key]) => key.startsWith(prefix) && !key.slice(prefix.length).includes("/")).map(([key, data]) => ({
                id: key.slice(prefix.length),
                data: () => Object.fromEntries(fields.filter(field => field in data).map(field => [field, data[field]]))
              }))
            })
          })
        };
      }
    })
  }),
  runTransaction: callback => callback({
    get: ref => ref.get(),
    set: (ref, data) => rows.set(ref.key, data),
    delete: ref => rows.delete(ref.key)
  })
}), { FieldValue: { serverTimestamp: () => ({ toMillis: () => 123 }) } });

const adminPath = require.resolve("firebase-admin");
const previous = require.cache[adminPath];
require.cache[adminPath] = { exports: { firestore, storage: () => ({ bucket: () => ({}) }) } };
const { markingSchemeApi } = require("./api.cjs");
if (previous) require.cache[adminPath] = previous;
else delete require.cache[adminPath];

const action = (uid, type, data = {}) =>
  markingSchemeApi.run({ action: type, ...data }, {
    auth: { uid, token: { email: "teacher@example.invalid", email_verified: true } }
  });

const editor = {
  version: 1,
  activeTool: "markingScheme",
  languageMode: "both",
  paperLanguageChoice: "zh",
  paper: {
    worksheet: { enabled: true, level: "S4", academicYear: "2026-27", assessmentEn: "Quiz 2" },
    sections: [{ id: "group", topic: "History topic", sources: [{
      id: "source", type: "extract", extract: "Source paragraph", extractZh: "史料"
    }] }]
  },
  blocks: [{
    id: "question", paperSectionId: "group", paperQuestion: "Question wording", question: "Scheme wording",
    answerGroups: [{ id: "group-answer", answers: [{ id: "answer", text: "Suggested answer" }] }]
  }]
};
const essays = [{ id: "first-essay", en: "Essay question", zh: "題目" }];
const essaySchemes = {
  "first-essay:zh": { criteria: ["首段", "", "", "", "", "", "", ""], points: [{ text: "論點", heading: "標題" }] }
};

async function roundTrip(uid, document) {
  await action(uid, "saveDocument", { slot: 1, title: "Test draft", expectedVersion: "", document });
  return (await action(uid, "loadDocument", { slot: 1 })).document;
}

test("a combined exam retains the cover, separate DBQ wording and incomplete bilingual essay scheme", async () => {
  const saved = await roundTrip("senior", {
    version: 2, kind: "seniorExam", step: "scheme", editor,
    exam: { setup: "twoEssay", form: "S5", termEn: "First Term Examination", durationHours: "1",
      durationMinutes: "50", timingEn: "Break", essayMarks: "", essays },
    essaySchemes
  });
  assert.equal(saved.kind, "seniorExam");
  assert.equal(saved.step, "scheme");
  assert.equal(saved.exam.setup, "twoEssay");
  assert.equal(saved.exam.form, "S5");
  assert.equal(saved.exam.durationMinutes, "50");
  assert.equal(saved.exam.timingEn, "Break");
  assert.equal(saved.exam.essayMarks, "");
  assert.deepEqual(saved.exam.essays, essays);
  assert.deepEqual(saved.essaySchemes, essaySchemes);
  assert.equal(saved.editor.paper.sections[0].sources[0].extractZh, "史料");
  assert.equal(saved.editor.blocks[0].paperQuestion, "Question wording");
  assert.equal(saved.editor.blocks[0].question, "Scheme wording");
  assert.equal(saved.editor.blocks[0].answerGroups[0].answers[0].text, "Suggested answer");
});

test("DBQ and essay practice slots retain their kind, worksheet and language", async () => {
  const dbq = await roundTrip("dbq-practice", { version: 2, kind: "practiceDbq", step: "paper", editor });
  const essay = await roundTrip("essay-practice", {
    version: 2, kind: "practiceEssay", step: "essays", editor, essays, essaySchemes, essayLanguage: "zh"
  });
  assert.equal(dbq.kind, "practiceDbq");
  assert.equal(dbq.editor.paper.worksheet.assessmentEn, "Quiz 2");
  assert.equal(dbq.editor.paperLanguageChoice, "zh");
  assert.equal(essay.kind, "practiceEssay");
  assert.equal(essay.essayLanguage, "zh");
  assert.equal(essay.editor.paper.worksheet.enabled, true);
  assert.deepEqual(essay.essays, essays);
  assert.deepEqual(essay.essaySchemes, essaySchemes);
});

test("a junior MC draft retains an unfinished question, other sections and the section editing step", async () => {
  const junior = {
    titleChoice: "custom", customTitle: "Revision test", duration: "", useMcSheet: true,
    cover: { form: "S2", schoolEn: "Test School", academicYear: "2026-27", date: "", startTime: "" },
    sections: [
      { id: "part-a", type: "mc", title: "Multiple-choice Questions", marks: "10", onMcSheet: true,
        questionCount: "", questions: [{
          id: "q1", prompt: "Question?\nStatement", options: ["Alpha", "", "", ""], singleColumn: true
        }] },
      { id: "part-b", type: "matching", title: "Matching", marks: "", onMcSheet: true,
        questionCount: "5", questions: [] }
    ]
  };
  const document = { version: 2, kind: "juniorExam", step: "part-a", junior };
  assert.deepEqual(await roundTrip("junior", document), document);
  await assert.rejects(action("junior", "saveDocument", {
    slot: 2, title: "Invalid step", expectedVersion: "", document: { ...document, step: "deleted-part" }
  }), /Invalid editor step/);
});

test("older DBQ slots still load, remain private, and cannot be overwritten with a stale revision", async () => {
  rows.set("generator_documents/legacy/slots/1", { title: "Older save", json: JSON.stringify(editor), version: "original" });
  const { slots } = await action("legacy", "listDocuments");
  assert.equal(slots.length, 10);
  assert.equal(slots[0].kind, "legacyDbq");
  assert.equal((await action("legacy", "loadDocument", { slot: 1 })).document.version, 1);
  assert.equal((await action("other-admin", "listDocuments")).slots[0].occupied, false);
  await assert.rejects(action("other-admin", "loadDocument", { slot: 1 }), /empty/);
  await assert.rejects(action("legacy", "saveDocument", {
    slot: 1, title: "Overwrite", expectedVersion: "stale", document: editor
  }), /another tab/);
  assert.equal((await action("legacy", "loadDocument", { slot: 1 })).title, "Older save");
  await action("legacy", "deleteDocument", { slot: 1, expectedVersion: "original" });
  assert.equal((await action("legacy", "listDocuments")).slots[0].occupied, false);
});

test("large junior saves restore source photos and matching tables, then clean up parts on overwrite", async () => {
  const { makeJuniorExam, makeJuniorSection, makeMatchingBlock } =
    await import("../../src/features/marking-scheme/markingSchemeModel.js");
  const junior = makeJuniorExam();
  const photo = { data: Buffer.concat([Buffer.from([255, 216]), Buffer.alloc(80000), Buffer.from([255, 217])]).toString("base64"),
    width: 640, height: 480 };
  for (const question of junior.sections[0].questions) question.photo = photo;
  junior.sections[0].questions[0].source = { instruction: "Read this.", span: 2, extract: "Text", photo };
  const section = makeJuniorSection("matching");
  section.matching = ["columns", "table", "figure"].map(makeMatchingBlock);
  section.matching[1].items[0].photo = photo;
  section.matching[1].startsNewSet = true;
  section.matching[2].photo = photo;
  junior.sections.push(section);
  const document = { version: 2, kind: "juniorExam", step: section.id, junior };
  assert.deepEqual(await roundTrip("large", document), document);
  const key = "generator_documents/large/slots/1";
  assert.ok(rows.get(key).parts > 1);
  await action("large", "saveDocument", {
    slot: 1, title: "Small", expectedVersion: rows.get(key).version, document: editor
  });
  assert.ok(![...rows.keys()].some(path => path.startsWith(`${key}/parts/`)));
});

test("junior drafts restore reuse, placeholders, and unfinished written sections", async () => {
  const { makeJuniorExam, makeJuniorSection, makeMatchingBlock } =
    await import("../../src/features/marking-scheme/markingSchemeModel.js");
  const junior = makeJuniorExam();
  junior.sections[0].questions[0].source = { instruction: "", span: 1, extract: "", photoPlaceholder: true };
  const matching = makeJuniorSection("matching");
  matching.matching = [makeMatchingBlock("table")];
  matching.matching[0].reuseChoices = true;
  matching.matching[0].items[0].photoPlaceholder = true;
  const chronology = makeJuniorSection("chronology");
  chronology.written = [{ id: "seq", topic: "Early voyages", events: ["First voyage", "", "Second voyage"] }];
  const blanks = makeJuniorSection("blanks");
  blanks.written = [{ id: "statement", statement: "From [blank] to [blank]." }, { id: "unfinished", statement: "" }];
  const short = makeJuniorSection("short");
  short.written = [{ id: "short-1", prompt: "Explain the similarity and difference.", marks: "Similarity: 1 mark; Difference: 2 marks" },
    { id: "short-2", prompt: "", marks: "3" }];
  junior.sections.push(matching, chronology, blanks, short);
  const document = { version: 2, kind: "juniorExam", step: short.id, junior };
  assert.deepEqual(await roundTrip("junior-written", document), document);
});

test("the admin sample survives saving and loading with all six sections and page breaks", async () => {
  const { junior } = await action("sample", "loadJuniorSample");
  const document = { version: 2, kind: "juniorExam", step: junior.sections[5].id, junior };
  assert.deepEqual(await roundTrip("sample", document), document);
});

test("junior DBQ drafts retain captions, glossaries and unfinished questions", async () => {
  const { makeJuniorExam, makeJuniorSection } =
    await import("../../src/features/marking-scheme/markingSchemeModel.js");
  const junior = makeJuniorExam();
  const section = makeJuniorSection("dbq");
  section.dbqSets = [
    { id: "set-1", marks: "8", sources: [
      { id: "source-1", description: "A cartoon.", extract: "", caption: "An illustration\nCartoon credit",
        glossary: "*alliance: a formal agreement.", photoPlaceholder: true },
      { id: "source-2", description: "", extract: "A speech.", caption: "", glossary: "", photoPlaceholder: false }
    ], questions: [{
      id: "question-1", prompt: "Study both sources.", marks: "",
      subquestions: [{ id: "sub-1", prompt: "What do they show?", marks: "3" }, { id: "sub-2", prompt: "", marks: "" }]
    }] },
    { id: "set-2", marks: "", sources: [{ id: "source-3", description: "", extract: "", caption: "", glossary: "", photoPlaceholder: false }],
      questions: [{ id: "question-2", prompt: "", marks: "", subquestions: [] }] }
  ];
  junior.sections.push(section);
  const document = { version: 2, kind: "juniorExam", step: section.id, junior };
  assert.deepEqual(await roundTrip("junior-dbq", document), document);
});
