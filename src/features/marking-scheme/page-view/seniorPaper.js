import { questionNumber } from "../markingSchemeModel.js";
import { worksheetTotal } from "../paperModel.js";
import {
  dbqLimit, essayList, EXAM_GROUPS, hasEssayPart, hasEssays, localField, minimumEssays, paperGroups, questionLabel,
  sourcesInOrder
} from "./seniorEdits.js";
import { BANDS, essayScheme } from "./schemeEdits.js";

/*
 * The cover and essay wording here repeats functions/marking-scheme/examPaper.cjs,
 * so the page can show it without asking the server. seniorPageView.test.js compares the two.
 */

const DIGITS = "零一二三四五六七八九";
const NUMBERS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September",
  "October", "November", "December"];
const FORMS = { S4: "中四", S5: "中五", S6: "中六" };
const UNKNOWN = "—";

const wholeNumber = (value, min, max) => {
  const text = String(value ?? "").trim();
  const number = Number(text);
  return /^\d+$/.test(text) && number >= min && number <= max ? number : null;
};
const blank = value => !String(value ?? "").trim();
// The exam export is stricter about marks than the worksheet total.
const isExamMark = value => /^\[?\s*\d+\s*(?:marks?|分)?\s*\]?$/i.test(value.trim());

function numberWord(number) {
  return number === null ? UNKNOWN : NUMBERS[number] ?? String(number);
}

function chineseNumber(number) {
  if (number === null) return UNKNOWN;
  if (number < 10) return DIGITS[number];
  const tens = Math.floor(number / 10);
  const ones = number % 10;
  return `${tens === 1 ? "" : DIGITS[tens]}十${ones ? DIGITS[ones] : ""}`;
}

function clock(total) {
  const hour = Math.floor(total / 60) % 24;
  const suffix = total % 1440 === 720 ? "nn" : hour < 12 ? "am" : "pm";
  return `${hour % 12 || 12}:${String(total % 60).padStart(2, "0")} ${suffix}`;
}

function chineseClock(total, showPeriod = true) {
  const hour = Math.floor(total / 60) % 24;
  const minute = total % 60;
  return `${showPeriod ? hour < 12 ? "上午" : "下午" : ""}${chineseNumber(hour % 12 || 12)}時${minute ? `${chineseNumber(minute)}分` : ""}`;
}

function examTimes(exam) {
  const hours = wholeNumber(exam.durationHours ?? "0", 0, 23);
  const minutes = wholeNumber(exam.durationMinutes ?? "0", 0, 59);
  const length = hours === null || minutes === null ? null : hours * 60 + minutes;
  const [hour, minute] = exam.startTime.split(":").map(Number);
  const start = exam.startTime ? hour * 60 + minute : null;
  return { hours, minutes, length, start, end: start === null || length === null ? null : start + length };
}

function sessionText(exam, zh) {
  const { length, start, end } = examTimes(exam);
  if (!length || end === null) return "";
  if (!zh) return `${clock(start)} – ${clock(end)}`;
  const samePeriod = (start < 720) === (end < 720);
  return `${chineseClock(start)}至${chineseClock(end, exam.setup !== "fourDbq" || !samePeriod)}`;
}

function dateText(value, zh) {
  if (!value) return null;
  const [year, month, day] = value.split("-").map(Number);
  if (zh) {
    const years = value.slice(0, 4).replace(/\d/g, digit => DIGITS[Number(digit)]);
    return { before: `${years}年${chineseNumber(month)}月${chineseNumber(day)}日`, suffix: "", after: "" };
  }
  const suffix = day >= 11 && day <= 13 ? "th" : { 1: "st", 2: "nd", 3: "rd" }[day % 10] ?? "th";
  return { before: String(day), suffix, after: ` ${MONTHS[month - 1]} ${year}` };
}

const subquestionRule = zh => zh
  ? "倘若試題設有分題，考生**必須**相應分部作答，否則可能被扣分。"
  : "When a question is divided into a number of sub-questions, you **MUST** divide your answer into different parts accordingly. You risk mark penalties if you do not do so.";
