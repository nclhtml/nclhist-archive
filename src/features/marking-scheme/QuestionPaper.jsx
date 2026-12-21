import React from "react";

import {
  tableGrid,
  validateTableMerges,
  tableCellParagraphs,
  extractParagraphs
} from "./generatorImportHelpers.js";

import {
  makeId,
  parenthesized,
  questionNumber,
  richParts,
  worksheetTitle
} from "./markingSchemeModel.js";

export function makePaperSource(label = "A") {
  return {
    id: makeId(),
    label,
    description: "",
    type: "extract",

    captionEnabled: false,
    caption: "",
    captionZh: "",

    extract: "",

    rows: 3,
    columns: 2,
    widths: [25, 75],
    cells: [
      ["", ""],
      ["", ""],
      ["", ""]
    ],
    headerRow: true,

    pictureHeight: 60
  };
}

export function makePaperSection() {
  return {
    id: makeId(),
    topic: "",
    sources: [
      makePaperSource("A"),
      makePaperSource("B")
    ]
  };
}

export function defaultWorksheetSettings() {
  /*
   * Use the computer's local date.
   *
   * September to December:
   * academic year starts in the current calendar year.
   *
   * January to August:
   * academic year started in the previous calendar year.
   */
  const today = new Date();

  const startYear = today.getMonth() >= 8
    ? today.getFullYear()
    : today.getFullYear() - 1;

  const endYear = String(startYear + 1).slice(-2);

return {
    enabled: false,
    academicYear: `${startYear}-${endYear}`,
    level: "S4",

    assessmentEn: "Quiz 4",
    assessmentZh: "小測4"
  };
}

export function initialPaper() {
  return {
    worksheet: defaultWorksheetSettings(),
    sections: [makePaperSection()]
  };
}

function numericQuestionMark(value) {
  const match = String(value ?? "").match(
    /^\s*[\[(（]?\s*(\d+)\s*(?:marks?|分)?\s*[\])）]?\s*$/i
  );

  return match ? Number(match[1]) : null;
}

function worksheetTotal(blocks) {
  let total = 0;

  for (const block of blocks) {
    const value = String(block.marks ?? "").trim();

    // Blank mark fields contribute zero.
    if (!value) continue;

    const mark = numericQuestionMark(value);

    if (mark === null) return null;

    total += mark;
  }

  return total;
}

export function WorksheetSettings({
  paper,
  setPaper,
  blocks,
  headingOnly = false
}) {
  const settings =
    paper.worksheet || defaultWorksheetSettings();

  const total = headingOnly ? null : worksheetTotal(blocks);

  function updateSettings(patch) {
    setPaper(previous => ({
      ...previous,

      worksheet: {
        ...(
          previous.worksheet ||
          defaultWorksheetSettings()
        ),
        ...patch
      }
    }));
  }

  return (
    <section className="msg-panel qp-worksheet-settings">
      <label className="msg-checkbox">
        <input
          type="checkbox"
          checked={settings.enabled}
          onChange={event =>
            updateSettings({
              enabled: event.target.checked
            })
          }
        />

        <span>
          {headingOnly
            ? "Add worksheet heading"
            : "Add worksheet heading, student details and score box"}
        </span>
      </label>

      {settings.enabled && (
        <>
          <div className="qp-worksheet-setting-fields">
            <label className="msg-field">
              <span>Academic year</span>

              <input
                type="text"
                value={settings.academicYear}
                placeholder="2026-27"
                onChange={event =>
                  updateSettings({
                    academicYear: event.target.value
                  })
                }
              />
            </label>

            <label className="msg-field">
              <span>Form</span>

              <select
                value={settings.level}
                onChange={event =>
                  updateSettings({
                    level: event.target.value
                  })
                }
              >
                <option value="S4">S4 / 中四級</option>
                <option value="S5">S5 / 中五級</option>
                <option value="S6">S6 / 中六級</option>
              </select>
            </label>

<label className="msg-field">
              <span>English worksheet label</span>

              <input
                type="text"
                value={
                  settings.assessmentEn ??
                  `Quiz ${settings.quizNumber ?? "4"}`
                }
                placeholder="Practice 4"
                onChange={event =>
                  updateSettings({
                    assessmentEn: event.target.value
                  })
                }
              />
            </label>

            <label className="msg-field">
              <span>中文工作紙名稱</span>

              <input
                type="text"
                lang="zh-TW"
                className="msg-chinese-input"
                value={
                  settings.assessmentZh ??
                  `小測${settings.quizNumber ?? "4"}`
                }
                placeholder="習作4"
                onChange={event =>
                  updateSettings({
                    assessmentZh: event.target.value
                  })
                }
              />
            </label>

            {!headingOnly && <div className="qp-worksheet-total">
              <span>Total marks</span>

              <strong>
                {total === null ? "Check marks" : total}
              </strong>
            </div>}
          </div>

          <p className="msg-note">
            Academic year defaults from your computer's
            date, using 1 September as the start.
            You can edit it. The heading uses the first DBQ
            group's topic in the selected
            language. A blank topic adds no dash.
            {!headingOnly && " Total marks include every question row once."}
          </p>

          {!headingOnly && total === null && (
            <p className="msg-warning">
              A marks field could not be read as a number.
              Use entries such as 3, [3 marks] or [3分]
              so the score box can be calculated.
            </p>
          )}
        </>
      )}
    </section>
  );
}

