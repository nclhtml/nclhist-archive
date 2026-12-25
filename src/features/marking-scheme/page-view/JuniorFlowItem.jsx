import { juniorDbqLayout, dbqQuestionLabel } from "../../../../functions/marking-scheme/juniorDbq.mjs";
import { juniorMcContent, romanLabel } from "../../../../functions/marking-scheme/juniorLabels.mjs";
import { matchingLayout } from "../../../../functions/marking-scheme/juniorMatching.mjs";
import { blankStatements } from "../../../../functions/marking-scheme/juniorWritten.mjs";
import {
  automaticInstruction, firstQuestionNumber, isOutline, letter, sectionInstruction, usesMcSheet
} from "../juniorSections.js";
import { JUNIOR_SECTION_TYPES, matchingStart } from "../markingSchemeModel.js";
import JuniorCoverPage from "./JuniorCoverPage.jsx";
import { AddButtons, Locked, MarksButton, PhotoSpace, SectionMarksButton, Words } from "./PaperFields.jsx";
import { plainText } from "./editableText.js";
import Popover from "./Popover.jsx";
import { NEW_SECTION, patchItem, replaceAt, updateSection } from "./juniorEdits.js";
import { juniorCoverText } from "./juniorPaper.js";
import { usePaper } from "./paperContext.js";

const WHY_NUMBER = "Numbers and letters follow the order of the paper.";

function SectionHeading({ section, index }) {
  const { draft } = usePaper();
  const name = `Section ${letter(index)}`;
  const outline = isOutline(section);
  const onSheet = draft.useMcSheet && usesMcSheet(section);
  const automatic = automaticInstruction(section);

  return <>
    <div className="pv-section-title">
      <Locked why={WHY_NUMBER}>{name}:</Locked>{" "}
      <Words inline sectionId={section.id} id={section.id} field="title" label={`${name} title`} maxLength={180}
        value={section.title} placeholder={JUNIOR_SECTION_TYPES[section.type]}
        set={(current, title) => updateSection(current, section.id, { title })} />{" "}
      <SectionMarksButton section={section} name={name} />
    </div>
    {onSheet && section.type === "mc"
      ? <Locked why="This follows from using the MC answer sheet.">Select the correct answer and blacken the box on the MC answer sheet.</Locked>
      : !outline && section.type !== "matching" && <Words multiline sectionId={section.id} id={section.id} field="instruction"
          label={`${name} instruction`} value={sectionInstruction(section)}
          placeholder={automatic || "Section instruction (optional)"} placeholderPrints={Boolean(automatic)}
          set={(current, instruction) => updateSection(current, section.id, { instruction })} />}
  </>;
}

function QuestionSource({ section, question, number }) {
  const { draft, selection } = usePaper();
  const { source } = question;
  const setSource = field => (current, text) =>
    patchItem(current, section.id, question.id, item => ({ source: { ...item.source, [field]: text } }));
  const range = source.span === 1 ? `question ${number}`
    : `questions ${number}${draft.printStyle === "uniformTest" ? "-" : "–"}${number + source.span - 1}`;
  const photo = source.photoPlaceholder || source.photo;
  const showExtract = source.extract.trim() || !photo ||
    (selection?.id === question.id && selection.field === "source.extract");
  const common = { sectionId: section.id, id: question.id, multiline: true };

  return <div className="pv-question-source">
    <Words {...common} field="source.instruction" label={`Description of the source for ${range}`}
      value={source.instruction} token="{questions}"
      tokenLabels={source.instruction.split("{questions}").slice(1).map(() => range)}
      placeholder="Describe the source (optional)" set={setSource("instruction")} />
    {showExtract && <div className="pv-extract">
      <Words {...common} field="source.extract" label={`Extract for ${range}`} maxLength={20000}
        value={source.extract} placeholder="Type or paste the extract here" set={setSource("extract")} />
    </div>}
    {photo && <PhotoSpace />}
  </div>;
}

const withoutLabel = line => line.replace(/^\s*\((?:\d+|[ivxlcdm]+)\)\s+/i, "");

