import { dbqQuestionLabel } from "../../../../functions/marking-scheme/juniorDbq.mjs";
import { writtenMarksLabel } from "../../../../functions/marking-scheme/juniorWritten.mjs";
import {
  CUSTOM_TITLE, firstQuestionNumber, isOutline, isWritten, juniorTitle, letter, usesMcSheet
} from "../juniorSections.js";
import { juniorQuestionCount, matchingStart } from "../markingSchemeModel.js";

const NUMBERS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September",
  "October", "November", "December"];

const wholeNumber = (value, max) => /^\d+$/.test(value ?? "") && Number(value) >= 1 && Number(value) <= max;
const plural = (count, word) => `${count}\u00a0${word}${count === 1 ? "" : "s"}`;

function clock(total) {
  const hour = Math.floor(total / 60) % 24;
  const suffix = total % 1440 === 720 ? "nn" : hour < 12 ? "am" : "pm";
  return `${hour % 12 || 12}:${String(total % 60).padStart(2, "0")} ${suffix}`;
}

function sessionMinutes(draft) {
  const [hour, minute] = draft.cover.startTime.split(":").map(Number);
  return hour * 60 + minute;
}

function sentence(values) {
  return values.length < 3 ? values.join(" and ") : `${values.slice(0, -1).join(", ")} and ${values.at(-1)}`;
}

/** The cover wording the Word export prints. Blank values stay blank. */
export function juniorCoverText(draft) {
  const { cover, sections } = draft;
  const uniformTest = draft.printStyle === "uniformTest";
  const minutes = Number(draft.duration);
  const hours = Math.floor(minutes / 60);
  const [year, month, day] = cover.date.split("-").map(Number);
  const suffix = day >= 11 && day <= 13 ? "th" : { 1: "st", 2: "nd", 3: "rd" }[day % 10] ?? "th";
  const total = sections.reduce((sum, item) => sum + Number(item.marks), 0);

  return {
    title: `${juniorTitle(draft)}${cover.academicYear.trim() ? ` (${cover.academicYear.trim()})` : ""}`,
    date: cover.date ? { day: String(day), suffix, rest: ` ${MONTHS[month - 1]} ${year}` } : null,
    duration: !wholeNumber(draft.duration, 1439) ? ""
      : uniformTest
        ? [hours && `${hours}\u00a0${hours === 1 ? "hr" : "hrs"}`, minutes % 60 && `${minutes % 60}\u00a0mins`]
          .filter(Boolean).join("    ")
        : [hours && plural(hours, "hour"), minutes % 60 && plural(minutes % 60, "minute")].filter(Boolean).join(" "),
    session: cover.startTime && wholeNumber(draft.duration, 1439)
      ? `${clock(sessionMinutes(draft))} – ${clock(sessionMinutes(draft) + minutes)}` : "",
    fullMark: Number.isFinite(total) ? String(total) : "—",
    labels: { time: uniformTest ? "Time Allowed:" : "Time allowed:" },
    instructions: [
      `This paper consists of ${NUMBERS[sections.length] ?? sections.length} section${sections.length === 1 ? "" : "s"}. Students must complete all the questions.`,
      answerInstructions(draft, uniformTest)
    ],
    end: uniformTest ? "END OF QUESTION PAPER" : "END OF PAPER",
    footer: [cover.academicYear.trim(), juniorTitle(draft).trim(), cover.form, "HIST", "QP"].filter(Boolean).join(" / ")
  };
}

function answerInstructions(draft, uniformTest) {
  const entries = draft.sections.map((item, index) => ({ item, index, name: letter(index) }));
  const mc = entries.filter(({ item }) => draft.useMcSheet && usesMcSheet(item));
  if (!mc.length) return uniformTest ? "Write all answers on the answer sheet." : "Attempt all sections on the answer sheet.";
  const names = list => `Section${list.length === 1 ? "" : "s"} ${sentence(list.map(entry => entry.name))}`;
  const { item, index } = mc.at(-1);
  const last = (firstQuestionNumber(draft, index) ?? NaN) + juniorQuestionCount(item) - 1;
  const range = last === 1 ? "Question 1" : `Questions 1 – ${last > 0 ? last : "—"}`;
  const written = entries.filter(entry => !mc.includes(entry));
  return [
    `Attempt ${names(mc)} (${range}) on the MC answer sheet.`,
    ...(written.length ? [`Attempt ${names(written)} on the answer sheet.`] : [])
  ].join("\n");
}

