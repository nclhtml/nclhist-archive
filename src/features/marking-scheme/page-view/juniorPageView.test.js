import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

import { juniorAnswerSheet, juniorExportRequest, setJuniorTitle } from "../juniorSections.js";
import { makeJuniorExam, makeJuniorSection } from "../markingSchemeModel.js";
import {
  findPath, insertItem, insertOptions, insertSection, patchItem, removeItem, removeSection, updateSection
} from "./juniorEdits.js";
import {
  answerFlow, answerKey, answerTarget, clearScheme, findAnswerEntry, hasScheme, joinHintLine, MARKS, setHintLine,
  setSchemeAnswer, setSchemeRows, splitHintLine
} from "./juniorAnswers.js";
import { checkPaper, juniorCoverText } from "./juniorPaper.js";
import { layoutPages } from "./pageLayout.js";
import { recordEdit, redoEdit, startHistory, undoEdit } from "./useDraftHistory.js";

const require = createRequire(import.meta.url);
const functionsRequire = createRequire(new URL("../../../../functions/package.json", import.meta.url));
const { exportJuniorExamPaper } = require("../../../../functions/marking-scheme/juniorExamPaper.cjs");
const { juniorDraft } = require("../../../../functions/marking-scheme/generatorDocuments.cjs");
const JSZip = functionsRequire("jszip");

const sample = () => juniorDraft(require("../../../../functions/marking-scheme/s3UniformTest.json"));
const section = (draft, type) => draft.sections.find(item => item.type === type);
const errors = draft => checkPaper(draft).filter(issue => issue.level === "error");

async function wordText(draft, part = "word/document.xml") {
  const { base64 } = await exportJuniorExamPaper(juniorExportRequest(draft));
  const zip = await JSZip.loadAsync(base64, { base64: true });
  const xml = await zip.file(part).async("string");
  return Array.from(xml.matchAll(/<w:t\b[^>]*>([^<]*)<\/w:t>/g), match => match[1]).join("");
}

const exports = draft => exportJuniorExamPaper(juniorExportRequest(draft)).then(() => true, () => false);

test("page cover wording matches the Word file", async () => {
  const drafts = [
    sample(),
    { ...setJuniorTitle(sample(), "First Term Examination"), printStyle: undefined, duration: "61",
      useMcSheet: true, sections: sample().sections.map(item => ({ ...item, onMcSheet: true })),
      cover: { ...sample().cover, date: "2026-06-22", startTime: "11:00" } }
  ];
  for (const draft of drafts) {
    const flat = value => value.replace(/\s/g, "");
    const text = flat(await wordText(draft));
    const { title, date, duration, session, fullMark, instructions, end, footer } = juniorCoverText(draft);
    assert.ok(flat(await wordText(draft, "word/footer1.xml")).startsWith(flat(footer)), footer);
    for (const part of [title, date.day + date.suffix + date.rest, duration, session, fullMark, ...instructions, end]) {
      assert.ok(text.includes(flat(part)), `Word file is missing: ${part}`);
    }
  }
});

test("the check finds what the Word export would reject, and nothing in a complete paper", async () => {
  const draft = sample();
  assert.deepEqual(checkPaper(draft), []);
  const set = section(draft, "dbq").dbqSets[0];
  const edit = (type, id, patch) => patchItem(draft, section(draft, type).id, id, patch);
  const firstOf = (type, key) => section(draft, type)[key][0].id;
  const broken = [
    updateSection(draft, draft.sections[0].id, { marks: "" }),
    updateSection(draft, draft.sections[0].id, { title: " " }),
    { ...draft, duration: "" },
    { ...draft, cover: { ...draft.cover, startTime: "23:50" } },
    { ...draft, cover: { ...draft.cover, schoolEn: "" } },
    edit("mc", firstOf("mc", "questions"), { prompt: "\n" }),
    edit("mc", firstOf("mc", "questions"), { options: ["a", "", "c", "d"] }),
    edit("matching", section(draft, "matching").matching[0].items[0].id, { text: "" }),
    edit("chronology", firstOf("chronology", "written"), { events: ["a", "b", ""] }),
    edit("blanks", firstOf("blanks", "written"), { statement: "No gap" }),
    edit("short", firstOf("short", "written"), { prompt: "" }),
    edit("dbq", set.sources[0].id, { photoPlaceholder: false }),
    edit("dbq", set.questions[0].id, { marks: "" })
  ];
  for (const [i, item] of broken.entries()) {
    assert.equal(errors(item).length, 1, `case ${i}: ${JSON.stringify(errors(item))}`);
    assert.equal(await exports(item), false, `case ${i} should not export`);
  }
});