function McQuestion({ section, position, first }) {
  const { edit, focusPlace, answerKey } = usePaper();
  const chosen = answerKey?.options.get(section.questions[position].id);
  const question = section.questions[position];
  const number = (first ?? 1) + position;
  const lines = plainText(question.prompt).split("\n");
  const { options } = juniorMcContent(question.prompt, question.options);
  const setLines = (current, next) => patchItem(current, section.id, question.id, { prompt: next.join("\n") });

  function lineProps(index) {
    const value = index ? withoutLabel(lines[index]) : lines[index];
    const focusLine = (line, caret) => focusPlace({ sectionId: section.id, id: question.id, field: `line${line}` }, caret);
    return {
      sectionId: section.id, id: question.id, field: `line${index}`, value, multiline: true,
      maxLength: 4000 - (question.prompt.length - lines[index].length),
      set: (current, text) => setLines(current, replaceAt(lines, index, text)),
      onSplit(before, after) {
        edit(current => setLines(current, [...lines.slice(0, index), before, after, ...lines.slice(index + 1)]));
        focusLine(index + 1, 0);
      },
      onJoin(step) {
        const upper = step < 0 ? index - 1 : index;
        if (upper < 0 || upper + 1 >= lines.length) return;
        const start = upper ? withoutLabel(lines[upper]) : lines[upper];
        edit(current => setLines(current,
          [...lines.slice(0, upper), start + withoutLabel(lines[upper + 1]), ...lines.slice(upper + 2)]));
        focusLine(upper, start.length);
      }
    };
  }

  return <>
    {question.source && <QuestionSource section={section} question={question} number={number} />}
    <div className="pv-numbered pv-mc-stem">
      <Locked why={WHY_NUMBER}>{first === null ? "—" : number}.</Locked>
      <Words {...lineProps(0)} label={`Question ${number}`} placeholder="Type the question here" />
    </div>
    {question.photo && <PhotoSpace />}
    {question.continuation && <div className="pv-mc-continuation">
      <Words multiline sectionId={section.id} id={question.id} field="continuation" value={question.continuation}
        label={`Question ${number}, more wording`} />
    </div>}
    {lines.length > 1 && <div className="pv-mc-statements">
      {lines.slice(1).map((_, i) => {
        // Word leaves out blank lines, so they do not use up a number.
        const label = `(${romanLabel(lines.slice(1, i + 1).filter(previous => previous.trim()).length)})`;
        return <div className="pv-numbered" key={i}>
          <Locked why={WHY_NUMBER}>{label}</Locked>
          <Words {...lineProps(i + 1)} label={`Question ${number}, statement ${label}`} placeholder="Type a statement" />
        </div>;
      })}
    </div>}
    <div className={`pv-mc-options${question.singleColumn ? " is-stacked" : ""}`}>
      {options.map((option, i) => <div className={`pv-numbered${chosen?.has(letter(i)) ? " pv-key" : ""}`} key={i}>
        <Locked why={WHY_NUMBER}>{letter(i)}.</Locked>
        <Words sectionId={section.id} id={question.id} field={`option${i}`} label={`Question ${number}, option ${letter(i)}`}
          maxLength={1000} value={option} placeholder={`Option ${letter(i)}`}
          set={(current, text) => patchItem(current, section.id, question.id, item => ({ options: replaceAt(item.options, i, text) }))} />
      </div>)}
    </div>
  </>;
}

/** keyFor: the question numbers whose marking scheme answer is this item, when checking answers. */
function MatchCell({ section, item, label, keyFor }) {
  if (!item) return <div />;
  return <div className={`pv-cell pv-numbered${keyFor?.length ? " pv-key" : ""}`} data-item={item.id}>
    {keyFor?.length > 0 && <span className="pv-key-badge">Answer to {keyFor.join(", ")}</span>}
    <Locked why={WHY_NUMBER}>{label}.</Locked>
    <div>
      <Words multiline sectionId={section.id} id={item.id} field="text" label={`Item ${label}`} value={item.text}
        placeholder={item.photoPlaceholder || item.photo ? "Wording (optional)" : "Type here"} />
      {(item.photoPlaceholder || item.photo) && <PhotoSpace />}
    </div>
  </div>;
}