const topicRule = zh => zh
  ? "每題於題首處標示該題所涵蓋的課題。"
  : "The topic covered by each question is indicated at the beginning of each question.";
const marksGuide = zh => zh
  ? "每題佔分於題末括號內顯示，用以提示答案所需之篇幅；答案長度可為一小段或若干小段。"
  : "The maximum mark for each question is indicated in brackets after each question. It is a guide to the length of answer required, which may vary from one to a few short paragraphs.";
const allocation = zh => zh
  ? "考生宜據之以分配時間。答案寫在答題簿上。"
  : " Candidates should allocate their time accordingly. Write your answers in the answer book.";
const answerPaper = zh => zh
  ? "答案寫在答題紙上，每題（非指分題）必須另起新頁作答。"
  : "Write your answers on single-lined answer paper. **Start each question (not sub-question) on a new page.**";

function coverInstructions({ exam, zh, dbqMarks, essayMarks, attempts, marksPerEssay }) {
  const pick = (chinese, english) => zh ? chinese : english;
  const essays = exam.essays.length;

  if (exam.setup === "two") return [
    pick(`本卷共兩題資料題，考生須**全部**作答。每題各佔15分，總分為${dbqMarks}分。`,
      `This paper consists of two **compulsory** data-based questions. Each question carries 15 marks, for a total of ${dbqMarks} marks.`),
    marksGuide(zh) + allocation(zh), subquestionRule(zh), answerPaper(zh), topicRule(zh)
  ];

  if (exam.setup === "fourDbq") return [
    pick("本卷為歷史資料題，**全部**試題均須作答。",
      "This paper consists of **compulsory** History data-based questions. ") + marksGuide(zh),
    subquestionRule(zh),
    pick("答案須寫在答題簿內，每題（非指分題）必須另起新頁作答。",
      "Write your answers in the answer book. **Start each question (not sub-question) on a new page.**"),
    topicRule(zh)
  ];

  if (exam.setup === "essayPaper") return [
    pick(`本卷包括${chineseNumber(essays)}題論述題，考生可任擇**兩題**作答。每題 ${marksPerEssay} 分。`,
      `This paper consists of ${numberWord(essays)} essay-type questions, of which you may attempt any **two**. Each question carries **${marksPerEssay} marks**.`),
    pick("答案須寫在答題簿內，每題必須另起新頁作答。",
      "Write your answers in the answer book. **Start each question on a new page.**")
  ];

  const [weightA, weightB] = [exam.dbqWeight, exam.essayWeight].map(value => String(value ?? "").trim());
  const weight = value => !value ? "" : pick(`，佔總分的${value}%`, ` (${value}% of the total mark)`);
  const { length } = examTimes(exam);
  const time = length > 65 ? length - 65 : null;
  const timeEn = `${time ?? UNKNOWN} ${time === 1 ? "minute" : "minutes"}`;
  const timeZh = time === null || time < 100 ? chineseNumber(time) : String(time);
  const choice = essays === 1 ? pick("", " You must attempt this question.")
    : attempts === essays ? pick("，考生須全部作答", " You must attempt all of them.")
      : pick(`，考生須選答${attempts ?? UNKNOWN}題`, ` You must attempt any **${numberWord(attempts).toUpperCase()}**.`);

  return [
    pick(
      `本卷分甲、乙兩部份，考生須全部作答。甲部共${dbqMarks}分${weight(weightA)}，而乙部共${essayMarks}分${weight(weightB)}。建議用約60分鐘作答甲部，${time ?? UNKNOWN}分鐘作答乙部。`,
      `This paper consists of Part A and Part B. You must attempt both parts. Part A carries ${dbqMarks} marks${weight(weightA)}, and Part B carries ${essayMarks} marks${weight(weightB)}. You are advised to spend approximately 60 minutes on Part A and ${timeEn} on Part B.`),
    pick(
      `考生**必須於首一小時完成甲部資料回應題**，監考員會於開考後一小時收取甲部的答題簿，並於五分鐘後重新開考，考生**須於餘下${timeZh}分鐘完成乙部論述題**。`,
      `You **must complete Part A (Data-based questions) within the first hour**. The invigilator will collect the answer book for Part A one hour after the start of the examination. The examination will resume **five minutes later**, and you **must complete Part B (Essay-type questions) within the remaining ${timeEn}**.`),
    pick("甲部為資料題2題，**全部**試題均須作答。", "Part A consists of two **compulsory** data-based questions. ") +
      marksGuide(zh) + allocation(zh),
    pick(
      `乙部為論述題${essays}題${choice}，考生須以論述形式作答，並須條理分明。`,
      `Part B consists of ${numberWord(essays)} essay-type ${essays === 1 ? "question" : "questions"}.${choice} You are reminded of the necessity of presenting your answer in essay form and in a clear and orderly manner.`),
    subquestionRule(zh), answerPaper(zh), topicRule(zh)
  ];
}