test("notes do not stop a download", async () => {
  const draft = sample();
  const noted = { ...draft, cover: { ...draft.cover, date: "", startTime: "" } };
  assert.deepEqual(checkPaper(noted).map(issue => issue.level), ["note", "note"]);
  assert.equal(await exports(noted), true);
});

test("a source keeps its questions when one is added or removed inside its range", () => {
  const draft = sample();
  const { id, questions } = section(draft, "mc");
  const shared = questions[5];
  const added = insertItem(draft, id, shared.id, "mc-question");
  const span = value => findPath(section(value, "mc"), shared.id)[0].item.source.span;
  assert.equal(span(added.draft), 3);
  assert.equal(section(added.draft, "mc").questions[6].id, added.id);
  assert.equal(span(removeItem(added.draft, id, added.id)), 2);
  assert.equal(span(insertItem(draft, id, questions[6].id, "mc-question").draft), 2);
});

test("every insert choice adds one editable item and leaves the original draft alone", () => {
  const draft = sample();
  const before = JSON.stringify(draft);
  const selected = {
    mc: section(draft, "mc").questions[0].id,
    matching: section(draft, "matching").matching[0].items[0].id,
    chronology: section(draft, "chronology").written[0].id,
    blanks: section(draft, "blanks").written[0].id,
    short: section(draft, "short").written[0].id,
    dbq: section(draft, "dbq").dbqSets[1].questions[0].id
  };
  for (const item of draft.sections) {
    for (const { kind, disabled } of insertOptions(item, selected[item.type])) {
      if (disabled || kind === "blank") continue;
      const result = insertItem(draft, item.id, selected[item.type], kind);
      assert.ok(result, kind);
      assert.equal(findPath(section(result.draft, item.type), result.id).at(-1).item.id, result.id, kind);
      assert.notEqual(JSON.stringify(result.draft), before, kind);
      juniorDraft(result.draft);
    }
  }
  assert.equal(JSON.stringify(draft), before);
});

test("a new layout goes after the whole matching set, so linked layouts stay together", () => {
  const draft = sample();
  const { id, matching } = section(draft, "matching");
  const result = insertItem(draft, id, matching[0].items[0].id, "match-table");
  const blocks = section(result.draft, "matching").matching;
  assert.deepEqual(blocks.slice(0, 3).map(block => block.id), matching.map(block => block.id));
  assert.equal(blocks.length, 4);
});

test("with only a section selected, Insert adds to its last set, question or table", () => {
  const draft = sample();
  const { id, dbqSets } = section(draft, "dbq");
  const options = insertOptions(section(draft, "dbq"), id);
  assert.deepEqual(options.filter(item => !item.disabled).map(item => item.kind),
    ["dbq-question", "dbq-sub", "dbq-source", "dbq-set"]);
  const added = kind => section(insertItem(draft, id, id, kind).draft, "dbq").dbqSets;
  assert.equal(added("dbq-question")[1].questions.length, dbqSets[1].questions.length + 1);
  assert.equal(added("dbq-source")[1].sources.length, 2);
  assert.equal(added("dbq-sub")[1].questions.at(-1).subquestions.length, dbqSets[1].questions.at(-1).subquestions.length + 1);
  assert.deepEqual(added("dbq-question")[0], dbqSets[0]);

  const matching = section(draft, "matching");
  const table = matching.matching.findLast(item => item.items);
  const result = insertItem(draft, matching.id, matching.id, "match-item");
  assert.equal(section(result.draft, "matching").matching.find(item => item.id === table.id).items.length, table.items.length + 1);
});

