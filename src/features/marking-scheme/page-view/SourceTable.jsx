import { cleanLeadingText } from "../markingSchemeModel.js";
import { resizedCells } from "../paperModel.js";
import DragEdge from "./DragEdge.jsx";
import { Words } from "./PaperFields.jsx";
import { usePaper } from "./paperContext.js";
import { patchDraft } from "./seniorEdits.js";
import { addRow, cellArea, MAX_ROWS, moveColumnEdge, pasteCells, setCell } from "./tableEdits.js";

export default function SourceTable({ sectionId, source }) {
  const { language, edit, focusPlace } = usePaper();
  const { rows, columns, widths } = source;
  const place = { sectionId, id: source.id };
  const cells = resizedCells(source[language === "zh" ? "cellsZh" : "cells"], rows, columns);
  const total = widths.reduce((sum, width) => sum + width, 0);
  const starts = (row, col) => {
    const area = cellArea(source, row, col);
    return area.row === row && area.col === col;
  };
  const change = (update, group) => edit(draft => patchDraft(draft, place, update), group);
  const open = (row, col) => focusPlace({ ...place, field: `cell-${row}-${col}` });

  /** Tab moves like Word: to the next cell, adding a row after the last one. */
  function tab(row, col, step) {
    let index = row * columns + col + step;
    while (index >= 0 && index < rows * columns && !starts(Math.floor(index / columns), index % columns)) index += step;
    if (index < 0) return false;
    if (index >= rows * columns) {
      if (rows >= MAX_ROWS) return false;
      change(current => addRow(current, rows));
      open(rows, 0);
    } else open(Math.floor(index / columns), index % columns);
    return true;
  }

  return <div className="pv-table">
    <table>
      <colgroup>{widths.map((width, i) => <col key={i} style={{ width: `${width / total * 100}%` }} />)}</colgroup>
      <tbody>
        {cells.map((line, row) => <tr key={row}>
          {line.map((text, col) => {
            if (!starts(row, col)) return null;
            const { rowSpan, colSpan } = cellArea(source, row, col);
            return <td key={col} rowSpan={rowSpan} colSpan={colSpan}
              className={`${row === 0 || col === 0 ? "is-centred" : ""}${row === 0 && source.headerRow ? " is-header" : ""}`}>
              <Words multiline rich={language} {...place} field={`cell-${row}-${col}`} maxLength={10000} value={text}
                label={`Source ${source.label}, row ${row + 1}, column ${col + 1}`}
                set={(draft, words) => patchDraft(draft, place, current => setCell(current, row, col, cleanLeadingText(words), language))}
                onTab={step => tab(row, col, step)}
                onPasteTable={pasted => change(current => pasteCells(current, row, col, pasted, language))} />
            </td>;
          })}
        </tr>)}
      </tbody>
    </table>
    {widths.slice(0, -1).map((_, i) => {
      const left = widths.slice(0, i + 1).reduce((sum, width) => sum + width, 0) / total * 100;
      return <DragEdge key={i} vertical label={`Right edge of column ${i + 1}`} value={left} className="pv-column-edge"
        style={{ left: `${left}%` }} onMove={(moved, table) =>
          change(current => moveColumnEdge(current, i, moved / table.offsetWidth), `${source.id}:widths`)} />;
    })}
  </div>;
}