function essayPage({ exam, zh, essayMarks, attempts }) {
  if (!hasEssays(exam)) return null;
  if (exam.setup === "essayPaper") {
    return { title: "", instruction: zh ? "選答**兩題**。" : "Attempt any **two** questions." };
  }
  const count = exam.essays.length;
  const title = zh ? `乙部：論述題(${essayMarks} 分)`
    : `Part B (Essay-type ${count === 1 ? "question" : "questions"}) ${essayMarks} marks`;
  if (attempts === count) {
    return {
      title,
      instruction: count === 1 ? zh ? "回答以下題目。" : "Answer the following question."
        : zh ? "回答以下所有題目。" : "Answer all of the following questions."
    };
  }
  return {
    title,
    instruction: zh ? `從以下${chineseNumber(count)}題中選答**${attempts === 2 ? "兩" : chineseNumber(attempts)}題**。`
      : `Answer any ${attempts === 1 ? "***one***" : `**${numberWord(attempts)}**`} of the following ${numberWord(count)} questions.`
  };
}

/** The exam wording that Word fills in. Values that are missing or wrong show as a dash. */
export function seniorCoverText({ exam, blocks }, language) {
  const zh = language === "zh";
  const { setup } = exam;
  const dbqTotal = EXAM_GROUPS[setup] ? worksheetTotal(blocks) : 0;
  const attempts = setup === "essayPaper" ? 2 : wholeNumber(exam.essayAttempts, 1, exam.essays.length);
  const marksPerEssay = setup === "essayPaper" ? 25 : wholeNumber(exam.essayMarks, 1, 1000);
  const essayTotal = !hasEssays(exam) ? 0 : attempts === null || marksPerEssay === null ? null : attempts * marksPerEssay;
  const dbqMarks = dbqTotal ?? UNKNOWN;
  const essayMarks = essayTotal ?? UNKNOWN;
  const values = { exam, zh, dbqMarks, essayMarks, attempts, marksPerEssay };

  const { hours, minutes } = examTimes(exam);
  const year = exam.academicYear.trim();
  const term = (zh ? exam.termZh : exam.termEn).trim();
  const form = zh ? `${FORMS[exam.form]}${setup === "fourDbq" ? "級" : ""}` : exam.form;
  const number = { fourDbq: 1, essayPaper: 2 }[setup];
  const partA = zh ? `甲部：資料回應題(${dbqMarks} 分)` : `Part A (Data-based questions) ${dbqMarks} marks`;
  const footer = kind => [
    year, term, form, zh ? "歷史" : "HIST",
    number && (zh ? `卷${number === 1 ? "一" : "二"}` : `Paper ${number}`), kind
  ].filter(Boolean).join(" / ");

  return {
    term: year ? `${term} (${year})` : term,
    form: `${form} ${zh ? "歷史" : "History"}`,
    paper: !number ? "" : zh ? number === 1 ? " 試卷一" : " 卷二" : ` Paper ${number}`,
    kind: zh ? "問題紙" : "Question Paper",
    date: dateText(exam.date, zh),
    duration: [
      hours && `${hours}\u00a0${zh ? "小時" : hours === 1 ? "hr" : "hrs"}`,
      minutes && `${minutes}\u00a0${zh ? "分鐘" : "mins"}`
    ].filter(Boolean).join("    "),
    session: sessionText(exam, zh),
    fullMark: dbqTotal === null || essayTotal === null ? UNKNOWN : String(dbqTotal + essayTotal),
    instructionsTitle: zh ? "考生須知" : "Instructions",
    instructions: coverInstructions(values),
    dbqLeadIn: setup === "fourDbq" ? zh ? "本卷各題**均須**作答" : "Attempt **all** questions in this paper."
      : setup === "twoEssay" ? `**${partA}**` : "",
    essay: essayPage(values),
    school: (zh ? exam.schoolZh : exam.schoolEn).trim(),
    end: !zh ? "END OF PAPER" : setup === "essayPaper" ? "全卷完" : "試卷完",
    footer: footer(zh ? "問題紙" : "QP"),
    scheme: {
      kind: zh ? "參考答案" : "Suggested Answer",
      part: !EXAM_GROUPS[setup] ? "" : setup === "twoEssay" ? partA
        : zh ? `資料題（${dbqMarks} 分）` : `Data-based questions — ${dbqMarks} marks`,
      footer: footer(zh ? "參考答案" : "AK(EMI)"),
      essays: zh ? `${setup === "twoEssay" ? "乙部：" : ""}論述題 (${essayMarks} 分)`
        : `${setup === "twoEssay" ? "Part B (Essay-type questions)" : "Essay-type questions"} — ${essayMarks} marks`
    }
  };
}

