import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import {
  DECISION_NAMES,
  HISTORICAL_SUMMARY,
  optionsFor,
  optionFor,
  responseFor,
  endingFor,
} from "./gameData.js";

const WORKSHEET_CSS = `
@page {
  size:A4 portrait;
  margin:15mm 18mm;
}

* {
  box-sizing:border-box;
}

html,body {
  margin:0;
  padding:0;
  background:#e5e5e5;
  color:#000;
}

body {
  font:10pt/1.3 "Times New Roman",Times,serif;
}

.print-controls {
  max-width:210mm;
  margin:15px auto;
  padding:14px 18px;
  background:#fff;
  font:14px/1.5 Arial,sans-serif;
}

.print-controls button {
  padding:10px 16px;
  font:inherit;
  cursor:pointer;
}

.print-controls p {
  margin:8px 0 0;
}

.worksheet-page {
  width:210mm;
  padding:15mm 18mm;
  margin:12px auto;
  background:#fff;
}

.worksheet-heading {
  text-align:center;
  font-weight:bold;
  font-size:11pt;
  line-height:1.5;
  margin:0 0 7mm;
}

.worksheet-heading div + div {
  margin-top:1.5mm;
}

.student-fields {
  display:flex;
  justify-content:space-between;
  align-items:center;
  gap:4mm;
  white-space:nowrap;
  font-size:9.5pt;
  margin:0 0 7mm;
}

.section-heading {
  font-weight:bold;
  font-size:10.5pt;
  margin:0 0 3mm;
}

.route {
  margin:0 0 3mm;
  font-size:9.5pt;
}

table {
  width:100%;
  border-collapse:collapse;
  table-layout:fixed;
}

th,td {
  border:1px solid #000;
  padding:2mm;
  text-align:left;
  vertical-align:top;
  overflow-wrap:break-word;
}

th {
  font-weight:normal;
}

.decision-table {
  font-size:9pt;
  line-height:1.25;
}

.decision-table tr {
  break-inside:avoid;
  page-break-inside:avoid;
}

.decision-table strong {
  display:block;
  margin-bottom:1mm;
}

.ending-box {
  border:1px solid #000;
  padding:2.5mm 3mm;
  margin:4mm 0;
  font-size:9pt;
  line-height:1.3;
}

.ending-box ul {
  padding-left:4mm;
  margin:2mm 0 0;
}

.ending-box li + li {
  margin-top:1mm;
}

.historical-reference {
  margin-top:4mm;
  font-size:8.5pt;
  line-height:1.3;
}

.historical-reference p {
  margin:1mm 0 0;
}

.page-footer {
  margin-top:4mm;
  text-align:right;
  font-size:8.5pt;
}

.reflection-title {
  text-align:center;
  margin:0 0 5mm;
  font-size:11.5pt;
  line-height:1.3;
}

.question-title {
  margin:4mm 0 2mm;
  font-size:10pt;
  line-height:1.3;
}

.prompt {
  font-size:9.5pt;
  line-height:1.3;
  margin:0 0 3mm;
}

.evaluation-table {
  font-size:9.5pt;
  line-height:1.3;
  margin:2mm 0 3mm;
}

.evaluation-table tbody td {
  height:29mm;
}

.judgement {
  margin:0 0 2mm;
  font-size:9.5pt;
  line-height:1.3;
}

.write-line {
  height:6.5mm;
  border-bottom:1px solid #888;
}

.question-group {
  break-inside:avoid;
  page-break-inside:avoid;
}

/*
 * Final worksheet typography:
 * 12 pt for main content; 10 pt for supporting details.
 * These rules override the earlier font-size declarations.
 */
html {
  -webkit-text-size-adjust:100%;
  text-size-adjust:100%;
}

body {
  font:12pt/1.25 "Times New Roman",Times,serif;
}

.print-controls {
  font:10pt/1.4 Arial,sans-serif;
}

.worksheet-page {
  font-size:12pt;
  line-height:1.25;
}

/* Remove the earlier collection of different heading/text sizes. */
.worksheet-page * {
  font-size:inherit;
}

.worksheet-page .worksheet-heading {
  font-size:12pt;
  line-height:1.3;
  margin:0 0 5mm;
}

.worksheet-heading div + div {
  margin-top:1mm;
}

.worksheet-page .student-fields {
  font-size:12pt;
  gap:3mm;
  margin:0 0 5mm;
}

.worksheet-page .section-heading {
  font-size:12pt;
  margin:0 0 2mm;
}

.worksheet-page .route {
  font-size:10pt;
  margin:0 0 2mm;
}

/*
 * The decision table keeps its main labels at 12 pt.
 * Longer descriptions and outcome details use 10 pt.
 */
.worksheet-page .decision-table {
  font-size:12pt;
  line-height:1.2;
}

.worksheet-page .decision-table th {
  font-size:12pt;
}

.worksheet-page .decision-table td {
  font-size:10pt;
}

.worksheet-page .decision-table td:first-child {
  font-size:12pt;
}

.worksheet-page .decision-table strong {
  display:block;
  font-size:12pt;
  line-height:1.15;
  margin-bottom:1mm;
}

.decision-table th,
.decision-table td {
  padding:1.5mm;
}

.worksheet-page .ending-box {
  font-size:12pt;
  line-height:1.2;
  padding:2mm 3mm;
  margin:3mm 0;
  break-inside:avoid;
  page-break-inside:avoid;
}

.worksheet-page .ending-box ul {
  font-size:10pt;
  line-height:1.25;
  margin:1.5mm 0 0;
}

.ending-box li + li {
  margin-top:0.75mm;
}

.worksheet-page .historical-reference {
  font-size:12pt;
  line-height:1.2;
  margin-top:3mm;
  break-inside:avoid;
  page-break-inside:avoid;
}

.worksheet-page .historical-reference p {
  font-size:10pt;
  line-height:1.25;
  margin:1mm 0 0;
}

.worksheet-page .page-footer {
  font-size:10pt;
  line-height:1.2;
  margin-top:3mm;
  break-before:avoid;
  page-break-before:avoid;
}

/* Page two */
.worksheet-page .reflection-title {
  font-size:12pt;
  line-height:1.25;
  margin:0 0 5mm;
}

.worksheet-page .question-title {
  font-size:12pt;
  line-height:1.25;
  margin:4mm 0 2mm;
}

.worksheet-page .prompt {
  font-size:10pt;
  line-height:1.3;
  margin:0 0 3mm;
}

.worksheet-page .evaluation-table {
  font-size:12pt;
  line-height:1.2;
  margin:2mm 0 4mm;
}

/* Centre column headings on both pages. */
.worksheet-page .decision-table th,
.worksheet-page .evaluation-table th {
  text-align:center;
  vertical-align:middle;
  padding:2mm;
}

/*
 * Give the Decision column more room:
 * Decision 25% | What I chose 42% | What happened next 33%
 */
.worksheet-page .decision-table {
  width:100%;
  table-layout:fixed;
}

.worksheet-page .decision-table col:nth-child(1),
.worksheet-page .decision-table th:nth-child(1),
.worksheet-page .decision-table td:nth-child(1) {
  width:25% !important;
}

.worksheet-page .decision-table col:nth-child(2),
.worksheet-page .decision-table th:nth-child(2),
.worksheet-page .decision-table td:nth-child(2) {
  width:42% !important;
}

.worksheet-page .decision-table col:nth-child(3),
.worksheet-page .decision-table th:nth-child(3),
.worksheet-page .decision-table td:nth-child(3) {
  width:33% !important;
}

/*
 * Keep decision names vertically centred and retain
 * the numbering indent. Wrap only between words.
 */
.worksheet-page .decision-table tbody td:first-child {
  text-align:left;
  vertical-align:middle;
  padding-left:calc(1.5mm + 1.1em);
  text-indent:-1.1em;
  white-space:normal;
  word-break:normal;
  overflow-wrap:normal;
  hyphens:none;
}

/* Keep the longer explanations aligned to the top. */
.worksheet-page .decision-table tbody td:not(:first-child) {
  text-align:left;
  vertical-align:top;
}

/* Preserve the writing space in the reflection table. */
.worksheet-page .evaluation-table tbody td {
  height:44mm;
  vertical-align:top;
}

/*
 * Hanging indents for question numbers on page two.
 * A wrapped line starts beneath the question text,
 * rather than beneath its number.
 */
.worksheet-page .question-title {
  padding-left:1.1em;
  text-indent:-1.1em;
}

/* Two clearly separated instructions for Question 2. */
.worksheet-page .answer-steps {
  font-size:10pt;
  line-height:1.3;
  margin:0 0 3mm;
  padding-left:2em;
  list-style-type:lower-alpha;
}

.worksheet-page .answer-steps li {
  padding-left:0.3em;
}

.worksheet-page .answer-steps li + li {
  margin-top:2mm;
}

.write-line {
  height:7mm;
  border-bottom:1px solid #888;
}



@media print {
  html,body {
    background:#fff;
    width:auto;
    height:auto;
  }

  .print-controls {
    display:none !important;
  }

  .worksheet-page {
    width:auto;
    padding:0;
    margin:0;
    break-after:page;
    page-break-after:always;
  }

  .worksheet-page:last-child {
    break-after:auto;
    page-break-after:auto;
  }

  .worksheet-page,
  .worksheet-page * {
    color:#000 !important;
    box-shadow:none !important;
    text-shadow:none !important;
  }
}
`;

