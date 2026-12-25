import { isUntouched, KIND_LABELS } from "./draftRecovery.js";

const clock = time => new Date(time).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const day = time => new Date(time).toDateString() === new Date().toDateString() ? "today"
  : `on ${new Date(time).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}`;

function title({ document }) {
  const { junior, exam, editor } = document;
  if (junior) return [junior.cover.form, junior.titleChoice === "custom" ? junior.customTitle : junior.titleChoice].join(" ");
  if (exam) return [exam.form, exam.termEn || exam.termZh].join(" ");
  const { topic, topicZh } = editor.paper.sections[0];
  const question = document.essays?.[0] ?? editor.blocks[0];
  const name = topic || topicZh || question?.en || question?.zh || question?.paperQuestion || question?.paperQuestionZh || "";
  return name.length > 60 ? `${name.slice(0, 60)}\u2026` : name;
}

export default function DraftRecoveryNotice({ recovery, current, onRestore }) {
  const { offers, settle, keptAt, failed } = recovery;

  function restore(copy) {
    if (current.kind === copy.kind && !isUntouched(current) &&
        !window.confirm("Replace the work now open in the editor with the recovered work?")) return;
    onRestore(copy.document);
    settle(copy, true);
  }

  return <>
    {offers.length > 0 && <section className="msg-recovery" aria-label="Unsaved work">
      <strong>Unsaved work from this computer</strong>
      <ul>{offers.map(copy => <li key={copy.key}>
        <span>{KIND_LABELS[copy.kind]}{title(copy) && `: ${title(copy)}`}
          <small>Last changed {day(copy.savedAt)} at {clock(copy.savedAt)}</small></span>
        <button type="button" className="msg-primary" onClick={() => restore(copy)}>Restore</button>
        <button type="button" onClick={() => {
          if (window.confirm("Delete this unsaved work? It cannot be brought back.")) settle(copy, false);
        }}>Discard</button>
      </li>)}</ul>
    </section>}
    <p className="msg-note msg-recovery-status">
      {failed ? "This browser cannot keep a recovery copy. Use Save document often."
        : keptAt ? `Recovery copy kept on this computer at ${clock(keptAt)}. Use Save document to keep your work on the website.` : ""}
    </p>
  </>;
}