export const pageNumber = (language, number, total) => language === "zh"
  ? `第 ${number} 頁 / 共 ${total} 頁` : `Page ${number} of ${total}`;

/** Number printed beside a DBQ. Exams number their DBQs in order; practice papers use the saved number. */
export function groupNumber(draft, index) {
  if (draft.exam) return `${index + 1}.`;
  return questionNumber(paperGroups(draft)[index].questions.find(block => block.number.trim())?.number);
}

/** The paper as one list in print order. breakBefore marks pages that Word is told to start. */
export function seniorFlow(draft) {
  const { paper, exam } = draft;
  const flow = [];
  const add = (type, sectionId, id, extra) => flow.push({ key: `${type}-${id}`, type, sectionId, id, ...extra });
  const buttons = (sectionId, id, place, actions) =>
    flow.push({ key: `add-${place}-${id}`, type: "add", sectionId, id, actions, screenOnly: true });

  if (exam) add("cover", "cover", "cover");
  else if (paper.worksheet?.enabled) add("worksheet", "heading", "heading");
  else {
    buttons("heading", "heading", "heading",
      [{ kind: "worksheet", label: draft.essays ? "Worksheet heading" : "Worksheet heading (name, class and score)" }]);
  }

  const needed = dbqLimit(draft);
  if (needed) {
    if (exam && exam.setup !== "two") add("lead-in", "cover", "lead-in", { breakBefore: true, keepNext: true });
    const groups = paperGroups(draft);
    groups.forEach(({ section, questions }, position) => {
      add("group", section.id, section.id, {
        position, keepNext: true, breakBefore: Boolean(exam) && (position > 0 || exam.setup === "two")
      });
      section.sources.forEach(source => add("source", section.id, source.id, { position }));
      buttons(section.id, section.sources.at(-1)?.id ?? section.id, "source", [
        { kind: "source-extract", label: "Extract" }, { kind: "source-table", label: "Table" },
        { kind: "source-picture", label: "Picture space" }
      ]);
      // Word keeps a DBQ's questions on one page when they fit.
      questions.forEach((block, i) => add("question", section.id, block.id,
        { position, keepNext: i < questions.length - 1 }));
      buttons(section.id, questions.at(-1)?.id ?? section.id, "question", [
        { kind: "question", label: "Question" },
        ...(questions.length ? [{ kind: "sub", label: "Sub-question (i), (ii)…" }] : [])
      ]);
    });
    if (groups.length < needed) {
      const last = groups.at(-1).section.id;
      buttons(last, last, "group", [{ kind: "group", label: exam ? `DBQ ${groups.length + 1} of ${needed}` : "Another DBQ" }]);
    }
  }

  if (hasEssays(exam)) {
    add("essays", "essays", "essays", { breakBefore: true, keepNext: true });
    exam.essays.forEach((essay, position) => add("essay", "essays", essay.id, { position }));
    if (exam.essays.length < 10) buttons("essays", exam.essays.at(-1).id, "essay", [{ kind: "essay", label: "Essay question" }]);
  } else if (draft.essays) {
    add("essay-title", "heading", "essay-title", { static: true });
    draft.essays.forEach((essay, position) => add("essay", "essays", essay.id, { position }));
    if (draft.essays.length < 10) {
      buttons("essays", draft.essays.at(-1)?.id ?? "essays", "essay", [{ kind: "essay", label: "Essay question" }]);
    }
  }
  if (exam) add("end", null, "end");
  return flow;
}

