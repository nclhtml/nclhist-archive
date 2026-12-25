import { makeId } from "./markingSchemeModel.js";
import {
  EXAM_GROUPS, letterSources, numberGroups, paperGroups, withGroups
} from "./page-view/seniorEdits.js";

/*
 * Puts DBQs from an import into the open paper, each in a place the teacher chooses.
 * A place is { type: "replace", sectionId }, { type: "add" } or { type: "skip" }.
 * A DBQ brings its sources, its questions and their marking scheme.
 */

export const MAX_GROUPS = 40;
export const MAX_QUESTIONS = 150;

export const groupLimit = exam => exam ? EXAM_GROUPS[exam.setup] : MAX_GROUPS;

const firstNumber = questions => questions.find(block => block.number.trim())?.number ?? "";

/** Short descriptions of the imported DBQs, for choosing where they go. */
export function importSummary(document) {
  return paperGroups(document).map(({ section, questions }, index) => ({
    index,
    topic: (section.topic || section.topicZh || "").replace(/\*{2,3}/g, "").trim(),
    sources: section.sources.length,
    questions: questions.length,
    scheme: questions.some(block => block.answerGroups?.some(group =>
      group.heading?.trim() || group.headingZh?.trim() ||
      group.answers?.some(answer => answer.text?.trim() || answer.textZh?.trim())))
  }));
}

/** First imported DBQ to the first DBQ, and so on; extras are added while there is room. */
export function defaultPlaces(draft, document) {
  const targets = paperGroups(draft).map(group => group.section.id);
  let room = groupLimit(draft.exam) - targets.length;
  return paperGroups(document).map((_, i) => targets[i] ? { type: "replace", sectionId: targets[i] }
    : room-- > 0 ? { type: "add" } : { type: "skip" });
}

/** A sentence explaining why the places cannot be used, or "". */
export function placesProblem(draft, document, places) {
  const chosen = places.filter(place => place.type === "replace").map(place => place.sectionId);
  const groups = paperGroups(draft);
  if (chosen.some(id => !groups.some(group => group.section.id === id))) {
    return "A DBQ chosen as a place has been deleted. Choose the places again.";
  }
  if (new Set(chosen).size !== chosen.length) return "Two imported DBQs are going to the same place.";
  if (places.every(place => place.type === "skip")) return "Choose a place for at least one imported DBQ.";
  const added = places.filter(place => place.type === "add").length;
  if (groups.length + added > groupLimit(draft.exam)) {
    return `This ${draft.exam ? "exam" : "paper"} has room for ${groupLimit(draft.exam)} DBQs. Replace one instead of adding it.`;
  }
  const imported = paperGroups(document);
  const questions = groups.reduce((sum, group) =>
    sum + (chosen.includes(group.section.id) ? 0 : group.questions.length), 0) +
    places.reduce((sum, place, i) => sum + (place.type === "skip" ? 0 : imported[i].questions.length), 0);
  return questions > MAX_QUESTIONS ? `A paper can hold ${MAX_QUESTIONS} questions.` : "";
}

/** New identities, so imported parts never clash with parts already in the paper. */
function fresh({ section, questions }, sectionId) {
  return {
    section: { ...section, id: sectionId, sources: section.sources.map(source => ({ ...source, id: makeId() })) },
    questions: questions.map(block => ({ ...block, id: makeId(), paperSectionId: sectionId }))
  };
}

export function placeImportedDbqs(draft, document, places) {
  const imported = paperGroups(document);
  const groups = [...paperGroups(draft)];
  places.forEach((place, i) => {
    if (place.type === "add") {
      groups.push(fresh(imported[i], makeId()));
      return;
    }
    const at = groups.findIndex(group => group.section.id === place.sectionId);
    if (place.type !== "replace" || at < 0) return;
    const group = fresh(imported[i], place.sectionId);
    // A practice paper keeps the number printed in that place.
    const number = firstNumber(groups[at].questions);
    if (!draft.exam && number && group.questions.length) {
      group.questions[0] = { ...group.questions[0], number };
    }
    groups[at] = group;
  });
  return letterSources(numberGroups(withGroups(draft, groups)));
}