function MatchingBlock({ section, position, first }) {
  const { block, suggested, instruction, heading, placeholder, rightHeading, rightPlaceholder, first: startsSet } =
    matchingLayout(section.matching)[position];
  const { selection, answerKey } = usePaper();
  const keyFor = item => answerKey?.choices.get(item?.id)?.map(index => (first ?? 1) + index);
  const start = matchingStart(section.matching, position, first);
  const number = i => start === null ? "—" : start + i;
  const title = (field, shown, automatic) => <Words sectionId={section.id} id={block.id} field={field}
    label={`Heading, ${automatic}`} maxLength={200} value={shown === automatic ? "" : block[field]}
    placeholder={automatic} placeholderPrints />;

  return <>
    {(instruction || startsSet || selection?.id === block.id) && <div className="pv-match-instruction">
      <Words multiline sectionId={section.id} id={block.id} field="instruction" label="Matching instruction"
        value={block.instruction ?? ""} placeholder={suggested || "Extra instruction (optional)"}
        placeholderPrints={Boolean(suggested)} />
    </div>}
    {block.kind === "columns" ? <div className="pv-match-columns">
      <div className="pv-cell">{title("title", heading, placeholder)}</div>
      <div className="pv-cell">{title("rightTitle", rightHeading, rightPlaceholder)}</div>
      {Array.from({ length: Math.max(block.items.length, block.answers.length) }, (_, i) => [
        <MatchCell key={`left-${i}`} section={section} item={block.items[i]} label={number(i)} />,
        <MatchCell key={`right-${i}`} section={section} item={block.answers[i]} label={letter(i)} keyFor={keyFor(block.answers[i])} />
      ])}
    </div> : <>
      <div className="pv-match-heading">{title("title", heading, placeholder)}</div>
      {block.kind === "figure" ? <PhotoSpace figure />
        : <div className="pv-match-table" style={{ gridTemplateColumns: `repeat(${block.columns}, minmax(0, 1fr))` }}>
          {block.items.map((item, i) => <MatchCell key={item.id} section={section} item={item}
            label={block.labels === "numbers" ? number(i) : letter(i)} keyFor={block.labels === "letters" ? keyFor(item) : null} />)}
        </div>}
    </>}
  </>;
}

function WrittenItem({ section, position }) {
  const { draft } = usePaper();
  const item = section.written[position];
  const number = <Locked why={WHY_NUMBER}>{position + 1}.</Locked>;
  const common = { sectionId: section.id, id: item.id, multiline: true };

  if (section.type === "chronology") return <>
    <div className="pv-numbered pv-topic">{number}
      <Words {...common} multiline={false} field="topic" label={`Sequence ${position + 1} topic`} value={item.topic}
        placeholder="Type the topic" />
    </div>
    <div className="pv-events">
      {item.events.map((event, i) => <div className="pv-numbered" key={i}>
        <Locked why={WHY_NUMBER}>{letter(i)}.</Locked>
        <Words {...common} field={`event${i}`} label={`Sequence ${position + 1}, event ${letter(i)}`} value={event}
          placeholder={`Event ${letter(i)}`}
          set={(current, text) => patchItem(current, section.id, item.id, previous => ({ events: replaceAt(previous.events, i, text) }))} />
      </div>)}
    </div>
  </>;

  if (section.type === "blanks") {
    const labels = blankStatements(section.written)[position].filter(part => part.label)
      .map(({ label }) => draft.printStyle === "uniformTest" ? label : `(${label})`);
    return <div className="pv-numbered">{number}
      <Words {...common} field="statement" label={`Statement ${position + 1}`} value={item.statement}
        token="[blank]" tokenLabels={labels} placeholder="Type the statement, then use Insert → Lettered blank" />
    </div>;
  }

  return <div className="pv-numbered">{number}
    <MarkedPrompt section={section} item={item} name={`question ${position + 1}`} required={section.written.length > 1} />
  </div>;
}

function MarkedPrompt({ section, item, name, required, placeholder = "Type the question here" }) {
  return <div className="pv-marked">
    <Words inline multiline sectionId={section.id} id={item.id} field="prompt" value={item.prompt} label={`Wording of ${name}`}
      placeholder={placeholder} />
    <MarksButton sectionId={section.id} id={item.id} value={item.marks} name={name} required={required} />
  </div>;
}

function DbqLead({ section, position }) {
  const { draft } = usePaper();
  const set = section.dbqSets[position];
  // The marks are printed by their own button, so leave them out of the automatic wording.
  const { instruction } = juniorDbqLayout(section.dbqSets.map(item => ({ ...item, marks: "" })),
    draft.printStyle === "uniformTest")[position];
  return <>
    <Locked why="This line follows the sources and questions in the set.">{position + 1}. {instruction}</Locked>{" "}
    <MarksButton sectionId={section.id} id={set.id} value={set.marks} name={`DBQ set ${position + 1}`} required={false} />
  </>;
}