/* Checks */

/** Returns the languages in which a source is still empty, when another language is filled in. */
function checkSource(add, name, place, first, source, languages) {
  const read = language => source.type === "table" ? source[language === "zh" ? "cellsZh" : "cells"]?.flat().join("") ?? ""
    : source.type === "extract" ? source[localField("extract", language)] : UNKNOWN;
  const empty = languages.filter(language => blank(read(language)));
  if (empty.length === languages.length) add(`${name} is empty.`, { ...place(first), language: languages[0] }, "note");
  return empty.length < languages.length ? empty : [];
}

/** Letters that question wording refers to, for example "Sources A and C". */
function mentionedSources(text) {
  const found = [];
  for (const [, first, rest] of text.matchAll(/(?:\bSources?\s+|資料\s*)([A-Z])(?![A-Za-z])((?:\s*(?:,|、|and|or|及|與|和)+\s*[A-Z](?![A-Za-z]))*)/g)) {
    found.push(first, ...(rest.match(/[A-Z](?![A-Za-z])/g) ?? []));
  }
  return found;
}

/**
 * Problems in plain words, each with the place to fix it.
 * level "error" stops the Word download; "note" does not.
 */
export function checkSenior(draft, languages, { scheme = false } = {}) {
  const { paper, exam } = draft;
  const issues = [];
  const add = (message, place, level = "error") => issues.push({ message, level, ...place });
  const inLanguage = language => languages.length > 1 ? language === "zh" ? " in Chinese" : " in English" : "";
  const groups = dbqLimit(draft) ? paperGroups(draft) : [];

  if (exam) checkCover(draft, languages, add, inLanguage);
  if (exam && groups.length && groups.length !== EXAM_GROUPS[exam.setup]) {
    const last = groups.at(-1).section.id;
    add(`This exam needs ${EXAM_GROUPS[exam.setup]} DBQs. The paper has ${groups.length}.`, { sectionId: last, id: last });
  }
  if (groups.length && !draft.blocks.length) {
    add("Add at least one question.", { sectionId: paper.sections[0].id, id: paper.sections[0].id });
  }
  if (groups.length && !sourcesInOrder(draft)) {
    const source = groups.find(group => group.section.sources.length);
    add("Source letters do not run A, B, C… Word will change them. Use “Update letters” above the paper.",
      { sectionId: source.section.id, id: source.section.id }, "note");
  }

  const totals = groups.map(({ section, questions }, index) => {
    const name = `DBQ ${index + 1}`;
    const at = (id, field) => ({ sectionId: section.id, id, field });
    const missing = (what, languagesLeft, place) => languagesLeft.forEach(language =>
      add(`${name}, ${what} is blank${inLanguage(language)}.`, { ...place, language }, "note"));
    const compare = (what, item, field) => {
      const empty = languages.filter(language => blank(item[localField(field, language)]));
      if (empty.length < languages.length) missing(what, empty, at(item.id, field));
    };

    if (exam) {
      // The cover tells students each DBQ starts with its topic.
      languages.filter(language => blank(section[localField("topic", language)])).forEach(language =>
        add(`${name}: type the topic${inLanguage(language)}.`, { ...at(section.id, "topic"), language }));
    } else if (!paper.worksheet?.enabled || !index) compare("topic", section, "topic");
    if (!section.sources.length) add(`${name} has no sources.`, at(section.id, "topic"), "note");
    const letters = section.sources.map(source => source.label.trim().toUpperCase());
    section.sources.forEach((source, i) => {
      const sourceName = `${name}, Source ${source.label || "?"}`;
      const place = field => at(source.id, field);
      if (!letters[i] || letters.indexOf(letters[i]) !== i) {
        add(`${sourceName}: two sources in this DBQ share a letter. Use “Update letters” above the paper.`, place("description"));
      }
      const first = source.type === "table" ? "cell-0-0" : "extract";
      compare(`Source ${source.label} description`, source, "description");
      if (source.captionEnabled) compare(`Source ${source.label} caption`, source, "caption");
      missing(`Source ${source.label} ${source.type}`,
        checkSource(add, sourceName, place, first, source, languages), place(first));
    });

    let total = 0;
    if (!questions.length && draft.blocks.length) add(`${name} has no questions.`, at(section.id, "topic"), exam ? "error" : "note");
    questions.forEach((block, i) => {
      const number = `question ${questionLabel(questions, block.id)}`.trimEnd();
      const label = `${name}, ${number}`;
      const empty = languages.filter(language => blank(block[localField("paperQuestion", language)]));
      if (empty.length === languages.length) {
        add(`${label}: type the question.`, { ...at(block.id, "question"), language: languages[0] }, "note");
      } else missing(number, empty, at(block.id, "question"));
      const marks = exam && !blank(block.marks) && !isExamMark(block.marks) ? null : worksheetTotal([block]);
      if (marks === null) {
        if (exam || paper.worksheet?.enabled) add(`${label}: marks must be a whole number.`, at(block.id, "marks"));
        total = null;
      } else if (total !== null) total += marks;
      const next = questions[i + 1];
      const isShared = !block.sub.trim() && next?.sub.trim() && !next.part.trim();
      if (scheme && !isShared) {
        const answered = languages.filter(language => block.answerGroups.some(group =>
          group.answers.some(answer => !blank(answer[language === "zh" ? "textZh" : "text"]))));
        const place = { ...at(block.id, "ms-question"), pane: "scheme" };
        if (!answered.length) add(`${label}: no answers in the marking scheme yet.`, place, "note");
        else if (answered.length < languages.length) {
          languages.filter(language => !answered.includes(language)).forEach(language =>
            add(`${label}: the marking scheme has no answers${inLanguage(language)}.`, { ...place, language }, "note"));
        }
      }
      if (blank(block.marks) && !isShared) add(`${label}: no marks yet.`, at(block.id, "marks"), "note");
      for (const language of languages) {
        const unknown = mentionedSources(block[localField("paperQuestion", language)] ?? "")
          .find(letter => !letters.includes(letter));
        if (unknown) {
          add(`${label} mentions Source ${unknown}, which is not in this DBQ.`, { ...at(block.id, "question"), language }, "note");
        }
      }
    });

    if (exam && questions.length && total === 0) {
      add(`${name}: enter the marks for its questions.`, at(questions[0].id, "marks"));
    } else if (exam?.setup === "two" && questions.length && total !== null && total !== 15) {
      add(`${name} must add up to 15 marks. It has ${total}.`, at(questions.at(-1).id, "marks"));
    }
    return total;
  });

  if (exam?.setup === "fourDbq" && groups.length === 4 && !totals.includes(null)) {
    const total = totals.reduce((sum, marks) => sum + marks, 0);
    if (total !== 60) {
      const { section, questions } = groups.at(-1);
      add(`Paper 1 must add up to 60 marks. It has ${total}.`,
        { sectionId: section.id, id: questions.at(-1)?.id ?? section.id, field: "marks" });
    }
  }
  if (hasEssayPart(draft)) checkEssays(draft, languages, add, inLanguage, scheme);
  return issues;
}

