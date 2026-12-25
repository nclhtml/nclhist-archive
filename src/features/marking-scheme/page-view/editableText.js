/*
 * Reads and writes the wording inside one contentEditable area.
 *
 * The saved wording is plain text. A token such as "[blank]" is shown as a
 * locked chip, but every position below counts it at its saved length.
 */

// Chromium cannot put the caret beside a chip unless there is text to hold it.
const CARET_HOLDER = "\u200B";

export const plainText = value =>
  String(value ?? "").replace(/\r\n?/g, "\n").replaceAll(CARET_HOLDER, "");

export function readText(root, token) {
  let text = "";
  const nodes = [...root.childNodes];
  nodes.forEach((node, index) => {
    if (node.nodeType === Node.TEXT_NODE) text += node.data;
    else if (node.dataset?.token !== undefined) text += token;
    // The browser needs a final <br> to show an empty last line; it is not wording.
    else if (node.nodeName === "BR") text += index === nodes.length - 1 ? "" : "\n";
    else text += readText(node, token);
  });
  return text.replaceAll(CARET_HOLDER, "");
}

export function writeText(root, text, token, labels) {
  root.replaceChildren();
  if (!text) return;
  const parts = token ? text.split(token) : [text];
  parts.forEach((part, index) => {
    if (index) {
      const chip = document.createElement("span");
      chip.contentEditable = "false";
      chip.dataset.token = "";
      chip.className = "pv-chip";
      chip.textContent = labels[index - 1] ?? "";
      root.append(chip);
    }
    root.append(part || CARET_HOLDER);
  });
  if (text.endsWith("\n")) root.append(document.createElement("br"));
}

/** False when the area needs redrawing: new wording, or a chip label that changed. */
export function isCurrent(root, text, token, labels) {
  if (readText(root, token) !== text) return false;
  if (!token) return true;
  const chips = [...root.querySelectorAll("[data-token]")];
  return chips.length === text.split(token).length - 1 &&
    chips.every((chip, index) => chip.textContent === (labels[index] ?? ""));
}

/** Caret or selection as [start, end] in the saved wording, or null if it is elsewhere. */
export function readSelection(root, token) {
  const selection = window.getSelection();
  if (!selection.rangeCount) return null;
  const range = selection.getRangeAt(0);
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return null;
  const offset = (container, position) => {
    const before = document.createRange();
    before.selectNodeContents(root);
    before.setEnd(container, position);
    return readText(before.cloneContents(), token).length;
  };
  return [offset(range.startContainer, range.startOffset), offset(range.endContainer, range.endOffset)];
}

/** Text nodes and chips, in order, including those inside bold wording. */
function* pieces(root) {
  for (const node of root.childNodes) {
    if (node.nodeType === Node.TEXT_NODE || node.dataset?.token !== undefined) yield node;
    else yield* pieces(node);
  }
}

function locate(root, offset, token) {
  let left = offset;
  for (const node of pieces(root)) {
    if (node.nodeType !== Node.TEXT_NODE) {
      left = Math.max(0, left - token.length);
      continue;
    }
    const size = node.data.replaceAll(CARET_HOLDER, "").length;
    if (left > size) {
      left -= size;
      continue;
    }
    let position = 0;
    for (; position < node.data.length; position += 1) {
      if (node.data[position] === CARET_HOLDER) continue;
      if (!left) break;
      left -= 1;
    }
    return [node, position];
  }
  return [root, root.childNodes.length];
}

export function placeCaret(root, start, token, end = start) {
  const from = locate(root, start, token);
  window.getSelection().setBaseAndExtent(...from, ...(end === start ? from : locate(root, end, token)));
}

/** End of the part that differs, so undo leaves the caret where the change was. */
export function changedEnd(before, after) {
  const limit = Math.min(before.length, after.length);
  let start = 0;
  while (start < limit && before[start] === after[start]) start += 1;
  let same = 0;
  while (same < limit - start && before[before.length - 1 - same] === after[after.length - 1 - same]) same += 1;
  return after.length - same;
}
