import { validateTableMerges } from "../generatorImportHelpers.js";
import { resizedCells } from "../paperModel.js";

export const MAX_ROWS = 60;
export const MAX_COLUMNS = 10;

const transpose = matrix => matrix[0].map((_, i) => matrix.map(row => row[i]));
const without = (list, index) => list.filter((_, i) => i !== index);
const inserted = (list, index, value) => [...list.slice(0, index), value, ...list.slice(index)];
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/** Both languages share one table, so every change is made to both sets of cells. */
function withCells(source, change) {
  const { rows, columns } = source;
  return {
    cells: change(resizedCells(source.cells, rows, columns)),
    cellsZh: change(resizedCells(source.cellsZh, rows, columns))
  };
}

/** The merged area that covers a cell, or the cell itself. */
export function cellArea(source, row, col) {
  return (source.merges ?? []).find(merge =>
    row >= merge.row && row < merge.row + merge.rowSpan && col >= merge.col && col < merge.col + merge.colSpan
  ) ?? { row, col, rowSpan: 1, colSpan: 1 };
}

const isMerged = merge => merge.rowSpan > 1 || merge.colSpan > 1;

export function addRow(source, at) {
  if (source.rows >= MAX_ROWS) return source;
  return {
    ...source,
    ...withCells(source, cells => inserted(cells, at, Array(source.columns).fill(""))),
    rows: source.rows + 1,
    merges: (source.merges ?? []).map(merge => at <= merge.row ? { ...merge, row: merge.row + 1 }
      : at < merge.row + merge.rowSpan ? { ...merge, rowSpan: merge.rowSpan + 1 } : merge)
  };
}

export function removeRow(source, at) {
  if (source.rows <= 1) return source;
  const merges = source.merges ?? [];
  return {
    ...source,
    ...withCells(source, cells => {
      // Merged wording is kept in the first row of its area.
      for (const { row, col, rowSpan } of merges) {
        if (row === at && rowSpan > 1) cells[at + 1][col] = cells[at][col];
      }
      return without(cells, at);
    }),
    rows: source.rows - 1,
    merges: merges.map(merge => at < merge.row ? { ...merge, row: merge.row - 1 }
      : at < merge.row + merge.rowSpan ? { ...merge, rowSpan: merge.rowSpan - 1 } : merge)
      .filter(merge => merge.rowSpan > 0 && isMerged(merge))
  };
}

/** Rows and columns swapped, so column edits can reuse the row edits. */
function turned(source) {
  return {
    ...source,
    rows: source.columns,
    columns: source.rows,
    ...withCells(source, transpose),
    merges: (source.merges ?? []).map(({ row, col, rowSpan, colSpan }) =>
      ({ row: col, col: row, rowSpan: colSpan, colSpan: rowSpan }))
  };
}

export function addColumn(source, at) {
  if (source.columns >= MAX_COLUMNS) return source;
  const average = source.widths.reduce((sum, width) => sum + width, 0) / source.columns;
  return { ...turned(addRow(turned(source), at)), widths: inserted(source.widths, at, average) };
}

export function removeColumn(source, at) {
  if (source.columns <= 1) return source;
  return { ...turned(removeRow(turned(source), at)), widths: without(source.widths, at) };
}

/** Joins a cell with the one to its right or below, keeping the wording of both. Null if they do not line up. */
export function mergeCells(source, row, col, direction) {
  const area = cellArea(source, row, col);
  const right = direction === "right";
  const nextRow = right ? area.row : area.row + area.rowSpan;
  const nextCol = right ? area.col + area.colSpan : area.col;
  if (nextRow >= source.rows || nextCol >= source.columns) return null;
  const next = cellArea(source, nextRow, nextCol);
  const merge = {
    ...area,
    rowSpan: area.rowSpan + (right ? 0 : next.rowSpan),
    colSpan: area.colSpan + (right ? next.colSpan : 0)
  };
  const inside = (r, c) => r >= merge.row && r < merge.row + merge.rowSpan && c >= merge.col && c < merge.col + merge.colSpan;
  // An area only partly covered stays in the list, so the check below refuses the overlap.
  const covered = item => inside(item.row, item.col) && inside(item.row + item.rowSpan - 1, item.col + item.colSpan - 1);
  const merges = [...(source.merges ?? []).filter(item => !covered(item)), merge];
  const cells = withCells(source, matrix => {
    const words = matrix.flatMap((line, r) => line.filter((text, c) => inside(r, c) && text.trim()));
    return matrix.map((line, r) => line.map((text, c) =>
      !inside(r, c) ? text : r === merge.row && c === merge.col ? words.join("\n") : ""));
  });
  try {
    const checked = validateTableMerges(merges, source.rows, source.columns, [cells.cells, cells.cellsZh],
      message => { throw new Error(message); });
    return { ...source, ...cells, merges: checked };
  } catch {
    return null;
  }
}

export function splitCell(source, row, col) {
  const area = cellArea(source, row, col);
  return { ...source, merges: (source.merges ?? []).filter(merge => merge !== area) };
}

export function setCell(source, row, col, text, language) {
  const key = language === "zh" ? "cellsZh" : "cells";
  return {
    ...source,
    [key]: resizedCells(source[key], source.rows, source.columns)
      .map((line, r) => r === row ? line.map((value, c) => c === col ? text : value) : line)
  };
}

/** Fills cells from a pasted table, adding rows and columns when they are needed. */
export function pasteCells(source, row, col, pasted, language) {
  let next = source;
  while (next.rows < Math.min(MAX_ROWS, row + pasted.length)) next = addRow(next, next.rows);
  const width = Math.max(...pasted.map(line => line.length));
  while (next.columns < Math.min(MAX_COLUMNS, col + width)) next = addColumn(next, next.columns);
  pasted.forEach((line, i) => line.forEach((text, j) => {
    const [r, c] = [row + i, col + j];
    if (r >= next.rows || c >= next.columns) return;
    const area = cellArea(next, r, c);
    if (area.row === r && area.col === c) next = setCell(next, r, c, text, language);
  }));
  return next;
}

/** Moves the edge after a column by a share of the table's width, from -1 to 1. */
export function moveColumnEdge(source, index, change) {
  const total = source.widths.reduce((sum, width) => sum + width, 0);
  const widths = source.widths.map(width => width / total * 100);
  const least = Math.min(4, widths[index], widths[index + 1]);
  const pair = widths[index] + widths[index + 1];
  const left = clamp(widths[index] + change * 100, least, pair - least);
  widths[index] = left;
  widths[index + 1] = pair - left;
  return { ...source, widths: widths.map(width => clamp(Math.round(width * 10) / 10, 1, 1000)) };
}
