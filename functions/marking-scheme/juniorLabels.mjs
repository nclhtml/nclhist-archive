export function alphabeticLabel(index) {
  let name = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    name = String.fromCharCode(65 + (n - 1) % 26) + name;
  }
  return name;
}

const romanDigits = [
  [1000, "m"], [900, "cm"], [500, "d"], [400, "cd"], [100, "c"], [90, "xc"],
  [50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]
];

export function romanLabel(index) {
  let number = index + 1;
  let label = "";
  for (const [value, digits] of romanDigits) {
    label += digits.repeat(Math.floor(number / value));
    number %= value;
  }
  return label;
}

export function juniorMcContent(prompt, options) {
  const [stem, ...lines] = prompt.split(/\r\n|\r|\n/).map(line => line.trim()).filter(Boolean);
  const statements = lines.map((line, index) => ({
    label: `(${romanLabel(index)})`,
    text: line.replace(/^\((?:\d+|[ivxlcdm]+)\)\s+/i, "")
  }));
  return {
    stem, statements,
    options: statements.length ? options.map(option => option.replace(/\(([1-9]\d*)\)/g, (reference, number) =>
      statements[Number(number) - 1]?.label ?? reference)) : options
  };
}