/**
 * Problems in plain words, each with the place to fix it.
 * level "error" stops the Word download; "note" does not.
 */
export function checkPaper(draft) {
  const issues = [];
  const add = (message, place, level = "error") => issues.push({ message, level, ...place });
  const blank = value => !String(value ?? "").trim();

  const cover = field => ({ sectionId: "cover", id: "cover", field });
  if (blank(draft.cover.schoolEn)) add("Cover: type the school name.", cover("school"));
  if (draft.titleChoice === CUSTOM_TITLE && blank(draft.customTitle)) {
    add("Cover: enter the examination title.", cover("title"));
  }
  if (!wholeNumber(draft.duration, 1439)) add("Cover: enter the time allowed, in minutes.", cover("duration"));
  else if (draft.cover.startTime && sessionMinutes(draft) + Number(draft.duration) >= 1440) {
    add("Cover: the exam would end after midnight. Check the start time and time allowed.", cover("start"));
  }
  if (!draft.cover.date) add("Cover: the exam date is blank.", cover("date"), "note");
  if (!draft.cover.startTime) add("Cover: the start time is blank.", cover("start"), "note");

  draft.sections.forEach((section, index) => {
    const name = `Section ${letter(index)}`;
    const place = (id = section.id, field = "title") => ({ sectionId: section.id, id, field });
    if (blank(section.title)) add(`${name}: type a section title.`, place());
    if (!wholeNumber(section.marks, 1000)) add(`${name}: enter the section's marks.`, place(section.id, "marks"));
    const onSheet = draft.useMcSheet && usesMcSheet(section);
    const first = firstQuestionNumber(draft, index) ?? 1;

    if (section.type === "mc") {
      section.questions.forEach((question, i) => {
        const label = `${name}, question ${first + i}`;
        const lines = question.prompt.split(/\r\n|\r|\n/);
        if (blank(question.prompt)) add(`${label}: type the question.`, place(question.id, "line0"));
        else if (blank(lines[0])) {
          add(`${label}: type the question above its statements.`, place(question.id, "line0"), "note");
        }
        const empty = question.options.flatMap((option, j) => blank(option) ? [j] : []);
        if (empty.length) {
          add(`${label}: ${empty.length === 1 ? "option" : "options"} ${sentence(empty.map(letter))} ${empty.length === 1 ? "is" : "are"} empty.`,
            place(question.id, `option${empty[0]}`));
        }
        const { source } = question;
        if (source && blank(source.extract) && !source.photo && !source.photoPlaceholder) {
          add(`${label}: the extract above it is empty.`, place(question.id, "source.extract"),
            blank(source.instruction) ? "error" : "note");
        }
      });
    } else if (isOutline(section)) {
      add(`${name}: no questions yet. Word will show a heading only.`, place(), "note");
      if (onSheet && !wholeNumber(section.questionCount, 100)) {
        add(`${name}: enter how many questions are on the MC answer sheet.`, place(section.id, "count"));
      }
    } else if (section.type === "matching") {
      const total = juniorQuestionCount(section);
      if (!total || total > 100) add(`${name}: needs between 1 and 100 numbered items.`, place(section.matching[0].id));
      section.matching.forEach((block, i) => {
        const start = matchingStart(section.matching, i, first);
        const check = (items, labels) => items?.forEach((item, j) => {
          if (blank(item.text) && !item.photo && !item.photoPlaceholder) {
            add(`${name}: item ${labels === "letters" ? letter(j) : start + j} is empty.`, place(item.id, "text"));
          }
        });
        check(block.items, block.labels);
        check(block.answers, "letters");
      });
    } else if (section.type === "dbq") {
      section.dbqSets.forEach((set, i) => {
        const label = `${name}, set ${i + 1}`;
        if (!blank(set.marks) && !wholeNumber(set.marks.trim(), 1000)) {
          add(`${label}: the set's marks must be a number.`, place(set.id, "marks"));
        }
        set.sources.forEach((source, j) => {
          if (blank(source.extract) && !source.photoPlaceholder) {
            add(`${label}: source ${j + 1} needs an extract or a photo space.`, place(source.id, "extract"));
          }
        });
        set.questions.forEach((question, j) => {
          const parts = question.subquestions.length
            ? question.subquestions.map((part, k) => [part, dbqQuestionLabel(j, k)])
            : [[question, dbqQuestionLabel(j)]];
          parts.forEach(([part, partLabel]) => {
            if (blank(part.prompt)) add(`${label}, question ${partLabel}: type the question.`, place(part.id, "prompt"));
            if (!writtenMarksLabel(part.marks)) {
              add(`${label}, question ${partLabel}: enter the marks.`, place(part.id, "marks"));
            }
          });
        });
      });
    } else if (isWritten(section)) {
      section.written.forEach((item, i) => {
        const label = `${name}, question ${i + 1}`;
        if (section.type === "chronology") {
          if (blank(item.topic)) add(`${label}: type the topic.`, place(item.id, "topic"));
          item.events.forEach((event, j) => {
            if (blank(event)) add(`${label}: event ${letter(j)} is empty.`, place(item.id, `event${j}`));
          });
        } else if (section.type === "short") {
          if (blank(item.prompt)) add(`${label}: type the question.`, place(item.id, "prompt"));
          if (section.written.length > 1 && !writtenMarksLabel(item.marks)) {
            add(`${label}: enter the marks.`, place(item.id, "marks"));
          }
        } else if (!item.statement.includes("[blank]")) {
          add(`${label}: add at least one lettered blank.`, place(item.id, "statement"));
        }
      });
    }
  });
  return issues;
}

