import assert from "node:assert/strict";
import { test } from "node:test";
import { copiesToOffer, fingerprint, isUntouched } from "./draftRecovery.js";
import { initialBlocks, makeEssayQuestion, makeExamSettings, makeJuniorExam } from "./markingSchemeModel.js";
import { initialPaper } from "./paperModel.js";

const editor = () => ({ version: 1, languageMode: "en", activeTool: "questionPaper", paper: initialPaper(), blocks: initialBlocks() });
/** Essay-only documents are saved without DBQs. */
const essayEditor = () => {
  const { paper, ...rest } = editor();
  const { topic, topicZh } = paper.sections[0];
  return { ...rest, blocks: [], paper: { ...paper, sections: [{ id: "worksheet", topic, topicZh, sources: [] }] } };
};
const blanks = () => ({
  practiceDbq: { kind: "practiceDbq", step: "paper", editor: editor() },
  practiceEssay: { kind: "practiceEssay", step: "essays", editor: essayEditor(), essays: [makeEssayQuestion()], essaySchemes: {} },
  juniorExam: { kind: "juniorExam", step: "cover", junior: makeJuniorExam() },
  ...Object.fromEntries(["two", "twoEssay", "fourDbq", "essayPaper"].map(setup => [setup, {
    kind: "seniorExam", step: "cover", exam: makeExamSettings(setup), essaySchemes: {},
    editor: setup === "essayPaper" ? essayEditor() : editor()
  }]))
});

test("a new document of any type is not kept, and any change is", () => {
  for (const [name, document] of Object.entries(blanks())) {
    assert.equal(isUntouched(document), true, name);
    const changed = structuredClone(document);
    if (changed.junior) changed.junior.sections[0].questions[0].prompt = "Why?";
    else if (changed.essays) changed.essays[0].en = "Why?";
    else if (changed.exam) changed.exam.date = "2026-06-22";
    else changed.editor.blocks[0].paperQuestion = "Why?";
    assert.equal(isUntouched(changed), false, name);
  }
});

test("changing step does not count as a change", () => {
  const { practiceDbq } = blanks();
  assert.equal(fingerprint(practiceDbq), fingerprint({ ...practiceDbq, step: "download" }));
});

test("only this person's recent copies are offered, newest first, and not from an open tab", () => {
  const now = 100 * 86400000;
  const copy = (key, changes) => ({ key, uid: "me", session: key, savedAt: now - 1000, ...changes });
  const copies = [
    copy("older", { savedAt: now - 5000 }), copy("newer"), copy("other", { uid: "someone" }),
    copy("expired", { savedAt: now - 15 * 86400000 }), copy("open")
  ];
  assert.deepEqual(copiesToOffer(copies, { uid: "me", now, openSessions: ["open"] }).map(item => item.key), ["newer", "older"]);
});