test("the last required item cannot be removed; optional ones can", () => {
  let draft = makeJuniorExam();
  const mc = draft.sections[0];
  for (const { id } of mc.questions) draft = removeItem(draft, mc.id, id);
  assert.equal(draft.sections[0].questions.length, 1);
  assert.equal(removeSection(draft, mc.id), draft);

  const paper = sample();
  const short = section(paper, "short");
  assert.equal(section(removeItem(paper, short.id, short.written[0].id), "short").written.length, 0);
});

test("a new section follows the current one and starts with something to type in", () => {
  const draft = sample();
  for (const type of ["mc", "matching", "chronology", "blanks", "short", "dbq", "custom"]) {
    const result = insertSection(draft, draft.sections[1].id, type);
    assert.equal(result.draft.sections[2].id, result.sectionId);
    juniorDraft(result.draft);
    if (type !== "custom") {
      assert.notDeepEqual({ ...result.draft.sections[2], id: "" }, { ...makeJuniorSection(type), id: "" }, type);
    }
  }
});

test("undo joins quick typing, separates other edits, and a new edit clears redo", () => {
  let history = startHistory("a");
  history = recordEdit(history, "ab", { group: "q1", time: 100 });
  history = recordEdit(history, "abc", { group: "q1", time: 300 });
  history = recordEdit(history, "abcd", { group: "q1", time: 5000 });
  history = recordEdit(history, "X", { group: null, time: 5001 });
  assert.equal(recordEdit(history, "X"), history);

  const seen = [];
  while (history.past.length) seen.push((history = undoEdit(history)).present);
  assert.deepEqual(seen, ["abcd", "abc", "a"]);
  history = redoEdit(history);
  assert.equal(history.present, "abc");
  history = recordEdit(history, "new", { group: "q1", time: 5002 });
  assert.equal(history.future.length, 0);
  assert.equal(undoEdit(history).present, "abc");
});

test("estimated page breaks move a heading with its first item", () => {
  const block = (height, keepNext = false) => ({ height, keepNext });
  const starts = blocks => layoutPages(blocks, 100).breaks.map(item => item.index);
  assert.deepEqual(starts([block(60), block(30), block(30)]), [2]);
  assert.deepEqual(starts([block(60), block(20, true), block(40), block(50)]), [1, 3]);
  assert.deepEqual(starts([block(10, true), block(95)]), [1]);
  assert.deepEqual(starts([]), []);
});

test("page numbers and white space count long items, but not buttons that do not print", () => {
  const button = { height: 0, screen: 15 };
  assert.deepEqual(layoutPages([{ height: 60 }, button, { height: 70 }], 100),
    { breaks: [{ index: 2, page: 1, space: 25 }], pages: 2, space: 30 });
  assert.deepEqual(layoutPages([{ height: 250 }, { height: 60 }], 100),
    { breaks: [{ index: 1, page: 3, space: 50 }], pages: 4, space: 40 });
});

test("the answer sheet follows the paper, keeps both panes in step and saves its lines and guidance", async () => {
  const draft = sample();
  const dbq = section(draft, "dbq");
  const [set] = dbq.dbqSets;
  const flow = answerFlow(draft);
  assert.equal(answerTarget(draft, flow, set.sources[0].id), set.id);
  assert.equal(answerTarget(draft, flow, set.questions[1].id), set.questions[1].id);
  assert.equal(answerTarget(draft, flow, section(draft, "mc").questions[3].id), section(draft, "mc").id);

  const question = set.questions[0];
  const marks = findAnswerEntry(juniorAnswerSheet(draft), question.id).entry.defaultRows;
  const edited = patchItem(draft, dbq.id, question.id, { answerRows: marks + 2, answerHint: "positive/negative*" });
  assert.equal(findAnswerEntry(juniorAnswerSheet(edited), question.id).entry.rows, marks + 2);
  const saved = juniorDraft(edited);
  const kept = saved.sections.find(item => item.id === dbq.id).dbqSets[0].questions[0];
  assert.equal(kept.answerRows, marks + 2);
  assert.equal(kept.answerHint, "positive/negative*");
  assert.equal(juniorExportRequest(edited, "exportJuniorAnswerSheet").action, "exportJuniorAnswerSheet");
});

