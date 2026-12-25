/*
 * Bold wording is saved as ***bold italic*** and, on exam covers and essays, **bold**.
 * On the page it is { text, marks }: marks has one character per character of text.
 *   "0" plain, "2" bold, "3" bold italic, "a" bold that Word adds by itself ("one", "two").
 *
 * style: "en" or "zh" for DBQ wording, "exam" for covers and essays.
 * style "ink" is S1-S3 marking scheme wording: red, with {{black}} wording, so marks are "0" red and "k" black.
 */
const WRAP = { 2: ["**", "**"], 3: ["***", "***"], k: ["{{", "}}"] };
const plainMarks = length => "0".repeat(length);

export function parseRich(saved, style) {
  if (style === "ink") return parseInk(saved);
  const pattern = style === "exam" ? /\*{3}([^*\n]+)\*{3}|\*{2}([^*\n]+)\*{2}/g : /\*{3}([^*\n]+)\*{3}/g;
  let text = "";
  let marks = "";
  let end = 0;
  const add = (part, mark) => { text += part; marks += mark.repeat(part.length); };
  for (const match of saved.matchAll(pattern)) {
    add(saved.slice(end, match.index), "0");
    add(match[1] ?? match[2], match[1] === undefined ? "2" : "3");
    end = match.index + match[0].length;
  }
  add(saved.slice(end), "0");
  return { text, marks };
}

function parseInk(saved) {
  let text = "";
  let marks = "";
  let end = 0;
  for (const match of saved.matchAll(/\{\{([^{}\n]+)\}\}/g)) {
    const before = saved.slice(end, match.index);
    text += before + match[1];
    marks += "0".repeat(before.length) + "k".repeat(match[1].length);
    end = match.index + match[0].length;
  }
  return { text: text + saved.slice(end), marks: marks + "0".repeat(saved.length - end) };
}

/** [{ text, mark }] with neighbouring characters of the same kind joined. */
export function richRuns(text, marks) {
  const runs = [];
  for (let i = 0; i < text.length; i += 1) {
    const mark = text[i] === "\n" ? "0" : marks[i] ?? "0";
    if (runs.at(-1)?.mark === mark) runs.at(-1).text += text[i];
    else runs.push({ text: text[i], mark });
  }
  return runs;
}

export function saveRich({ text, marks }) {
  return richRuns(text, marks).map(run => {
    if (!WRAP[run.mark]) return run.text;
    const [open, close] = WRAP[run.mark];
    return run.text.includes(open[0]) || run.text.includes(close.at(-1)) ? run.text : open + run.text + close;
  }).join("");
}

function markMatches(text, pattern) {
  let marks = plainMarks(text.length);
  for (const { index, 0: word } of text.matchAll(pattern)) {
    marks = marks.slice(0, index) + "a".repeat(word.length) + marks.slice(index + word.length);
  }
  return marks;
}

/** Adds the bold that Word gives "one" and "two" in question wording. */
export function automaticMarks({ text, marks }, style) {
  const pattern = style === "zh" ? /一項|一個|兩項|兩個/g : /\b(?:one|two)\b/gi;
  return richRuns(text, marks)
    .map(run => run.mark === "0" ? markMatches(run.text, pattern) : run.mark.repeat(run.text.length)).join("");
}

/** Bold, or in marking scheme wording black: switched off if the whole selection already has it. */
export function toggleBold(marks, text, start, end, on = "3") {
  const chosen = [...marks.slice(start, end)].filter((_, i) => text[start + i] !== "\n");
  const next = chosen.length && chosen.every(mark => mark !== "0") ? "0" : on;
  return marks.slice(0, start) + next.repeat(end - start) + marks.slice(end);
}

export const styleMark = rich => rich === "ink" ? "k" : "3";

export function readRich(root) {
  let text = "";
  let kinds = "";
  const nodes = [...root.childNodes];
  nodes.forEach((node, index) => {
    let part = { text: "", kinds: "" };
    if (node.nodeType === Node.TEXT_NODE) {
      const value = node.data.replaceAll("\u200B", "");
      part = { text: value, kinds: plainMarks(value.length) };
    } else if (node.nodeName === "BR") {
      if (index < nodes.length - 1) part = { text: "\n", kinds: "0" };
    } else {
      part = readRich(node);
      if (node.dataset.mark) part.kinds = node.dataset.mark.repeat(part.text.length);
    }
    text += part.text;
    kinds += part.kinds;
  });
  return { text, kinds, marks: kinds.replaceAll("a", "0") };
}

export function writeRich(root, text, kinds) {
  root.replaceChildren(...richRuns(text, kinds).map(run => {
    if (run.mark === "0") return document.createTextNode(run.text);
    const strong = document.createElement(run.mark === "k" ? "span" : "strong");
    strong.dataset.mark = run.mark;
    strong.textContent = run.text;
    return strong;
  }));
  if (text.endsWith("\n")) root.append(document.createElement("br"));
}

export function isRichCurrent(root, text, kinds) {
  const current = readRich(root);
  const shown = value => richRuns(text, value).map(run => run.mark + run.text.length).join();
  return current.text === text && shown(current.kinds) === shown(kinds);
}

const parseHtml = html => new DOMParser().parseFromString(html, "text/html");

/** Bold in pasted HTML, matched to the plain text letter by letter. Anything unclear is pasted plain. */
export function pastedMarks(html, text, style) {
  const letters = [];
  function walk(node, bold, italic) {
    for (const child of node.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        const mark = bold && (italic || style === "zh") ? "3" : bold && style === "exam" ? "2" : "0";
        for (const letter of child.data.replace(/\s/g, "")) letters.push([letter, mark]);
      } else if (child.nodeType === Node.ELEMENT_NODE && !["STYLE", "SCRIPT"].includes(child.nodeName)) {
        const { fontWeight, fontStyle } = child.style ?? {};
        walk(child,
          fontWeight ? fontWeight === "bold" || Number(fontWeight) >= 600 : bold || ["B", "STRONG"].includes(child.nodeName),
          fontStyle ? fontStyle === "italic" : italic || ["I", "EM"].includes(child.nodeName));
      }
    }
  }
  if (html) walk(parseHtml(html).body, false, false);
  let marks = "";
  let next = 0;
  for (const letter of text) {
    if (/\s/.test(letter)) {
      marks += letters[next - 1]?.[1] === letters[next]?.[1] ? letters[next]?.[1] ?? "0" : "0";
    } else {
      if (letters[next]?.[0] !== letter) return plainMarks(text.length);
      marks += letters[next][1].repeat(letter.length);
      next += 1;
    }
  }
  return marks;
}

/** Rows of cell wording when the clipboard holds a table from Word or Excel, otherwise null. */
export function pastedTable(clipboard) {
  const table = parseHtml(clipboard.getData("text/html")).querySelector("table");
  const tidy = value => value.replace(/[\s\u00A0]+/g, " ").trim();
  const rows = table
    ? [...table.rows].map(row => [...row.cells].flatMap(cell => {
        const paragraphs = [...cell.querySelectorAll("p, li")];
        const text = paragraphs.length ? paragraphs.map(item => tidy(item.textContent)).join("\n") : tidy(cell.textContent);
        return [text.trim(), ...Array(cell.colSpan - 1).fill("")];
      }))
    : clipboard.getData("text/plain").includes("\t")
      ? clipboard.getData("text/plain").replace(/\r\n?/g, "\n").replace(/\n$/, "").split("\n").map(row => row.split("\t"))
      : [];
  return rows.length > 1 || rows[0]?.length > 1 ? rows : null;
}