// Buttons at the end of each kind of section.
const ADD = {
  mc: [{ kind: "mc-question", label: "Question" }],
  matching: [
    { kind: "match-columns", label: "Two columns to match" }, { kind: "match-table", label: "Table" },
    { kind: "match-figure", label: "Figure or map space" }
  ],
  chronology: [{ kind: "written", label: "Sequence" }],
  blanks: [{ kind: "written", label: "Statement" }],
  short: [{ kind: "written", label: "Question" }],
  dbq: [{ kind: "dbq-set", label: "DBQ set" }]
};

/** The paper as one list in print order. breakBefore marks pages that Word is told to start. */
export function paperFlow(draft) {
  const uniformTest = draft.printStyle === "uniformTest";
  const flow = [{ key: "cover", type: "cover", sectionId: "cover", id: "cover" }];
  draft.sections.forEach((section, index) => {
    const add = (type, id, extra) => flow.push({ key: `${type}-${id}`, type, sectionId: section.id, index, id, ...extra });
    const buttons = (id, actions, place = "end", nextPart = false) =>
      add("add", id, { key: `add-${place}-${id}`, actions, screenOnly: true, nextPart });
    add("heading", section.id, { keepNext: true, breakBefore: Boolean(section.pageBreakBefore) });
    if (section.type === "mc") {
      section.questions.forEach((question, i) =>
        add("mc", question.id, { position: i, breakBefore: Boolean(question.pageBreakBefore) }));
    } else if (isOutline(section)) {
      add("empty", section.id);
    } else if (section.type === "matching") {
      section.matching.forEach((block, i) => add("matching", block.id, { position: i }));
    } else if (section.type === "dbq") {
      section.dbqSets.forEach((set, i) => {
        add("dbq-lead", set.id, { position: i, keepNext: true, breakBefore: uniformTest && i > 0 });
        set.sources.forEach((source, j) => add("dbq-source", source.id, { position: i, source: j }));
        if (set.sources.length < 2) buttons(set.id, [{ kind: "dbq-source", label: "Second source" }], "source");
        set.questions.forEach((question, j) => add("dbq-question", question.id, { position: i, question: j }));
        buttons(set.questions.at(-1).id, [
          { kind: "dbq-question", label: "Question" }, { kind: "dbq-sub", label: "Sub-question (i), (ii)…" }
        ]);
      });
    } else {
      section.written.forEach((item, i) => add("written", item.id, { position: i }));
    }
    buttons(section.id, ADD[section.type] ?? [], "end", true);
  });
  flow.push({ key: "end", type: "end", sectionId: null, id: "end" });
  return flow;
}