function checkCover({ exam }, languages, add, inLanguage) {
  const cover = field => ({ sectionId: "cover", id: "cover", field });
  for (const language of languages) {
    const [school, term] = language === "zh" ? ["schoolZh", "termZh"] : ["schoolEn", "termEn"];
    if (blank(exam[school])) add(`Cover: type the school name${inLanguage(language)}.`, { ...cover("school"), language });
    if (blank(exam[term])) add(`Cover: type the examination title${inLanguage(language)}.`, { ...cover("term"), language });
  }
  const { length, end } = examTimes(exam);
  if (length === null) add("Cover: hours must be 0 to 23 and minutes 0 to 59.", cover("duration"));
  else if (!length) add("Cover: enter the time allowed.", cover("duration"));
  else if (exam.setup === "twoEssay" && length <= 65) {
    add("Cover: allow more than 65 minutes, so there is time for Part B after the break.", cover("duration"));
  } else if (end >= 1440) {
    add("Cover: the exam would end after midnight. Check the start time and time allowed.", cover("start"));
  }
  if (!exam.date) add("Cover: the exam date is blank.", cover("date"), "note");
  if (!exam.startTime) add("Cover: the start time is blank.", cover("start"), "note");
}

function checkEssays(draft, languages, add, inLanguage, scheme) {
  const { exam } = draft;
  const list = essayList(draft);
  const essays = (id = "essays", field) => ({ sectionId: "essays", id, field });
  if (exam?.setup === "twoEssay") {
    if (wholeNumber(exam.essayAttempts, 1, list.length) === null) {
      add(`Essays: students must answer between 1 and ${list.length}.`, essays("essays", "attempts"));
    }
    if (wholeNumber(exam.essayMarks, 1, 1000) === null) add("Essays: enter the marks for each essay.", essays("essays", "marks"));
    const weights = [exam.dbqWeight, exam.essayWeight];
    const [a, b] = weights.map(value => wholeNumber(value, 1, 99));
    if (!weights.every(blank) && (a === null || b === null || a + b !== 100)) {
      add("Essays: the two weightings must add up to 100%, or both be blank.", essays("essays", "weights"));
    }
  }
  if (list.length < minimumEssays(exam)) add("Essays: add another question.", essays());
  list.forEach((essay, i) => languages.forEach(language => {
    if (blank(essay[language])) {
      add(`Essay ${i + 1}: type the question${inLanguage(language)}.`, { ...essays(essay.id, "essay"), language });
    } else if (essay[language].trim().length > 4000) {
      add(`Essay ${i + 1} is longer than 4,000 characters${inLanguage(language)}.`, { ...essays(essay.id, "essay"), language });
    }
    if (!scheme) return;
    // The Word marking scheme needs every band of the rubric.
    const empty = essayScheme(draft, essay.id, language).criteria.flatMap((value, band) => blank(value) ? [band] : []);
    if (empty.length) {
      add(`Essay ${i + 1}: the rubric has ${empty.length === BANDS.length ? "no bands" : `${empty.length} empty band${empty.length === 1 ? "" : "s"}`} yet${inLanguage(language)}.`,
        { ...essays(essay.id, `es-crit.${empty[0]}`), pane: "scheme", language }, "note");
    }
  }));
}