function routeCode(answers) {
  return answers.map((id, index) => {
    const position = optionsFor(index + 1, answers)
      .findIndex(option => option.id === id);

    return `${index + 1}${String.fromCharCode(65 + position)}`;
  }).join(" – ");
}

function WritingLines({ count }) {
  return Array.from({ length: count }, (_, index) => (
    <div className="write-line" key={index} />
  ));
}

function ReflectionWorksheet({ answers }) {
  const ending = endingFor(answers);
  const route = routeCode(answers);

  return (
    <>
      <section className="worksheet-page">
        <div className="worksheet-heading">
          <div>Kowloon True Light School</div>
          <div>S3 History</div>
          <div>The Shandong Problem in Paris Peace Conference</div>
        </div>

        <div className="student-fields">
          <span>Name: __________________</span>
          <span>Class: ________(&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;)</span>
          <span>Date: __________________</span>
        </div>

        <h2 className="section-heading">
          My decision-making journey
        </h2>

        <p className="route">
          Role: Wellington Koo &nbsp; | &nbsp; Route: {route}
        </p>

        <table className="decision-table">
          <colgroup>
            <col style={{ width: "19%" }} />
            <col style={{ width: "46%" }} />
            <col style={{ width: "35%" }} />
          </colgroup>

          <thead>
            <tr>
              <th>Decision</th>
              <th>What I chose</th>
              <th>What happened next</th>
            </tr>
          </thead>

          <tbody>
            {answers.map((answer, index) => {
              const number = index + 1;
              const option = optionFor(number, answer, answers);
              const response = responseFor(number, answers);

              return (
                <tr key={number}>
                  <td>
                    {number}. {DECISION_NAMES[index]}
                  </td>

                  <td>
                    <strong>{option.label}</strong>
                    {option.text}
                  </td>

                  <td>{response.record}</td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <div className="ending-box">
          <strong>My ending: {ending.title}</strong>

          <ul>
            {ending.facts.map(fact => (
              <li key={fact}>{fact}</li>
            ))}
          </ul>
        </div>

        <div className="historical-reference">
          <strong>Historical reference</strong>
          <p>{HISTORICAL_SUMMARY}</p>
        </div>

        <div className="page-footer">
          Decision record · 1 / 2
        </div>
      </section>

      <section className="worksheet-page">
        <h2 className="reflection-title">
          Reflection — Through the eyes of Wellington Koo
        </h2>

        <div className="question-group">
          <h3 className="question-title">
            1. Was your ending a good ending for China?
          </h3>

          <p className="prompt">
            Use your decision record and closing report. You may consider China’s
            right to govern Shandong, its people’s interests and its
            ability to continue seeking the return of the disputed rights.
            If no problem was fully solved, explain what was protected
            or partly achieved.
          </p>

          <table className="evaluation-table">
            <thead>
              <tr>
                <th>
                  Problems solved, Chinese interests protected,
                  or partial gains
                </th>

                <th>
                  Problems that remained, or new risks created
                </th>
              </tr>
            </thead>

            <tbody>
              <tr>
                <td />
                <td />
              </tr>
            </tbody>
          </table>

          {/* Question 1 is answered in the analysis table above. */}
        </div>

        {/* The former Question 2 has been removed to avoid overlap. */}

        <div className="question-group">
          <h3 className="question-title">
            2. SDG 16: How could international peace negotiations
            be fairer for less powerful countries?
          </h3>

          <p className="prompt">
            SDG 16 — Peace, Justice and Strong Institutions — is a
            modern goal, used here to reflect on the events of 1919.
          </p>

          <p className="prompt">
            <strong>Complete both steps in your answer:</strong>
          </p>

          <ol className="answer-steps" type="a">
            <li>
              Identify one unfairness faced by less powerful countries.
              Use an example from China’s experience in the game.
            </li>
            <li>
              Suggest one change to how international peace negotiations
              are conducted. Explain how it would address this unfairness.
            </li>
          </ol>

          <WritingLines count={9} />
        </div>

        <div className="page-footer">
          Reflection · {route} · 2 / 2
        </div>
      </section>
    </>
  );
}

export function buildReflectionDocument(answers) {
  const content = renderToStaticMarkup(
    <ReflectionWorksheet answers={answers} />
  );

  return (
    '<!DOCTYPE html><html lang="en"><head>' +
    '<meta charset="UTF-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>Wellington Koo — China at the Peace Table</title>' +
    `<style>${WORKSHEET_CSS}</style>` +
    '</head><body>' +
    '<div class="print-controls">' +
    '<button type="button" id="print-worksheet">Print / save as PDF</button>' +
    '<p>A4 portrait. Use 100% scale. Turn off browser headers and footers ' +
    'where your browser provides that option. Check that the preview has two pages.</p>' +
    '</div>' +
    content +
    '<script>' +
    'document.getElementById("print-worksheet").addEventListener("click",function(){window.print();});' +
    '</script>' +
    '</body></html>'
  );
}

export function openReflectionDocument(answers) {
  /*
   * Open synchronously from a tap so Safari does not treat it as
   * an unsolicited pop-up.
   */
  const tab = window.open("", "_blank");

  if (!tab) return false;

  try {
    tab.opener = null;
    tab.document.open();
    tab.document.write(buildReflectionDocument(answers));
    tab.document.close();
    return true;
  } catch {
    tab.close();
    return false;
  }
}

export function downloadReflectionDocument(answers) {
  const blob = new Blob(
    [buildReflectionDocument(answers)],
    { type: "text/html;charset=utf-8" }
  );

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download =
    "Shandong-reflection-" +
    routeCode(answers).replaceAll(" – ", "-") +
    ".html";

  document.body.append(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 60000);
}