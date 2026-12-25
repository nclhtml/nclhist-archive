import assert from "node:assert/strict";
import { test } from "node:test";
import { editorGroupIndex, juniorEditorGroups } from "./editorGroups.js";

test("MC navigation combines overlapping source ranges without pulling in the next question", () => {
  const questions = [
    { id: "q1" },
    { id: "q2", source: { span: 2 } },
    { id: "q3", source: { span: 3 } },
    { id: "q4" },
    { id: "q5" },
    { id: "q6" }
  ];
  assert.deepEqual(juniorEditorGroups({ type: "mc", questions }), [
    ["q1"], ["q2", "q3", "q4", "q5"], ["q6"]
  ]);
});

test("matching navigation follows export set boundaries, including standalone columns", () => {
  const matching = [
    { id: "a", kind: "table", labels: "numbers" }, { id: "b", kind: "figure" },
    { id: "c", kind: "columns" },
    { id: "d", kind: "table", labels: "numbers" },
    { id: "e", kind: "table", labels: "letters", startsNewSet: true }
  ];
  const groups = juniorEditorGroups({ type: "matching", matching });
  assert.deepEqual(groups, [["a", "b"], ["c"], ["d"], ["e"]]);
  assert.equal(editorGroupIndex(groups, "b"), 0);
  assert.equal(editorGroupIndex(groups, "d"), 2);
});