test("the sample's marking scheme can be cleared, keeping the answer sheet", () => {
  const draft = sample();
  const blocks = juniorAnswerSheet(draft, { scheme: true });
  assert.equal(blocks[0].rows[0][8].value, "A/C");
  const [b2] = blocks.at(-1).groups[1].items.slice(1);
  assert.equal(b2.rows, 2);
  assert.equal(b2.ink[1], "(Surnames only are acceptable)");
  assert.ok(hasScheme(draft));
  const cleared = clearScheme(draft);
  assert.ok(!hasScheme(cleared));
  // The answer sheet does not show box values.
  const shown = value => JSON.stringify(value, (key, item) => key === "value" || key === "values" ? undefined : item);
  assert.equal(shown(juniorAnswerSheet(cleared)), shown(juniorAnswerSheet(draft)));
  assert.equal(juniorAnswerSheet(cleared, { scheme: true }).at(-1).groups[1].items[1].rows, 6);
});

test("guidance can go in any line, and the marking scheme keeps its own copy once changed there", () => {
  let draft = clearScheme(sample());
  const short = section(draft, "short");
  const id = short.written[0].id;
  const entry = () => findAnswerEntry(juniorAnswerSheet(draft), id).entry;
  draft = setHintLine(draft, short.id, entry(), 2, "positive/negative*");
  assert.deepEqual(entry().hints.slice(0, 3), ["", "", "positive/negative*"]);
  draft = splitHintLine(draft, short.id, entry(), 2, "positive/", "negative*");
  assert.deepEqual(entry().hints.slice(2, 4), ["positive/", "negative*"]);
  draft = joinHintLine(draft, short.id, entry(), 3);
  assert.equal(entry().hints[2], "positive/negative*");

  const scheme = () => findAnswerEntry(juniorAnswerSheet(draft, { scheme: true }), id).entry;
  assert.equal(scheme().ink[2], "{{positive/negative*}}");
  draft = setSchemeAnswer(draft, short.id, id, 2, "{{positive/}}negative*");
  draft = setHintLine(draft, short.id, entry(), 2, "agree/disagree*");
  draft = setHintLine(draft, short.id, entry(), 0, "Hint");
  assert.equal(scheme().ink[2], "{{positive/}}negative*");
  assert.equal(scheme().ink[0], "{{Hint}}");
  assert.equal(entry().hints[2], "agree/disagree*");
  assert.equal(answerFlow(draft, MARKS)[0].pane, MARKS);
  draft = setSchemeRows(draft, short.id, scheme(), 2);
  assert.equal(scheme().rows, 2);
  assert.equal(entry().rows, 5);
});

test("check answers finds the chosen options and matching items from the marking scheme letters", () => {
  let draft = sample();
  const mc = section(draft, "mc");
  draft = setSchemeAnswer(draft, mc.id, mc.questions[8].id, 0, "A/C");
  const matching = section(draft, "matching");
  draft = updateSection(draft, matching.id, { matching: [{ id: "c1", kind: "columns", title: "", rightTitle: "", instruction: "",
    items: [{ id: "n1", text: "x" }, { id: "n2", text: "y" }],
    answers: [{ id: "a1", text: "p" }, { id: "a2", text: "q" }, { id: "a3", text: "r" }] }] });
  draft = setSchemeAnswer(draft, matching.id, "n1", 0, "c");
  draft = setSchemeAnswer(draft, matching.id, "n2", 0, "{{A}}");
  const { options, choices } = answerKey(draft);
  assert.deepEqual([...options.get(mc.questions[8].id)], ["A", "C"]);
  assert.deepEqual(choices.get("a3"), [0]);
  assert.deepEqual(choices.get("a1"), [1]);
  assert.equal(choices.get("a2"), undefined);
});