function WorksheetPreview({
  paper,
  blocks,
  language
}) {
  if (!paper.worksheet?.enabled) return null;

  const total = worksheetTotal(blocks);

  return (
    <div className="qp-worksheet-preview">
      <div className="qp-worksheet-preview-details">
        <p className="qp-worksheet-preview-title">
          {worksheetTitle(paper, language)}
        </p>

        <div className="qp-worksheet-student-row">
          <span>
            {language === "zh" ? "姓名：" : "Name:"}
            {" "}
            <span className="qp-student-line" />
          </span>

          <span>
            {language === "zh" ? "班別：" : "Class:"}
            {" "}
            <span className="qp-class-line" />
            {" (　  )"}
          </span>
        </div>

        <div className="qp-worksheet-date-row">
          {language === "zh" ? "日期：" : "Date:"}
          {" "}
          <span className="qp-student-line" />
        </div>
      </div>

      <div className="qp-worksheet-score">
        /{total === null ? "?" : total}
      </div>
    </div>
  );
}

function sourceName(source) {
  return source.label.trim();
}

export function sourceInstruction(
  sources,
  language = "en"
) {
  const labels = sources
    .map(sourceName)
    .filter(Boolean);

  if (!labels.length) return "";

  if (language === "zh") {
    return `細閱資料${labels.join("及")}。`;
  }

  if (labels.length === 1) {
    return `Study Source ${labels[0]}.`;
  }

  if (labels.length === 2) {
    return `Study Sources ${labels[0]} and ${labels[1]}.`;
  }

  return (
    `Study Sources ${labels.slice(0, -1).join(", ")}` +
    ` and ${labels[labels.length - 1]}.`
  );
}

export function paperSectionId(block, paper) {
  const exists = paper.sections.some(
    section => section.id === block.paperSectionId
  );

  return exists
    ? block.paperSectionId
    : paper.sections[0]?.id;
}

function keepSourceReferencesTogether(value) {
  return String(value ?? "").replace(
    /\b(Sources?)[ \t\u00A0]+([A-Z])\b/gi,
    "$1\u00A0$2"
  );
}

function Rich({
  text,
  automaticNumbers = false,
  language = "en"
}) {
  /*
   * automaticNumbers is enabled for question wording.
   * Keep source references together in that wording.
   */
  const outputText = automaticNumbers
    ? keepSourceReferencesTogether(text)
    : text;

  const parts = richParts(outputText).flatMap(part => {
    if (part.emphasized || !automaticNumbers) {
      return [part];
    }

    const splitPattern = language === "zh"
      ? /(一項|一個|兩項|兩個)/g
      : /(\b(?:one|two)\b)/gi;

    const exactPattern = language === "zh"
      ? /^(?:一項|一個|兩項|兩個)$/
      : /^(?:one|two)$/i;

    return part.text
      .split(splitPattern)
      .filter(Boolean)
      .map(value => ({
        text: value,
        emphasized: exactPattern.test(value)
      }));
  });

  return parts.map((part, index) => {
    if (!part.emphasized) {
      return (
        <React.Fragment key={index}>
          {part.text}
        </React.Fragment>
      );
    }

    return (
      <strong key={index}>
        {language === "zh"
          ? part.text
          : <em>{part.text}</em>}
      </strong>
    );
  });
}

function Field({
  label,
  value,
  onChange,
  multiline = false,
  type = "text",
  min,
  max,
  disabled = false
}) {
  const Control = multiline ? "textarea" : "input";

  return (
    <label className="msg-field">
      <span>{label}</span>

      <Control
        value={value}
        disabled={disabled}
        onChange={event => onChange(event.target.value)}
        {...(
          multiline
            ? { rows: 3 }
            : { type, min, max }
        )}
      />
    </label>
  );
}

function coveredByMerge(merges, row, col) {
  return (merges || []).some(merge =>
    row >= merge.row &&
    row < merge.row + merge.rowSpan &&
    col >= merge.col &&
    col < merge.col + merge.colSpan &&
    (row !== merge.row || col !== merge.col)
  );
}

function TableMergeEditor({ source, original, onChange }) {
  const [values, setValues] = React.useState(["1", "1", "1", "2"]);
  const [error, setError] = React.useState("");
  const merges = source.merges || [];

  function addMerge() {
    try {
      if (values.some(value => !/^[1-9]\d*$/.test(value))) {
        throw new Error("Enter a positive whole number in all four boxes.");
      }

      const [row, col, rowSpan, colSpan] = values.map(Number);

      const checked = validateTableMerges(
        [...merges, { row: row - 1, col: col - 1, rowSpan, colSpan }],
        source.rows,
        source.columns,
        [source.cells, original?.cells, original?.cellsZh],
        message => { throw new Error(message); },
        source.label
      );

      onChange(checked);
      setError("");
    } catch (problem) {
      setError(problem.message);
    }
  }

  return (
    <details className="msg-descriptor-details">
      <summary>Merged cells ({merges.length})</summary>

      <div className="msg-descriptor-body">
        <p className="msg-note">
          Count rows and columns from 1. Enter the top-left cell
          and how many rows and columns to cover. For example, to join
          the first three cells of row 1, enter 1, 1, 1, 3.
          Keep the text in the top-left cell and leave the other
          cells blank in both languages.
        </p>

        <div className="qp-width-settings">
          {["Start row", "Start column", "Rows to span", "Columns to span"]
            .map((label, index) => (
              <Field
                key={label}
                label={label}
                type="number"
                min={1}
                value={values[index]}
                onChange={value => setValues(previous =>
                  previous.map((item, i) => i === index ? value : item)
                )}
              />
            ))}
        </div>

        <button type="button" onClick={addMerge}>
          Merge cells
        </button>

        {error && <p className="msg-warning" role="alert">{error}</p>}

        {merges.map((merge, index) => (
          <div className="msg-actions" key={`${merge.row}-${merge.col}`}>
            <span>
              Row {merge.row + 1}, column {merge.col + 1}
              {" — "}{merge.rowSpan} row(s) × {merge.colSpan} column(s)
            </span>

            <button
              type="button"
              onClick={() => {
                onChange(merges.filter((_, i) => i !== index));
                setError("");
              }}
            >
              Unmerge
            </button>
          </div>
        ))}
      </div>
    </details>
  );
}

