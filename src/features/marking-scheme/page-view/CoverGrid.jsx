import { Locked } from "./PaperFields.jsx";

const LABELS = {
  en: { date: "Date:", time: "Time allowed:", name: "Name:", studentClass: "Class:", classNumber: "Class\u00a0No.:", fullMark: "Full mark:" },
  zh: { date: "日期：", time: "時間：", name: "姓名：", studentClass: "班級：", classNumber: "班號：", fullMark: "滿分：" }
};

function Cell({ at, line = false, children }) {
  return <span className={line ? "pv-rule" : undefined} style={{ gridColumn: at }}>{children}</span>;
}

/** The exam details and the lines students fill in. date, duration and session are the values to show. */
export default function CoverGrid({ language = "en", timeLabel, date, duration, session, fullMark, fullMarkWhy }) {
  const labels = LABELS[language];
  return <div className={`pv-cover-grid is-${language}`}>
    <Cell at={1}>{labels.date}</Cell>
    <Cell at={2}>{date}</Cell>
    <Cell at={4}>{labels.name}</Cell>
    <Cell at="5 / 9" line />

    <Cell at={1}>{timeLabel ?? labels.time}</Cell>
    <Cell at={2}>{duration}</Cell>
    <Cell at={4}>{labels.studentClass}</Cell>
    <Cell at={5} line />
    <Cell at={7}>{labels.classNumber}</Cell>
    <Cell at={8} line />

    <Cell at="2 / 4">{session}</Cell>

    <Cell at={1}>{labels.fullMark}</Cell>
    <Cell at={2}><Locked why={fullMarkWhy}>{fullMark}</Locked></Cell>
  </div>;
}
