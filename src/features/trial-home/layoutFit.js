// How many equal tiles fit in a box without scrolling.
export function fitGrid(width, height, { minWidth, rowHeight, gap = 10, maxCols = 6 }) {
  if (!width || !height) return { cols: 1, rows: 1, perPage: 1 };
  const cols = Math.max(1, Math.min(maxCols, Math.floor((width + gap) / (minWidth + gap))));
  const rows = Math.max(1, Math.floor((height + gap) / (rowHeight + gap)));
  return { cols, rows, perPage: cols * rows };
}

export function pageCount(total, perPage) {
  return Math.max(1, Math.ceil(total / Math.max(1, perPage)));
}

export function pageSlice(items, page, perPage) {
  const last = pageCount(items.length, perPage) - 1;
  const current = Math.min(Math.max(0, page), last);
  return { current, last, items: items.slice(current * perPage, current * perPage + perPage) };
}