function resizeSource(source, rows, columns) {
  return {
    ...source,
    rows,
    columns,

    merges: (source.merges || []).filter(merge =>
      merge.row + merge.rowSpan <= rows &&
      merge.col + merge.colSpan <= columns
    ),

    widths: Array.from(
      { length: columns },
      (_, index) => source.widths[index] || 1
    ),

    cells: resizedCells(source.cells, rows, columns)
  };
}

function boundedInteger(value, minimum, maximum) {
  const number = Number(value);

  if (!Number.isInteger(number)) return null;
  if (number < minimum || number > maximum) return null;

  return number;
}

function questionMarks(value, language = "en") {
  const text = String(value || "").trim();

  const match = text.match(
    /^\[?\s*(\d+)\s*(?:marks?|分)?\s*\]?$/i
  );

  if (!match) return text;

  const number = Number(match[1]);

  if (language === "zh") {
    return `(${number}分)`;
  }

  return `(${number}\u00A0${number === 1 ? "mark" : "marks"})`;
}

function PreviewSource({ source, language = "en" }) {
  const total = source.widths.reduce(
    (sum, width) => sum + Number(width || 0),
    0
  ) || 1;

  const grid = source.type === "table"
    ? tableGrid(source.rows, source.columns, source.merges)
    : [];

  const extracts = source.type === "extract"
    ? extractParagraphs(source.extract)
    : [];

  return (
    <div className="qp-preview-source">
<p className="qp-source-label">
        {language === "zh"
          ? `資料${source.label}`
          : `SOURCE ${source.label}`}
      </p>

      {source.description.trim() && (
        <p className="qp-source-description">
<Rich
            text={source.description}
            language={language}
          />
        </p>
      )}

      {source.type === "table" && (
        <table className="qp-preview-source-table">
          <colgroup>
            {source.widths.map((width, index) => (
              <col
                key={index}
                style={{
                  width: `${Number(width) / total * 100}%`
                }}
              />
            ))}
          </colgroup>

          <tbody>
            {source.cells.map((row, r) => (
              <tr key={r}>
                {row.map((text, c) => {
                  const merge = grid[r][c];

                  if (merge && (merge.row !== r || merge.col !== c)) {
                    return null;
                  }

                  const centered = r === 0 || c === 0;

                  return (
                    <td
                      key={c}
                      rowSpan={merge?.rowSpan || 1}
                      colSpan={merge?.colSpan || 1}
                      style={{
                        verticalAlign: centered ? "middle" : "top",
                        fontWeight: source.headerRow && r === 0
                          ? "bold"
                          : "normal"
                      }}
                    >
                      {tableCellParagraphs(text).map((item, index) => (
                        <p
                          key={index}
                          className={item.bullet
                            ? "qp-cell-paragraph qp-cell-bullet"
                            : "qp-cell-paragraph"}
                          style={{
                            textAlign: centered && !item.bullet
                              ? "center"
                              : "left"
                          }}
                        >
                          {item.bullet && (
                            <span className="qp-cell-dash">-</span>
                          )}
                          {item.text
                            ? <Rich text={item.text} language={language} />
                            : "\u00A0"}
                        </p>
                      ))}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {source.type === "extract" && (
        <div className="qp-preview-extract">
          {extracts.length
            ? extracts.map((item, index) => (
                <p
                  key={index}
                  style={{
                    textAlign: item.justify ? "justify" : "left",
                    marginBottom: item.gapAfter ? "12pt" : 0
                  }}
                >
                  <Rich text={item.text} language={language} />
                </p>
              ))
            : <p>&nbsp;</p>}
        </div>
      )}

{source.type === "picture" && (
        <div
          className="qp-preview-picture"
          style={{
            minHeight: `${source.pictureHeight}mm`
          }}
        >
          Picture space — paste your picture into Word
          after downloading
        </div>
      )}

      {source.captionEnabled && source.caption?.trim() && (
        <p className="qp-source-caption">
          <Rich
            text={source.caption}
            language={language}
          />
        </p>
      )}
    </div>
  );
}

/*
 * A language-specific view of the same source structure.
 * Source labels, types, sizes and table dimensions are shared.
 * Text contents are separate.
 */
export function localizePaper(paper, language = "en") {
  if (language !== "zh") return paper;

  return {
    ...paper,

    sections: paper.sections.map(section => ({
      ...section,

      topic: section.topicZh || "",

      sources: section.sources.map(source => ({
        ...source,

description: source.descriptionZh || "",
        extract: source.extractZh || "",
        caption: source.captionZh || "",

        cells: Array.from(
          { length: source.rows },
          (_, row) =>
            Array.from(
              { length: source.columns },
              (_, column) =>
                source.cellsZh?.[row]?.[column] || ""
            )
        )
      }))
    }))
  };
}

function resizedCells(cells, rows, columns) {
  return Array.from(
    { length: rows },
    (_, row) =>
      Array.from(
        { length: columns },
        (_, column) =>
          cells?.[row]?.[column] || ""
      )
  );
}

function mergeChinesePaper(original, edited) {
  return {
    ...original,
    ...edited,

    sections: edited.sections.map(section => {
      const previous = original.sections.find(
        item => item.id === section.id
      );

      return {
        ...section,

        topic: previous?.topic || "",
        topicZh: section.topic,

        sources: section.sources.map(source => {
          const oldSource = previous?.sources.find(
            item => item.id === source.id
          );

          return {
            ...source,

description: oldSource?.description || "",
            descriptionZh: source.description,

            extract: oldSource?.extract || "",
            extractZh: source.extract,

            caption: oldSource?.caption || "",
            captionZh: source.caption || "",

            cells: resizedCells(
              oldSource?.cells,
              source.rows,
              source.columns
            ),

            cellsZh: source.cells
          };
        })
      };
    })
  };
}

function ExamPreviewText({ value }) {
  return String(value ?? "")
    .split(/(\*{3}[^*\r\n]+\*{3}|\*{2}[^*\r\n]+\*{2})/g)
    .map((part, i) => {
      if (part.startsWith("***") && part.endsWith("***")) {
        return <strong key={i}><em>{part.slice(3, -3)}</em></strong>;
      }
      if (part.startsWith("**") && part.endsWith("**")) {
        return <strong key={i}>{part.slice(2, -2)}</strong>;
      }
      return <React.Fragment key={i}>{part}</React.Fragment>;
    });
}

function ExamCoverPreview({ data, zh }) {
  const labels = data.labels ?? (zh
    ? { date: "日期：", time: "時間：", name: "姓名：", studentClass: "班級：",
        classNumber: "班號：", fullMark: "滿分：", instructions: "考生須知" }
    : { date: "Date:", time: "Time allowed:", name: "Name:", studentClass: "Class:",
        classNumber: "Class\u00A0No.:", fullMark: "Full mark:", instructions: "Instructions" });

  return (
    <div lang={zh ? "zh-TW" : "en"}>
      <div style={{ textAlign: "center", fontWeight: "bold", marginBottom: "1em" }}>
        {data.heading.map((line, i) => <div key={i}>{line}</div>)}
      </div>

      <div style={{
        display: "grid",
        gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)",
        gap: "0.4em 1.5em"
      }}>
        <div>
          {labels.date}{" "}{data.date.before}
          {data.date.suffix && <sup>{data.date.suffix}</sup>}
          {data.date.after}
        </div>
        <div>{labels.name} ________________</div>
        <div>{labels.time} {data.duration}</div>
        <div>{labels.studentClass} _____　{labels.classNumber} _____</div>
        {data.session && <div style={{ gridColumn: "1 / -1" }}>{data.session}</div>}
        <div style={{ gridColumn: "1 / -1" }}>
          {labels.fullMark} {data.fullMark}
        </div>
      </div>

      <p style={{ marginTop: "1.5em" }}><strong>{labels.instructions}</strong></p>
      <ol style={{ paddingLeft: "1.5em" }}>
        {data.instructions.map((value, i) => (
          <li key={i} style={{ marginBottom: "11pt", whiteSpace: "pre-line" }}>
            <ExamPreviewText value={value} />
          </li>
        ))}
      </ol>
    </div>
  );
}

function ExamEssayPreview({ data, zh }) {
  if (!data.essay) return null;

  return (
    <div lang={zh ? "zh-TW" : "en"}>
      {data.essay.title && <p><strong>{data.essay.title}</strong></p>}
      <p><ExamPreviewText value={data.essay.instruction} /></p>
      <ol style={{ paddingLeft: "1.5em" }}>
        {data.essay.questions.map((value, i) => (
          <li key={i} style={{
            marginBottom: i < data.essay.questions.length - 1 ? "62pt" : 0,
            whiteSpace: "pre-line"
          }}>
            <ExamPreviewText value={value} />
          </li>
        ))}
      </ol>
      <p style={{ textAlign: "center", marginTop: "32.5pt" }}>
        <strong>{data.endLabel}</strong>
      </p>
    </div>
  );
}

export default function QuestionPaper({
  paper,
  setPaper,
  blocks,
  updateBlock,
  language = "en",
  examPreview = null
}) {
  const visiblePaper = localizePaper(paper, language);

  function setVisiblePaper(updater) {
    setPaper(previous => {
      const view = localizePaper(previous, language);

      const edited = typeof updater === "function"
        ? updater(view)
        : updater;

      if (language === "zh") {
        return mergeChinesePaper(previous, edited);
      }

      /*
       * Preserve Chinese cells when the English editor
       * changes the shared table dimensions.
       */
      return {
        ...edited,

        sections: edited.sections.map(section => ({
          ...section,

          sources: section.sources.map(source => ({
            ...source,

            cellsZh: resizedCells(
              source.cellsZh,
              source.rows,
              source.columns
            )
          }))
        }))
      };
    });
  }

return (
    <div
      className="qp-language-content"
      lang={language === "zh" ? "zh-TW" : "en"}
    >
      <QuestionPaperEditor
        paper={visiblePaper}
        originalPaper={paper}
        setPaper={setVisiblePaper}
        blocks={blocks.map(block => ({
          ...block,

          number: questionNumber(block.number),
          part: parenthesized(block.part),
          sub: parenthesized(block.sub),

          paperQuestion: language === "zh"
            ? block.paperQuestionZh || ""
            : block.paperQuestion || ""
        }))}
        updateBlock={updateBlock}
        language={language}
        examPreview={examPreview}
      />
    </div>
  );
}

function QuestionPaperEditor({
  paper,
  originalPaper,
  setPaper,
  blocks,
  updateBlock,
  language,
  examPreview
}) {
  const [examPageChoice, setExamPageChoice] = React.useState("cover");
  const [previewResult, setPreviewResult] = React.useState(null);
  const [previewBusy, setPreviewBusy] = React.useState(false);
  const [previewError, setPreviewError] = React.useState(null);

  const examData = previewResult?.request === examPreview
    ? previewResult.data
    : null;

  const previewPaper = examData?.paper ?? paper;
  const previewBlocks = examData?.blocks ?? blocks;
  const essayOnly = examPreview?.essayOnly === true;
  const dbqPages = essayOnly ? [] : previewPaper.sections;
  const pageChoices = [
    { id: "cover", label: "Cover" },
    ...dbqPages.map((section, i) => ({
      id: `dbq-${section.id}`,
      label: `DBQ ${i + 1}`
    })),
    ...(examPreview?.hasEssays
      ? [{ id: "essays", label: essayOnly ? "Paper 2 — Essays" : "Part B — Essays" }]
      : [])
  ];

  const examPage = pageChoices.some(page => page.id === examPageChoice)
    ? examPageChoice
    : "cover";

  async function refreshExamPreview() {
    if (!examPreview || previewBusy) return;

    const request = examPreview;
    setPreviewBusy(true);
    setPreviewError(null);

    try {
      const data = await request.load();
      setPreviewResult({ request, data });
    } catch (error) {
      setPreviewError({
        request,
        message: error.message || "Could not prepare the exam preview."
      });
    } finally {
      setPreviewBusy(false);
    }
  }

  function updateSection(sectionId, patch) {
    setPaper(previous => ({
      ...previous,

      sections: previous.sections.map(section =>
        section.id === sectionId
          ? { ...section, ...patch }
          : section
      )
    }));
  }

  function updateSource(sectionId, sourceId, updater) {
    setPaper(previous => ({
      ...previous,

      sections: previous.sections.map(section =>
        section.id !== sectionId
          ? section
          : {
              ...section,

              sources: section.sources.map(source =>
                source.id === sourceId
                  ? updater(source)
                  : source
              )
            }
      )
    }));
  }

  function addSection() {
    setPaper(previous => ({
      ...previous,
      sections: [
        ...previous.sections,
        makePaperSection()
      ]
    }));
  }

  function removeSection(sectionId) {
    if (paper.sections.length === 1) return;

    if (
      !window.confirm(
        "Remove this source section? Its questions will be moved to the first remaining section. Question wording will not be deleted."
      )
    ) {
      return;
    }

    const remaining = paper.sections.filter(
      section => section.id !== sectionId
    );

    const nextSectionId = remaining[0].id;

    blocks.forEach(block => {
      if (paperSectionId(block, paper) === sectionId) {
        updateBlock(block.id, {
          paperSectionId: nextSectionId
        });
      }
    });

    setPaper(previous => ({
      ...previous,
      sections: previous.sections.filter(
        section => section.id !== sectionId
      )
    }));
  }

  function addSource(section) {
    if (section.sources.length >= 26) return;

    const used = new Set(
      section.sources.map(
        source => source.label.trim().toUpperCase()
      )
    );

    const label =
      "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
        .split("")
        .find(letter => !used.has(letter)) || "";

    updateSection(section.id, {
      sources: [
        ...section.sources,
        makePaperSource(label)
      ]
    });
  }

  function removeSource(section, sourceId) {
    if (
      !window.confirm(
        "Remove this source and its contents?"
      )
    ) {
      return;
    }

    updateSection(section.id, {
      sources: section.sources.filter(
        source => source.id !== sourceId
      )
    });
  }

  function moveSource(section, sourceId, direction) {
    const from = section.sources.findIndex(
      source => source.id === sourceId
    );

    const to = from + direction;

    if (
      from < 0 ||
      to < 0 ||
      to >= section.sources.length
    ) {
      return;
    }

    const sources = [...section.sources];

    [sources[from], sources[to]] = [
      sources[to],
      sources[from]
    ];

    updateSection(section.id, { sources });
  }

  return (
    <>
      <section className="msg-panel" hidden={essayOnly}>
        <div className="msg-section-header">
          <h2>Question-paper sources</h2>

          <button
            type="button"
            onClick={addSection}
          >
+ Add another main question group
          </button>
        </div>

        <p className="msg-note">
          Use the shared overview above for question
          numbers, parts, subquestions, marks and the
          separate English question-paper wording.
          Assign each question to a source section there.
        </p>

        <p className="msg-note">
One main question group contains one topic,
          its sources, and its subquestions—for example,
          Question 2 with Sources A/B and parts (a)–(c).
          If your paper has only one main question,
          keep all rows in Group 1.
        </p>

        {paper.sections.map((section, sectionIndex) => {
          const assignedBlocks = blocks.filter(
            block =>
              paperSectionId(block, paper) === section.id
          );

          const mainNumber = assignedBlocks.find(
            block => block.number.trim()
          )?.number || "";

          return (
            <div
              key={section.id}
              className="qp-section-editor"
            >
              <div className="msg-section-header">
                <h3>
Main question group {sectionIndex + 1}
                  {mainNumber ? ` — Question ${mainNumber}` : ""}
                </h3>

                <button
                  type="button"
                  className="msg-danger"
                  disabled={paper.sections.length === 1}
                  onClick={() =>
                    removeSection(section.id)
                  }
                >
Remove group
                </button>
              </div>

              <Field
                label="Topic — optional; printed in bold"
                value={section.topic}
                onChange={topic =>
                  updateSection(section.id, { topic })
                }
              />

              <p className="qp-instruction-preview">
{sourceInstruction(
                  section.sources,
                  language
                ) || (
                  language === "zh"
                    ? "新增資料以產生指示。"
                    : "Add a source to generate the instruction."
                )}
              </p>

              {section.sources.map(
                (source, sourceIndex) => (
                  <div
                    key={source.id}
                    className="qp-source-editor"
                  >
                    <div className="msg-section-header">
<h3>
                        {language === "zh"
                          ? `資料${source.label || "?"}`
                          : `SOURCE ${source.label || "?"}`}
                      </h3>

                      <div className="msg-inline-actions">
                        <button
                          type="button"
                          disabled={sourceIndex === 0}
                          aria-label="Move source up"
                          onClick={() =>
                            moveSource(
                              section,
                              source.id,
                              -1
                            )
                          }
                        >
                          ↑
                        </button>

                        <button
                          type="button"
                          disabled={
                            sourceIndex ===
                            section.sources.length - 1
                          }
                          aria-label="Move source down"
                          onClick={() =>
                            moveSource(
                              section,
                              source.id,
                              1
                            )
                          }
                        >
                          ↓
                        </button>

                        <button
                          type="button"
                          className="msg-danger"
                          onClick={() =>
                            removeSource(section, source.id)
                          }
                        >
                          Remove source
                        </button>
                      </div>
                    </div>

                    <div className="qp-source-settings">
                      <Field
                        label="Source letter / label"
                        value={source.label}
                        onChange={label =>
                          updateSource(
                            section.id,
                            source.id,
                            current => ({
                              ...current,
                              label
                            })
                          )
                        }
                      />

                      <label className="msg-field">
                        <span>Source type</span>

                        <select
                          value={source.type}
                          onChange={event => {
                            const type = event.target.value;

                            updateSource(
                              section.id,
                              source.id,
                              current => ({
                                ...current,
                                type
                              })
                            );
                          }}
                        >
                          <option value="table">
                            Table
                          </option>

                          <option value="picture">
                            Picture space
                          </option>

                          <option value="extract">
                            Bordered extract
                          </option>
                        </select>
                      </label>
                    </div>

<Field
                      label="Source description — appears below SOURCE heading"
                      multiline
                      value={source.description}
                      onChange={description =>
                        updateSource(
                          section.id,
                          source.id,
                          current => ({
                            ...current,
                            description
                          })
                        )
                      }
                    />

                    <div className="qp-caption-settings">
                      <label className="msg-checkbox">
                        <input
                          type="checkbox"
                          checked={source.captionEnabled === true}
                          onChange={event => {
                            const captionEnabled = event.target.checked;

                            updateSource(
                              section.id,
                              source.id,
                              current => ({
                                ...current,
                                captionEnabled
                              })
                            );
                          }}
                        />

                        <span>
                          {language === "zh"
                            ? "在資料框下方加入註解"
                            : "Add a caption below this source"}
                        </span>
                      </label>

                      {source.captionEnabled && (
                        <>
                          <Field
                            label={
                              language === "zh"
                                ? "中文註解 — 顯示在資料框外的下方"
                                : "English caption — appears below and outside the source border"
                            }
                            multiline
                            value={source.caption || ""}
                            onChange={caption =>
                              updateSource(
                                section.id,
                                source.id,
                                current => ({
                                  ...current,
                                  caption
                                })
                              )
                            }
                          />

                          <p className="msg-note">
                            {language === "zh"
                              ? "註解與資料框左邊對齊，使用單行行距，不加入額外空白行。中英文註解分開儲存。取消勾選只會隱藏註解，不會刪除文字。"
                              : "The caption starts at the source border's left edge, uses single line spacing, and adds no extra blank lines. English and Chinese captions are stored separately. Unchecking hides the caption without deleting its text."}
                          </p>
                        </>
                      )}
                    </div>

                    {source.type === "table" && (
                      <>
                        <div className="qp-source-settings">
                          <Field
                            label="Rows — 1 to 60"
                            type="number"
                            min={1}
                            max={60}
                            value={source.rows}
                            onChange={value => {
                              const rows = boundedInteger(
                                value,
                                1,
                                60
                              );

                              if (rows === null) return;

                              if (
                                rows < source.rows &&
                                !window.confirm(
                                  "Reducing rows deletes those cells in both languages and unmerges any area crossing the new edge. Continue?"
                                )
                              ) {
                                return;
                              }

                              updateSource(
                                section.id,
                                source.id,
                                current =>
                                  resizeSource(
                                    current,
                                    rows,
                                    current.columns
                                  )
                              );
                            }}
                          />

                          <Field
                            label="Columns — 1 to 10"
                            type="number"
                            min={1}
                            max={10}
                            value={source.columns}
                            onChange={value => {
                              const columns = boundedInteger(
                                value,
                                1,
                                10
                              );

                              if (columns === null) return;

                              if (
                                columns < source.columns &&
                                !window.confirm(
                                  "Reducing columns deletes those cells in both languages and unmerges any area crossing the new edge. Continue?"
                                )
                              ) {
                                return;
                              }

                              updateSource(
                                section.id,
                                source.id,
                                current =>
                                  resizeSource(
                                    current,
                                    current.rows,
                                    columns
                                  )
                              );
                            }}
                          />
                        </div>

                        <label className="msg-checkbox">
                          <input
                            type="checkbox"
                            checked={source.headerRow}
                            onChange={event => {
                              const headerRow =
                                event.target.checked;

                              updateSource(
                                section.id,
                                source.id,
                                current => ({
                                  ...current,
                                  headerRow
                                })
                              );
                            }}
                          />

                          <span>
                            First row is a bold header row
                          </span>
                        </label>

                        <p className="msg-note">
                          Column widths are relative weights:
                          25 and 75 gives 25% and 75%.
                          Columns share their width across
                          all rows. All table borders are shown.
                        </p>

                        <div className="qp-width-settings">
                          {source.widths.map(
                            (width, columnIndex) => (
                              <Field
                                key={columnIndex}
                                label={
                                  `Column ${columnIndex + 1} width`
                                }
                                type="number"
                                min={1}
                                max={1000}
                                value={width}
                                onChange={value => {
                                  const next = Number(value);

                                  if (
                                    !Number.isFinite(next) ||
                                    next < 1 ||
                                    next > 1000
                                  ) {
                                    return;
                                  }

                                  updateSource(
                                    section.id,
                                    source.id,
                                    current => ({
                                      ...current,

                                      widths:
                                        current.widths.map(
                                          (item, index) =>
                                            index === columnIndex
                                              ? next
                                              : item
                                        )
                                    })
                                  );
                                }}
                              />
                            )
                          )}
                        </div>

                        <TableMergeEditor
                          source={source}
                          original={originalPaper.sections
                            .find(item => item.id === section.id)
                            ?.sources.find(item => item.id === source.id)}
                          onChange={merges =>
                            updateSource(section.id, source.id, current => ({
                              ...current,
                              merges
                            }))
                          }
                        />

                        <p className="msg-note">
                          For point form, start each item on a new line
                          with a hyphen and a space, for example: - First point
                        </p>

                        <div className="msg-overview-scroll">
                          <table className="qp-table-editor">
                            <tbody>
                              {source.cells.map(
                                (row, rowIndex) => (
                                  <tr key={rowIndex}>
                                    {row.map(
                                      (text, columnIndex) => (
                                        <td key={columnIndex}>
                                          <Field
                                            label={
                                              `Row ${rowIndex + 1}, column ${columnIndex + 1}` +
                                              (coveredByMerge(source.merges, rowIndex, columnIndex)
                                                ? " — covered by merge"
                                                : "")
                                            }
                                            disabled={coveredByMerge(
                                              source.merges, rowIndex, columnIndex
                                            )}
                                            multiline
                                            value={text}
                                            onChange={value =>
                                              updateSource(
                                                section.id,
                                                source.id,
                                                current => ({
                                                  ...current,

                                                  cells:
                                                    current.cells.map(
                                                      (currentRow, r) =>
                                                        r !== rowIndex
                                                          ? currentRow
                                                          : currentRow.map(
                                                              (cell, c) =>
                                                                c === columnIndex
                                                                  ? value
                                                                  : cell
                                                            )
                                                    )
                                                })
                                              )
                                            }
                                          />
                                        </td>
                                      )
                                    )}
                                  </tr>
                                )
                              )}
                            </tbody>
                          </table>
                        </div>
                      </>
                    )}

                    {source.type === "extract" && (
                      <>
                        <Field
                          label="Extract content"
                          multiline
                          value={source.extract}
                          onChange={extract =>
                            updateSource(
                              section.id,
                              source.id,
                              current => ({
                                ...current,
                                extract
                              })
                            )
                          }
                        />

                        <p className="msg-note">
                          Let ordinary prose wrap by itself. Leave an empty
                          line between paragraphs. Use a single Enter where
                          a new line is intentional, such as in a subtitle
                          or song. Short lines stay left-aligned; longer
                          prose is justified where it wraps.
                        </p>
                      </>
                    )}

                    {source.type === "picture" && (
                      <>
                        <Field
                          label="Reserved picture height — millimetres, 10 to 200"
                          type="number"
                          min={10}
                          max={200}
                          value={source.pictureHeight}
                          onChange={value => {
                            const height = Number(value);

                            if (
                              !Number.isFinite(height) ||
                              height < 10 ||
                              height > 200
                            ) {
                              return;
                            }

                            updateSource(
                              section.id,
                              source.id,
                              current => ({
                                ...current,
                                pictureHeight: height
                              })
                            );
                          }}
                        />

                        <p className="msg-note">
                          The downloaded document contains
                          blank space, not an uploaded image.
                          Paste your picture into that
                          space in Word.
                        </p>
                      </>
                    )}
                  </div>
                )
              )}

              <button
                type="button"
                disabled={section.sources.length >= 26}
                onClick={() => addSource(section)}
              >
                + Add source
              </button>
            </div>
          );
        })}
      </section>

      <section className="msg-panel">
        <h2>Question-paper preview</h2>

        <p className="msg-note">
English: ***text*** means bold italic.
          Chinese: ***文字*** means bold only.
English whole words “one” and “two” are
          automatically bold italic. Chinese phrases
          “一項”, “一個”, “兩項” and “兩個” are
          automatically bold only. This automatic
          formatting is not copied to the marking scheme.
          Marks remain together at the end of the question.
        </p>

        {examPreview && (
          <>
            <div className="msg-actions">
              <label className="msg-field msg-compact-field">
                <span>Exam preview page</span>
                <select
                  value={examPage}
                  onChange={event => setExamPageChoice(event.target.value)}
                >
                  {pageChoices.map(page => (
                    <option key={page.id} value={page.id}>{page.label}</option>
                  ))}
                </select>
              </label>

              <button type="button" disabled={previewBusy} onClick={refreshExamPreview}>
                {previewBusy ? "Preparing preview…" : "Refresh exam preview"}
              </button>
            </div>

            <p className="msg-note">
              Refresh after editing to see the cover, calculated times and
              essay instructions. Word determines the exact printed page breaks.
            </p>

            {previewError?.request === examPreview && (
              <p className="msg-warning" role="alert">{previewError.message}</p>
            )}
          </>
        )}

        <div className="msg-preview-scroll">
          <div className="qp-preview">
            {!examPreview && (
              <WorksheetPreview paper={paper} blocks={blocks} language={language} />
            )}

            {examPreview && examPage === "cover" && examData && (
              <ExamCoverPreview data={examData} zh={language === "zh"} />
            )}

            {examPreview && examPage === "essays" && examData && (
              <ExamEssayPreview data={examData} zh={language === "zh"} />
            )}

            {examPreview && !examData && (examPage === "cover" || examPage === "essays") && (
              <p className="msg-note">
                Fill in the Exam cover step (and any essay questions), then click “Refresh exam preview” to show this page.
              </p>
            )}

            {dbqPages.map((section, sectionIndex) => {
              if (examPreview && examPage !== `dbq-${section.id}`) return null;

              const questions = previewBlocks.filter(
                block => paperSectionId(block, previewPaper) === section.id
              );

              const mainNumber = questions.find(
                block => block.number.trim()
              )?.number || "";

              return (
                <React.Fragment key={section.id}>
                  {examPreview && sectionIndex === 0 && examData?.dbqLeadIn && (
                    <p><ExamPreviewText value={examData.dbqLeadIn} /></p>
                  )}

                  <div className="qp-preview-section">
                    <div className="qp-preview-main-number">
                      {mainNumber}
                    </div>

                    <div className="qp-preview-main-content">
                      {(examPreview || !paper.worksheet?.enabled) &&
                      section.topic.trim() && (
                        <p className="qp-preview-topic">
                          <Rich
                            text={section.topic}
                            language={language}
                          />
                        </p>
                      )}

                    <p className="qp-preview-instruction">
{sourceInstruction(
                        section.sources,
                        language
                      )}
                    </p>

                    {section.sources.map(source => (
<PreviewSource
                        key={source.id}
                        source={source}
                        language={language}
                      />
                    ))}

                    <div className="qp-preview-questions">
                      {questions.map(block => (
                        <div
                          key={block.id}
                          className="qp-preview-question"
                        >
                          <div>{block.part}</div>
                          <div>{block.sub}</div>

<div className="qp-preview-question-text" style={{ minWidth: 0, paddingRight: 0 }}>
                            {(block.paperQuestion || "")
                              .trimEnd()
                              .split(/\r\n|\r|\n/)
                              .map((line, index, lines) => (
                                <p
                                  key={index}
                                  style={{
                                    margin: 0,
                                    display: "flow-root",
                                    textAlign: "justify",
                                    textAlignLast: "left"
                                  }}
                                >
                                  {line ? (
                                    <Rich
                                      text={line}
                                      automaticNumbers
                                      language={language}
                                    />
                                  ) : "\u00A0"}

                                  {index === lines.length - 1 && block.marks.trim() && (
                                    <>
                                      {" "}
                                      <span style={{
                                        float: "right",
                                        marginLeft: "0.75em",
                                        whiteSpace: "nowrap"
                                      }}>
                                        {questionMarks(block.marks, language)}
                                      </span>
                                    </>
                                  )}
                                </p>
                              ))}
                          </div>
                        </div>
                      ))}
                    </div>
                    </div>
                  </div>

                  {examPreview && !examPreview.hasEssays &&
                    sectionIndex === previewPaper.sections.length - 1 && (
                      <p style={{ textAlign: "center", marginTop: "32.5pt" }}>
                        <strong>{examData?.endLabel ?? (language === "zh" ? "試卷完" : "END OF PAPER")}</strong>
                      </p>
                    )}
                </React.Fragment>
              );
            })}

            {examData?.footerLabel && (
              <footer style={{ marginTop: "24pt", fontSize: "10pt" }}>
                {examData.footerLabel}
              </footer>
            )}
          </div>
        </div>
      </section>
    </>
  );
}