function DbqSource({ section, position, source: index }) {
  const { selection } = usePaper();
  const source = juniorDbqLayout(section.dbqSets)[position].sources[index];
  const name = `Source ${source.label}`;
  const typing = field => selection?.id === source.id && selection.field === field;
  const common = { sectionId: section.id, id: source.id, multiline: true };

  return <>
    <div className="pv-source-description">
      <Locked why={WHY_NUMBER} className="pv-bold">{name}:</Locked>{" "}
      <Words {...common} inline field="description" label={`${name} description`} value={source.description}
        placeholder="Describe the source, for example where and when it was published" />
    </div>
    {(source.extract.trim() || !source.photoPlaceholder || typing("extract")) && <div className="pv-extract">
      <Words {...common} field="extract" label={`${name} extract`} maxLength={20000} value={source.extract}
        placeholder="Type or paste the extract here" />
    </div>}
    {source.photoPlaceholder && <PhotoSpace />}
    {(source.caption?.trim() || typing("caption")) && <div className="pv-caption">
      <Words {...common} field="caption" label={`${name} caption`} value={source.caption ?? ""} placeholder="Type the caption" />
    </div>}
    {(source.glossary?.trim() || typing("glossary")) && <div className="pv-glossary">
      <Words {...common} field="glossary" label={`${name} glossary note`} value={source.glossary ?? ""}
        placeholder="*word: meaning" />
    </div>}
  </>;
}

function DbqQuestion({ section, position, question: index }) {
  const { selection } = usePaper();
  const set = section.dbqSets[position];
  const question = set.questions[index];
  const parts = question.subquestions;
  const wide = set.questions.some(item => item.subquestions.length);
  const shared = !parts.length || question.prompt.trim() || question.marks.trim() || selection?.id === question.id;

  return <div className={`pv-dbq-rows${wide ? " is-wide" : ""}`}>
    {shared && <div className="pv-numbered">
      <Locked why={WHY_NUMBER}>{dbqQuestionLabel(index)}</Locked>
      <MarkedPrompt section={section} item={question} name={`question ${dbqQuestionLabel(index)}`} required={!parts.length}
        placeholder={parts.length ? "Shared wording for the sub-questions (optional)" : undefined} />
    </div>}
    {parts.map((part, i) => <div className="pv-numbered" key={part.id} data-item={part.id}>
      <Locked why={WHY_NUMBER}>{dbqQuestionLabel(index, i)}</Locked>
      <MarkedPrompt section={section} item={part} name={`question ${dbqQuestionLabel(index, i)}`} required />
    </div>)}
  </div>;
}

/** Adds a new part of any kind after this section. */
function NextPart({ section, index }) {
  const { draft, insert } = usePaper();
  return <Popover closeOnPick className="pv-add" title={`New part after Section ${letter(index)}`} label="+ Next part">
    <span className="pv-hint">Add a part after Section {letter(index)}:</span>
    {Object.entries(JUNIOR_SECTION_TYPES).map(([type, label]) => <button type="button" key={type}
      disabled={draft.sections.length >= 26} onClick={() => insert(NEW_SECTION + type, { sectionId: section.id, id: section.id })}>
      {label}</button>)}
  </Popover>;
}

function EmptySection({ section }) {
  return <Locked why="Use Insert to add questions, or add them later in Word.">
    <em>{section.type === "custom" ? "Add the questions for this section in Word."
      : "No questions yet. Word will show this heading only."}</em>
  </Locked>;
}

export default function JuniorFlowItem({ item }) {
  const { draft, insert } = usePaper();
  const section = draft.sections[item.index];
  const first = section && firstQuestionNumber(draft, item.index);
  switch (item.type) {
    case "cover": return <JuniorCoverPage />;
    case "heading": return <SectionHeading section={section} index={item.index} />;
    case "mc": return <McQuestion section={section} position={item.position} first={first} />;
    case "matching": return <MatchingBlock section={section} position={item.position} first={first} />;
    case "written": return <WrittenItem section={section} position={item.position} />;
    case "dbq-lead": return <DbqLead section={section} position={item.position} />;
    case "dbq-source": return <DbqSource section={section} position={item.position} source={item.source} />;
    case "dbq-question": return <DbqQuestion section={section} position={item.position} question={item.question} />;
    case "empty": return <EmptySection section={section} />;
    case "add": return <AddButtons actions={item.actions} onAdd={kind => insert(kind, { sectionId: section.id, id: item.id })}>
      {item.nextPart && <NextPart section={section} index={item.index} />}
    </AddButtons>;
    default: return <Locked>{juniorCoverText(draft).end}</Locked>;
  }
}
