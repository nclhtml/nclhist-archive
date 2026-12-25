import { alphabeticLabel } from "./juniorLabels.mjs";

function list(names) {
  if (names.length < 2) return names[0];
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

function reference(kind, heading) {
  const label = heading.match(/^(Column|Table|Figure)\s+([\w-]+)(?=\s*[:.]|$)/i);
  if (label && label[1].toLowerCase() === kind) return `${label[1]} ${label[2]}`;
  return `“${heading}”`;
}

function defaultInstruction(set) {
  const questions = [];
  const choices = [];
  for (const { block, heading, rightHeading } of set) {
    if (block.kind === "columns") {
      questions.push(reference("column", heading));
      choices.push({ place: reference("column", rightHeading), noun: "choice" });
    } else {
      const place = reference(block.kind, heading);
      if (block.kind === "figure") choices.push({ place, noun: "label" });
      else if (block.labels === "letters") choices.push({ place, noun: "item" });
      else questions.push(place);
    }
  }
  if (!questions.length) return "";
  const reuse = set[0].block.reuseChoices;
  if (!choices.length) return "Match each numbered item with the correct choice." +
    (reuse ? " Choices may be used more than once." : "");

  const from = list(questions);
  const to = list(choices.map(choice => choice.place));
  const noun = choices.length === 1 ? choices[0].noun : "choice";
  const usage = choices.length === 1
    ? `${noun[0].toUpperCase()}${noun.slice(1)}s in ${to}`
    : "Choices";
  return `Match each item in ${from} with the correct ${noun} in ${to}.` +
    (reuse ? ` ${usage} may be used more than once.` : "");
}

export function separateMatchingLayout(previous, current) {
  return previous?.kind === "columns" || current.kind === "columns";
}

export function matchingLayout(blocks) {
  const sets = [];
  let nextLabel = 0;
  for (const [i, block] of blocks.entries()) {
    if (!sets.length || block.startsNewSet || separateMatchingLayout(blocks[i - 1], block)) sets.push([]);
    const columns = block.kind === "columns";
    const kind = columns ? "Column" : block.kind === "table" ? "Table" : "Figure";
    const placeholder = `${kind} ${alphabeticLabel(nextLabel++)}`;
    const rightPlaceholder = columns ? `Column ${alphabeticLabel(nextLabel++)}` : "";
    // Older drafts stored the same two default column titles for every pair.
    const title = columns && block.title === "Column A" ? "" : block.title ?? "";
    const rightTitle = columns && block.rightTitle !== "Column B" ? block.rightTitle ?? "" : "";
    sets.at(-1).push({
      block, placeholder, rightPlaceholder,
      heading: title.trim() || placeholder,
      rightHeading: rightTitle.trim() || rightPlaceholder
    });
  }
  return sets.flatMap((entries, setIndex) => {
    const suggested = defaultInstruction(entries);
    return entries.map((entry, index) => ({
      ...entry,
      set: setIndex + 1,
      first: index === 0,
      suggested: index === 0 ? suggested : "",
      instruction: entry.block.instruction?.trim() || (index === 0 ? suggested : "")
    }));
  });
}
