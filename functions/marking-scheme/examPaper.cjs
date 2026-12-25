"use strict";

const functions = require("firebase-functions/v1");
const {
  AlignmentType,
  BorderStyle,
  Footer,
  PageNumber,
  Paragraph,
  Tab,
  Table,
  TableCell,
  TableRow,
  TabStopType,
  TextRun,
  WidthType
} = require("docx");

const PAGE_TEXT_WIDTH = 11906 - 2 * 1080;
const FONT = {
  ascii: "Times New Roman",
  hAnsi: "Times New Roman",
  eastAsia: "PMingLiU",
  cs: "Times New Roman"
};
const NO_BORDER = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };

function fail(message) {
  throw new functions.https.HttpsError("invalid-argument", message);
}

function string(value, label, max = 180, required = false) {
  if (typeof value !== "string" || value.length > max) {
    fail(`${label} must be text of at most ${max} characters.`);
  }

  const result = value.trim();
  if (required && !result) fail(`Enter ${label}.`);
  return result;
}

function integer(value, min, max, label) {
  if (typeof value !== "string" || !/^\d+$/.test(value.trim())) {
    fail(`${label} must be a whole number.`);
  }

  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < min || n > max) {
    fail(`${label} must be between ${min} and ${max}.`);
  }

  return n;
}

const ZH_DIGITS = "零一二三四五六七八九";

function chineseNumber(n) {
  if (n < 10) return ZH_DIGITS[n];

  const tens = Math.floor(n / 10);
  const ones = n % 10;
  return `${tens === 1 ? "" : ZH_DIGITS[tens]}十${ones ? ZH_DIGITS[ones] : ""}`;
}

