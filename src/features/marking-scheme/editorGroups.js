import { matchingLayout } from "../../../functions/marking-scheme/juniorMatching.mjs";

export function juniorEditorGroups(section) {
  if (section?.type === "mc") {
    const groups = [];
    let end = 0;
    section.questions.forEach((question, index) => {
      if (index >= end) groups.push([]);
      end = Math.max(end, index + (question.source?.span ?? 1));
      groups.at(-1).push(question.id);
    });
    return groups;
  }
  if (section?.type === "matching") {
    const groups = [];
    for (const { first, block } of matchingLayout(section.matching ?? [])) {
      if (first) groups.push([]);
      groups.at(-1).push(block.id);
    }
    return groups;
  }
  if (section?.type === "dbq") return (section.dbqSets ?? []).map(set => [set.id]);
  return null;
}

export function editorGroupIndex(groups, id) {
  return Math.max(0, groups.findIndex(group => group.includes(id)));
}