function clockLabel(totalMinutes) {
  const clock = totalMinutes % (24 * 60);
  const hour = Math.floor(clock / 60);
  const minute = clock % 60;
  const suffix = clock === 12 * 60 ? "nn" : hour < 12 ? "am" : "pm";

  return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${suffix}`;
}

function chineseClock(totalMinutes, showPeriod = true) {
  const hour = Math.floor(totalMinutes / 60);
  const minute = totalMinutes % 60;
  const period = hour < 12 ? "上午" : "下午";
  return `${showPeriod ? period : ""}${chineseNumber(hour % 12 || 12)}時${minute ? `${chineseNumber(minute)}分` : ""}`;
}

function readExamDate(rawDate, zh) {
  const value = string(rawDate ?? "", "exam date", 10);
  if (!value) return { before: "", suffix: "", after: "" };

  if (!/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)) {
    fail("Select a valid exam date from the calendar.");
  }

  const date = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    fail("Select a valid exam date from the calendar.");
  }

  const [year, month, day] = value.split("-").map(Number);
  if (zh) {
    const yearText = value.slice(0, 4).replace(/\d/g, digit => ZH_DIGITS[Number(digit)]);
    return {
      before: `${yearText}年${chineseNumber(month)}月${chineseNumber(day)}日`,
      suffix: "",
      after: ""
    };
  }

  const months = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];
  const suffix = day >= 11 && day <= 13
    ? "th"
    : ({ 1: "st", 2: "nd", 3: "rd" }[day % 10] || "th");

  return { before: String(day), suffix, after: ` ${months[month - 1]} ${year}` };
}

function readPaperTime(raw, combined, zh) {
  const hours = integer(raw.durationHours ?? "0", 0, 23, "Time allowed — hours");
  const minutes = integer(raw.durationMinutes ?? "0", 0, 59, "Time allowed — minutes");
  const totalMinutes = hours * 60 + minutes;

  if (!totalMinutes) fail("Enter a time allowed greater than zero.");
  if (combined && totalMinutes <= 65) {
    fail("Enter more than 65 minutes, including the five-minute break, so there is time for Part B.");
  }

  const startTime = string(raw.startTime ?? "", "starting time", 5);
  let session = "";

  if (startTime) {
    if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(startTime)) {
      fail("Enter a valid starting time.");
    }

    const [hour, minute] = startTime.split(":").map(Number);
    const start = hour * 60 + minute;
    const end = start + totalMinutes;

    if (end >= 24 * 60) {
      fail("The calculated end time is on the next day. Check the start time and time allowed.");
    }

    const samePeriod = (start < 720) === (end < 720);
    const repeatPeriod = raw.setup !== "fourDbq" || !samePeriod;

    session = zh
      ? `${chineseClock(start)}至${chineseClock(end, repeatPeriod)}`
      : `${clockLabel(start)} – ${clockLabel(end)}`;
  }

  return {
    durationHours: hours,
    durationMinutes: minutes,
    essayMinutes: combined ? totalMinutes - 65 : 0,
    session
  };
}

function durationParts(exam) {
  const hourUnit = exam.zh ? "小時" : exam.durationHours === 1 ? "hr" : "hrs";
  return [
    exam.durationHours ? String(exam.durationHours) : "",
    exam.durationHours ? hourUnit : "",
    exam.durationMinutes ? String(exam.durationMinutes) : "",
    exam.durationMinutes ? (exam.zh ? "分鐘" : "mins") : ""
  ];
}

function readDbqMarks(paper, paperBlocks, count, setup) {
  if (!Array.isArray(paper?.sections) || paper.sections.length !== count) {
    fail(`This setup needs exactly ${count} DBQ groups in the question-paper editor.`);
  }

  const ids = paper.sections.map(section => section?.id);
  if (ids.some(id => typeof id !== "string" || !id.trim()) ||
      new Set(ids).size !== count) {
    fail("The DBQ groups must have distinct identifiers.");
  }

  if (!Array.isArray(paperBlocks) || !paperBlocks.length || paperBlocks.length > 150) {
    fail("Enter the DBQ questions before exporting the exam.");
  }

  const sectionMarks = new Map(ids.map(id => [id, 0]));

  for (const block of paperBlocks) {
    const id = block?.paperSectionId;
    if (!sectionMarks.has(id)) fail("A DBQ question is assigned to an unknown group.");

    const marks = string(block.marks ?? "", "DBQ marks", 200);
    if (!marks) continue;

    const match = marks.match(/^\[?\s*(\d+)\s*(?:marks?|分)?\s*\]?$/i);
    if (!match || !Number.isSafeInteger(Number(match[1])) || Number(match[1]) > 1000) {
      fail('Use whole-number DBQ marks, for example "3".');
    }

    sectionMarks.set(id, sectionMarks.get(id) + Number(match[1]));
  }

  const totals = [...sectionMarks.values()];
  if (totals.some(total => total <= 0)) {
    fail("Each DBQ group needs questions with marks greater than zero in total.");
  }

  if (setup === "two" && totals.some(total => total !== 15)) {
    fail(`The two DBQs must carry 15 marks each. Current group totals: ${totals.join(", ")}.`);
  }

  const total = totals.reduce((sum, marks) => sum + marks, 0);
  if (setup === "fourDbq" && total !== 60) {
    fail(`Paper 1 must total 60 marks. The current total is ${total}.`);
  }

  return total;
}

function readExam(raw, language, paper, paperBlocks, kind) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    fail("Invalid exam settings.");
  }
  if (!["en", "zh"].includes(language)) fail("Invalid exam language.");
  if (!["paper", "scheme"].includes(kind)) fail("Invalid exam download type.");
  if (!["two", "twoEssay", "fourDbq", "essayPaper"].includes(raw.setup)) {
    fail("Choose a supported exam setup.");
  }
  if (!["S4", "S5", "S6"].includes(raw.form)) fail("Choose S4, S5 or S6.");

  const { setup } = raw;
  const zh = language === "zh";
  const combined = setup === "twoEssay";
  const essayOnly = setup === "essayPaper";
  const paperNumber = essayOnly ? 2 : setup === "fourDbq" ? 1 : 0;
  const count = essayOnly ? 0 : paperNumber === 1 ? 4 : 2;
  const hasEssays = combined || essayOnly;

  const dbqMarks = count ? readDbqMarks(paper, paperBlocks, count, setup) : 0;
  let essayMarks = 0;
  let marksPerEssay = 0;
  let attempts = 0;
  let essays = [];
  let weights = null;

  if (hasEssays) {
    const minimum = essayOnly ? 2 : 1;
    if (!Array.isArray(raw.essays) || raw.essays.length < minimum || raw.essays.length > 10) {
      fail(`Enter between ${minimum} and 10 essay questions.`);
    }

    essays = raw.essays.map((essay, i) => string(
      essay?.[language] ?? "",
      `essay ${i + 1} in ${zh ? "Chinese" : "English"}`,
      4000,
      true
    ));

    attempts = essayOnly ? 2 : integer(raw.essayAttempts, 1, essays.length, "Essays to answer");
    marksPerEssay = essayOnly ? 25 : integer(raw.essayMarks, 1, 1000, "Marks per essay");
    if (kind === "scheme" && marksPerEssay !== 25) {
      fail("Set Marks per essay answered to 25 for the essay marking scheme.");
    }
    essayMarks = marksPerEssay * attempts;

    if (combined && kind === "paper") {
      const a = string(raw.dbqWeight ?? "", "Part A weighting");
      const b = string(raw.essayWeight ?? "", "Part B weighting");

      if (a || b) {
        const partA = integer(a, 1, 99, "Part A weighting");
        const partB = integer(b, 1, 99, "Part B weighting");
        if (partA + partB !== 100) fail("The two weightings must add to 100%.");
        weights = [partA, partB];
      }
    }
  }

  return {
    setup,
    paperNumber,
    zh,
    count,
    hasEssays,
    dbqMarks,
    essayMarks,
    marksPerEssay,
    attempts,
    essays,
    weights,
    ...readExamCover(raw, { zh, combined, timed: kind === "paper" }),
    timing: string((zh ? raw.timingZh : raw.timingEn) ?? "", "special instruction", 2000)
  };
}

function readExamCover(raw, { zh = false, combined = false, timed = true } = {}) {
  return {
    form: raw.form,
    school: string(zh ? raw.schoolZh : raw.schoolEn, "school name", 180, true),
    term: string(zh ? raw.termZh : raw.termEn, "examination title", 180, true),
    year: string(raw.academicYear, "academic year", 40),
    date: readExamDate(raw.date, zh),
    ...(timed ? readPaperTime(raw, combined, zh) : {})
  };
}

function textRuns(value, options = {}) {
  return String(value).split(/\r\n|\r|\n/).map((line, i) =>
    new TextRun({
      text: line,
      break: i ? 1 : undefined,
      font: FONT,
      size: options.size || 24,
      bold: options.bold === true
    })
  );
}

function para(value, options = {}) {
  return new Paragraph({
    alignment: options.center ? AlignmentType.CENTER : AlignmentType.LEFT,
    pageBreakBefore: options.newPage === true,
    keepNext: options.keepNext === true,
    keepLines: true,
    spacing: { before: options.before || 0, after: options.after || 0, line: 240 },
    children: textRuns(value, options)
  });
}

function emphasisRuns(value) {
  const children = [];

  String(value).split(/\r\n|\r|\n/).forEach((line, index) => {
    if (index > 0) {
      children.push(new TextRun({ break: 1, font: FONT, size: 24 }));
    }

    const pattern = /\*\*\*([^*\n]+)\*\*\*|\*\*([^*\n]+)\*\*/g;
    let end = 0;

    for (const match of line.matchAll(pattern)) {
      if (match.index > end) {
        children.push(...textRuns(line.slice(end, match.index)));
      }

      children.push(new TextRun({
        text: match[1] ?? match[2],
        font: FONT,
        size: 24,
        bold: true,
        italics: match[1] !== undefined
      }));

      end = match.index + match[0].length;
    }

    if (end < line.length) {
      children.push(...textRuns(line.slice(end)));
    }
  });

  return children;
}

function numbered(number, value, { coverInstruction = false, essayGap = 0 } = {}) {
  return new Paragraph({
    indent: { left: 360, hanging: 360 },
    tabStops: [{ type: TabStopType.LEFT, position: 360 }],
    keepLines: true,
    spacing: coverInstruction
      ? { after: 220, line: 276 }
      : { after: essayGap, line: 240 },
    children: [...textRuns(`${number}.\t`), ...emphasisRuns(value)]
  });
}

function chineseForm(form) {
  return { S4: "中四", S5: "中五", S6: "中六" }[form];
}

function coverLabels(exam) {
  return exam.zh
    ? {
        date: "日期：",
        time: "時間：",
        name: "姓名：",
        studentClass: "班級：",
        classNumber: "班號：",
        fullMark: "滿分：",
        instructions: "考生須知"
      }
    : {
        date: "Date:",
        time: "Time allowed:",
        name: "Name:",
        studentClass: "Class:",
        classNumber: "Class\u00A0No.:",
        fullMark: "Full mark:",
        instructions: "Instructions"
      };
}

function endLabel(exam) {
  if (!exam.zh) return "END OF PAPER";
  return exam.setup === "essayPaper" ? "全卷完" : "試卷完";
}

/** title replaces the last line, for example "Answer Sheet". */
function headingLines(exam, scheme, title) {
  const form = exam.zh
    ? `${chineseForm(exam.form)}${exam.setup === "fourDbq" ? "級" : ""}`
    : exam.form;
  const term = exam.year ? `${exam.term} (${exam.year})` : exam.term;
  const subject = exam.zh ? `${form} 歷史` : `${form} History`;
  const paperLabel = !exam.paperNumber ? ""
    : !exam.zh ? ` Paper ${exam.paperNumber}`
    : exam.paperNumber === 1 ? " 試卷一" : " 卷二";

  return [
    exam.school,
    term,
    subject + paperLabel,
    exam.zh
      ? (scheme ? "參考答案" : "問題紙")
      : title ?? (scheme ? "Suggested Answer" : "Question Paper")
  ];
}

function heading(exam, scheme, title) {
  return headingLines(exam, scheme, title).map((line, i) => para(line, {
    center: true,
    bold: true,
    after: i === 3 ? 160 : 0,
    keepNext: i < 3
  }));
}

function partATitle(exam) {
  if (exam.setup !== "twoEssay") {
    return exam.zh
      ? `資料題（${exam.dbqMarks} 分）`
      : `Data-based questions — ${exam.dbqMarks} marks`;
  }

  return exam.zh
    ? `甲部：資料回應題(${exam.dbqMarks} 分)`
    : `Part A (Data-based questions) ${exam.dbqMarks} marks`;
}

function dbqLeadIn(exam) {
  if (exam.setup === "fourDbq") {
    return exam.zh ? "本卷各題**均須**作答" : "Attempt **all** questions in this paper.";
  }

  return exam.setup === "twoEssay" ? `**${partATitle(exam)}**` : "";
}

function coverDetails(exam, fullMark = exam.dbqMarks + exam.essayMarks, longDuration = false, uniformTest = false) {
  const borders = {
    top: NO_BORDER, bottom: NO_BORDER, left: NO_BORDER, right: NO_BORDER,
    insideHorizontal: NO_BORDER, insideVertical: NO_BORDER
  };
  const writingLine = { style: BorderStyle.SINGLE, size: 4, color: "000000" };
  const labels = coverLabels(exam);
  if (uniformTest) labels.time = "Time Allowed:";

  // Exam label | exam value | gutter | student label | class line |
  // gap | class-number label | class-number line | right inset.
  const labelWidth = exam.zh ? 860 : 1600;
  const grid = exam.zh
    ? [labelWidth, 5170 - labelWidth, 560, 780, 850, 170, 780, 650]
    : [labelWidth, 5170 - labelWidth, 560, 720, 1080, 170, 1060, 540];

  const widths = [
    ...grid,
    PAGE_TEXT_WIDTH - grid.reduce((sum, width) => sum + width, 0)
  ];

  function cell(column, text = "", span = 1, underline = false) {
    return new TableCell({
      columnSpan: span > 1 ? span : undefined,
      width: {
        size: widths.slice(column, column + span).reduce((sum, width) => sum + width, 0),
        type: WidthType.DXA
      },
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
      borders: underline ? { ...borders, bottom: writingLine } : borders,
      children: [new Paragraph({
        spacing: { before: 40, after: 40, line: 240 },
        children: Array.isArray(text) ? text : textRuns(text)
      })]
    });
  }

  const dateRuns = [
    ...textRuns(exam.date.before),
    ...(exam.date.suffix ? [new TextRun({
      text: exam.date.suffix,
      font: FONT,
      size: 24,
      superScript: true
    })] : []),
    ...textRuns(exam.date.after)
  ];

  function row(children) {
    return new TableRow({ cantSplit: true, children });
  }

  const [hours, hourUnit, minutes, minuteUnit] = longDuration
    ? [exam.durationHours, exam.durationHours === 1 ? "hour" : "hours",
      exam.durationMinutes, exam.durationMinutes === 1 ? "minute" : "minutes"]
    : durationParts(exam);
  const duration = [
    hours ? `${hours}\u00A0${hourUnit}` : "",
    minutes ? `${minutes}\u00A0${minuteUnit}` : ""
  ].filter(Boolean).join(longDuration ? " " : "    ");

  const rows = [
    row([
      cell(0, labels.date),
      cell(1, dateRuns),
      cell(2),
      cell(3, labels.name),
      cell(4, "", 4, true),
      cell(8)
    ]),
    row([
      cell(0, labels.time),
      cell(1, duration),
      cell(2),
      cell(3, labels.studentClass),
      cell(4, "", 1, true),
      cell(5),
      cell(6, labels.classNumber),
      cell(7, "", 1, true),
      cell(8)
    ])
  ];

  if (exam.session) {
    rows.push(row([
      cell(0),
      cell(1, exam.session, 2),
      cell(3, "", 6)
    ]));
  }

  rows.push(row([
    cell(0, labels.fullMark),
    cell(1, String(fullMark)),
    cell(2, "", 7)
  ]));

  return new Table({
    width: { size: PAGE_TEXT_WIDTH, type: WidthType.DXA },
    layout: "fixed",
    columnWidths: widths,
    borders,
    rows
  });
}

function numberWord(n) {
  return ["zero", "one", "two", "three", "four", "five", "six",
    "seven", "eight", "nine", "ten"][n] ?? String(n);
}

function instructions(exam) {
  const { zh, setup, dbqMarks, essayMarks, weights, count, attempts, essays } = exam;
  const pick = (chinese, english) => zh ? chinese : english;

  const marksGuide = pick(
    "每題佔分於題末括號內顯示，用以提示答案所需之篇幅；答案長度可為一小段或若干小段。",
    "The maximum mark for each question is indicated in brackets after each question. It is a guide to the length of answer required, which may vary from one to a few short paragraphs."
  );

  const allocationAndBook = pick(
    "考生宜據之以分配時間。答案寫在答題簿上。",
    "Candidates should allocate their time accordingly. Write your answers in the answer book."
  );

  const subquestionRule = pick(
    "倘若試題設有分題，考生**必須**相應分部作答，否則可能被扣分。",
    "When a question is divided into a number of sub-questions, you **MUST** divide your answer into different parts accordingly. You risk mark penalties if you do not do so."
  );

  const topic = pick(
    "每題於題首處標示該題所涵蓋的課題。",
    "The topic covered by each question is indicated at the beginning of each question."
  );

  const answerPaper = pick(
    "答案寫在答題紙上，每題（非指分題）必須另起新頁作答。",
    "Write your answers on single-lined answer paper. **Start each question (not sub-question) on a new page.**"
  );

  let items;

  if (setup === "two") {
    items = [
      pick(
        `本卷共兩題資料題，考生須**全部**作答。每題各佔15分，總分為${dbqMarks}分。`,
        `This paper consists of two **compulsory** data-based questions. Each question carries 15 marks, for a total of ${dbqMarks} marks.`
      ),
      marksGuide + pick("", " ") + allocationAndBook,
      subquestionRule,
      answerPaper,
      topic
    ];
  } else if (setup === "fourDbq") {
    items = [
      pick(
        "本卷為歷史資料題，**全部**試題均須作答。",
        "This paper consists of **compulsory** History data-based questions. "
      ) + marksGuide,
      subquestionRule,
      pick(
        "答案須寫在答題簿內，每題（非指分題）必須另起新頁作答。",
        "Write your answers in the answer book. **Start each question (not sub-question) on a new page.**"
      ),
      topic
    ];
  } else if (setup === "essayPaper") {
    items = [
      pick(
        `本卷包括${chineseNumber(essays.length)}題論述題，考生可任擇**${attempts === 2 ? "兩" : chineseNumber(attempts)}題**作答。每題 ${exam.marksPerEssay} 分。`,
        `This paper consists of ${numberWord(essays.length)} essay-type questions, of which you may attempt any **${numberWord(attempts)}**. Each question carries **${exam.marksPerEssay} marks**.`
      ),
      pick(
        "答案須寫在答題簿內，每題必須另起新頁作答。",
        "Write your answers in the answer book. **Start each question on a new page.**"
      )
    ];
  } else {
    const [weightA, weightB] = weights || [];
    const weightZh = weight => weight ? `，佔總分的${weight}%` : "";
    const weightEn = weight => weight ? ` (${weight}% of the total mark)` : "";
    const essayTimeEn = `${exam.essayMinutes} ${exam.essayMinutes === 1 ? "minute" : "minutes"}`;
    const essayTimeZh = exam.essayMinutes < 100
      ? chineseNumber(exam.essayMinutes)
      : String(exam.essayMinutes);

    const choice = essays.length === 1
      ? pick("", " You must attempt this question.")
      : attempts === essays.length
        ? pick("，考生須全部作答", " You must attempt all of them.")
        : pick(
            `，考生須選答${attempts}題`,
            ` You must attempt any **${numberWord(attempts).toUpperCase()}**.`
          );

    items = [
      pick(
        `本卷分甲、乙兩部份，考生須全部作答。甲部共${dbqMarks}分${weightZh(weightA)}，而乙部共${essayMarks}分${weightZh(weightB)}。建議用約60分鐘作答甲部，${exam.essayMinutes}分鐘作答乙部。`,
        `This paper consists of Part A and Part B. You must attempt both parts. Part A carries ${dbqMarks} marks${weightEn(weightA)}, and Part B carries ${essayMarks} marks${weightEn(weightB)}. You are advised to spend approximately 60 minutes on Part A and ${essayTimeEn} on Part B.`
      ),
      pick(
        `考生**必須於首一小時完成甲部資料回應題**，監考員會於開考後一小時收取甲部的答題簿，並於五分鐘後重新開考，考生**須於餘下${essayTimeZh}分鐘完成乙部論述題**。`,
        `You **must complete Part A (Data-based questions) within the first hour**. The invigilator will collect the answer book for Part A one hour after the start of the examination. The examination will resume **five minutes later**, and you **must complete Part B (Essay-type questions) within the remaining ${essayTimeEn}**.`
      ),
      pick(
        `甲部為資料題${count}題，**全部**試題均須作答。`,
        `Part A consists of ${numberWord(count)} **compulsory** data-based questions. `
      ) + marksGuide + pick("", " ") + allocationAndBook,
      pick(
        `乙部為論述題${essays.length}題${choice}，考生須以論述形式作答，並須條理分明。`,
        `Part B consists of ${numberWord(essays.length)} essay-type ${essays.length === 1 ? "question" : "questions"}.${choice} You are reminded of the necessity of presenting your answer in essay form and in a clear and orderly manner.`
      ),
      subquestionRule,
      answerPaper,
      topic
    ];
  }

  return [...items, exam.timing].filter(Boolean);
}

function essayPage(exam) {
  if (!exam.hasEssays) return null;

  if (exam.setup === "essayPaper") {
    return {
      title: "",
      instruction: exam.zh
        ? "選答**兩題**。"
        : `Attempt any **${numberWord(exam.attempts)}** questions.`,
      questions: exam.essays
    };
  }

  const title = exam.zh
    ? `乙部：論述題(${exam.essayMarks} 分)`
    : `Part B (Essay-type ${exam.essays.length === 1 ? "question" : "questions"}) ${exam.essayMarks} marks`;

  let instruction;
  if (exam.attempts === exam.essays.length) {
    instruction = exam.attempts === 1
      ? (exam.zh ? "回答以下題目。" : "Answer the following question.")
      : (exam.zh ? "回答以下所有題目。" : "Answer all of the following questions.");
  } else {
    const attemptsZh = exam.attempts === 2 ? "兩" : chineseNumber(exam.attempts);
    instruction = exam.zh
      ? `從以下${chineseNumber(exam.essays.length)}題中選答**${attemptsZh}題**。`
      : `Answer any ${exam.attempts === 1 ? "***one***" : `**${numberWord(exam.attempts)}**`} of the following ${numberWord(exam.essays.length)} questions.`;
  }

  return { title, instruction, questions: exam.essays };
}

function examPreviewData(exam) {
  return {
    heading: headingLines(exam, false),
    labels: coverLabels(exam),
    date: exam.date,
    duration: durationParts(exam).filter(Boolean).join(" "),
    session: exam.session,
    fullMark: exam.dbqMarks + exam.essayMarks,
    instructions: instructions(exam),
    dbqLeadIn: dbqLeadIn(exam),
    essay: essayPage(exam),
    endLabel: endLabel(exam),
    footerLabel: examFooterLabel(exam, "paper")
  };
}

function examQuestionPages(exam, dbqChildren) {
  const children = [
    ...heading(exam, false),
    coverDetails(exam),
    para(coverLabels(exam).instructions, {
      bold: true, before: 380, after: 180, keepNext: true
    }),
    ...instructions(exam).map((value, i) =>
      numbered(i + 1, value, { coverInstruction: true })
    )
  ];

  const leadIn = dbqLeadIn(exam);
  if (leadIn) {
    children.push(new Paragraph({
      pageBreakBefore: true,
      keepNext: true,
      spacing: { after: 160, line: 240 },
      children: emphasisRuns(leadIn)
    }));
  }

  children.push(...dbqChildren);

  const essay = essayPage(exam);
  if (essay) {
    if (essay.title) {
      children.push(para(essay.title, { newPage: true, bold: true, keepNext: true }));
    }

    children.push(
      new Paragraph({
        pageBreakBefore: !essay.title,
        keepNext: true,
        keepLines: true,
        spacing: { after: 200, line: 240 },
        children: emphasisRuns(essay.instruction)
      }),
      ...essay.questions.map((value, i) =>
        numbered(i + 1, value, {
          essayGap: i < essay.questions.length - 1 ? 1240 : 0
        })
      )
    );
  }

  children.push(para(endLabel(exam), {
    center: true, bold: true, before: 650
  }));

  return children;
}

function examSchemeHeading(exam) {
  return [
    ...heading(exam, true),
    ...(exam.count ? [para(partATitle(exam), {
      bold: true, after: 200, keepNext: true
    })] : [])
  ];
}

function examEssaySchemeHeading(exam) {
  const { zh, essayMarks, setup } = exam;
  const combined = setup === "twoEssay";
  const title = zh
    ? `${combined ? "乙部：" : ""}論述題 (${essayMarks} 分)`
    : `${combined ? "Part B (Essay-type questions)" : "Essay-type questions"} — ${essayMarks} marks`;
  return para(title, { newPage: combined, bold: true, after: 200, keepNext: true });
}

function examFooterLabel(exam, kind) {
  const paperLabel = !exam.paperNumber ? ""
    : exam.zh ? `卷${exam.paperNumber === 1 ? "一" : "二"}`
    : `Paper ${exam.paperNumber}`;

  return [
    exam.year,
    exam.term,
    exam.zh
      ? `${chineseForm(exam.form)}${exam.setup === "fourDbq" ? "級" : ""}`
      : exam.form,
    exam.zh ? "歷史" : "HIST",
    paperLabel,
    kind === "answers" ? (exam.zh ? "答題紙" : "AS")
    : kind === "juniorScheme" ? "MS"
    : kind === "paper"
      ? (exam.zh ? "問題紙" : "QP")
      : (exam.zh ? "參考答案" : "AK(EMI)")
  ].filter(Boolean).join(" / ");
}

function examFooter(exam, kind) {
  const label = examFooterLabel(exam, kind);
  const pageLabel = exam.zh
    ? ["第 ", PageNumber.CURRENT, " 頁 / 共 ", PageNumber.TOTAL_PAGES, " 頁"]
    : ["Page ", PageNumber.CURRENT, " of ", PageNumber.TOTAL_PAGES];

  return new Footer({
    children: [new Paragraph({
      tabStops: [{ type: TabStopType.RIGHT, position: PAGE_TEXT_WIDTH }],
      children: [
        new TextRun({ children: [label, new Tab()], font: FONT, size: 20 }),
        new TextRun({
          font: FONT,
          size: 20,
          children: pageLabel
        })
      ]
    })]
  });
}

module.exports = {
  readExam,
  readExamCover,
  heading,
  coverDetails,
  numberWord,
  examPreviewData,
  examQuestionPages,
  examSchemeHeading,
  examEssaySchemeHeading,
  examFooter
};