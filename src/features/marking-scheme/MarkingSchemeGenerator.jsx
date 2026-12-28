import React, {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState
} from "react";

import {
    getFunctions,
    httpsCallable
} from "firebase/functions";

import { auth } from "../../firebase.js";
import EditorGroupNavigation from "./EditorGroupNavigation.jsx";
import { useEditorGroupNavigation } from "./useEditorGroupNavigation.js";

import {
    PRESETS,
automaticPresetKey,
  cleanTextTree,
  descriptorSummary,
    essayDraftKey,
    essaySchemeForExport,
    getPresetLevels,
    initialBlocks,
    languageLabel,
    languagesForMode,
    layoutForBlock,
    makeAnswer,
    makeAnswerGroup,
    makeBlock,
    makeEssayQuestion,
    makeExamSettings,
    makeJuniorExam,
    makeLevel,
    parenthesized,
    patchBlock,
    questionNumber,
    richParts,
    sampleBlocks,
    showExamplesForBlock
} from "./markingSchemeModel.js";

import QuestionPaper, {
  QuestionPaperPreview,
  DraftCoverPreview,
  WorksheetSettings
} from "./QuestionPaper.jsx";
import {
  initialPaper,
  localizePaper,
  paperSectionId
} from "./paperModel.js";
import { revealPreviewItem } from "./livePreview.js";

import GeneratorDocumentTools from "./GeneratorDocumentTools.jsx";
import DocumentSaveSlots from "./DocumentSaveSlots.jsx";
import DraftRecoveryNotice from "./DraftRecoveryNotice.jsx";
import { useDraftRecovery, useSteady } from "./useDraftRecovery.js";
import ExamSettings from "./ExamSettings.jsx";
import JuniorExamDesigner from "./JuniorExamDesigner.jsx";
import EssaySchemeMaker from "./EssaySchemeMaker.jsx";
import SeniorPageView from "./page-view/SeniorPageView.jsx";
import { examQuestions } from "./page-view/seniorEdits.js";
import { placeImportedDbqs } from "./dbqImport.js";
import ViewSwitch from "./page-view/ViewSwitch.jsx";
import { useDraftHistory } from "./page-view/useDraftHistory.js";
import { useEditorView } from "./page-view/useEditorView.js";
import {
    renumberDbqSources,
    prepareExamDbqs
} from "./generatorImportHelpers.js";

import "./marking-scheme.css";

function Field({
    label,
    value,
    onChange,
    multiline = false,
    placeholder = "",
    language
}) {
    const Control = multiline ? "textarea" : "input";

    return (
        <label className="msg-field">
            <span>{label}</span>

            <Control
                value={value ?? ""}
                onChange={event => onChange(event.target.value)}
                placeholder={placeholder}
                lang={language === "zh" ? "zh-TW" : undefined}
                className={
                    language === "zh" ? "msg-chinese-input" : undefined
                }
                {...(
                    multiline
                        ? { rows: 2 }
                        : { type: "text" }
                )}
            />
        </label>
    );
}

function RichText({ text, language = "en" }) {
    return richParts(text).map((part, index) => {
        if (!part.emphasized) {
            return (
                <React.Fragment key={index}>
                    {part.text}
                </React.Fragment>
            );
        }

        if (language === "zh") {
            return (
                <strong key={index}>
                    {part.text}
                </strong>
            );
        }

        return (
            <strong key={index}>
                <em>{part.text}</em>
            </strong>
        );
    });
}

function LanguageTabs({
    id,
    languages,
    value,
    onChange,
    label = "Content language"
}) {
    if (languages.length < 2) return null;

    function handleKeyDown(event, index) {
        let nextIndex;

        if (event.key === "ArrowRight") {
            nextIndex = (index + 1) % languages.length;
        } else if (event.key === "ArrowLeft") {
            nextIndex =
                (index - 1 + languages.length) % languages.length;
        } else if (event.key === "Home") {
            nextIndex = 0;
        } else if (event.key === "End") {
            nextIndex = languages.length - 1;
        } else {
            return;
        }

        event.preventDefault();

        const nextLanguage = languages[nextIndex];

        onChange(nextLanguage);

        document
            .getElementById(`${id}-tab-${nextLanguage}`)
            ?.focus();
    }

    return (
        <div
            className="msg-language-tabs"
            role="tablist"
            aria-label={label}
        >
            {languages.map((language, index) => (
                <button
                    key={language}
                    id={`${id}-tab-${language}`}
                    type="button"
                    role="tab"
                    aria-selected={value === language}
                    aria-controls={`${id}-panel`}
                    tabIndex={value === language ? 0 : -1}
                    onClick={() => onChange(language)}
                    onKeyDown={event =>
                        handleKeyDown(event, index)
                    }
                >
                    {languageLabel(language)}
                </button>
            ))}
        </div>
    );
}

function PreviewBlock({ block, language }) {
    const { widths, rows } = layoutForBlock(
        block,
        language
    );

    const totalWidth = widths.reduce(
        (sum, width) => sum + width,
        0
    );

    return (
        <table
            className="msg-preview-table"
            data-preview-id={block.id}
            lang={language === "zh" ? "zh-TW" : "en"}
        >
            <colgroup>
                {widths.map((width, index) => (
                    <col
                        key={index}
                        style={{
                            width: `${width / totalWidth * 100}%`
                        }}
                    />
                ))}
            </colgroup>

            <tbody>
                {rows.map((row, rowIndex) => (
                    <tr key={rowIndex}>
                        {row.cells.map((item, cellIndex) => (
                            <td
                                key={cellIndex}
                                colSpan={item.span}
                                style={{
                                    fontWeight: item.bold
                                        ? "bold"
                                        : "normal",

                                    fontStyle: item.italic
                                        ? "italic"
                                        : "normal",

                                    textAlign: item.right
                                        ? "right"
                                        : "left",

                                    paddingTop:
                                        `${(row.before || 0) / 20}pt`,

                                    paddingBottom:
                                        `${row.gap / 20}pt`
                                }}
                            >
                                <RichText
                                    text={item.text}
                                    language={language}
                                />
                            </td>
                        ))}
                    </tr>
                ))}
            </tbody>
        </table>
    );
}

// Shared, so a draft without essay schemes keeps the same object between renders.
const NO_SCHEMES = Object.freeze({});

function downloadBase64(base64, filename) {
    const binary = window.atob(base64);
    const bytes = new Uint8Array(binary.length);

    for (
        let index = 0;
        index < binary.length;
        index += 1
    ) {
        bytes[index] = binary.charCodeAt(index);
    }

    const blob = new Blob([bytes], {
        type:
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = filename;

    document.body.appendChild(link);
    link.click();
    link.remove();

    window.setTimeout(
        () => URL.revokeObjectURL(url),
        30000
    );
}

function exportPayload(blocks) {
    return blocks.map(block => ({
        number: block.number,
        part: block.part,
        sub: block.sub,
        marks: block.marks,

        question: block.question,
        questionZh: block.questionZh,

        showExamples: showExamplesForBlock(block),
        extendAnswers: block.extendAnswers === true,

        levels: block.levels.map(level => ({
            label: level.label,
            description: level.description,
            descriptionZh: level.descriptionZh,
            marks: level.marks
        })),

        answerGroups: block.answerGroups.map(group => ({
            heading: group.heading,
            headingZh: group.headingZh,

            answers: group.answers.map(answer => ({
                text: answer.text,
                clues: answer.clues,
                textZh: answer.textZh,
                cluesZh: answer.cluesZh
            }))
        }))
    }));
}

function questionLabel(block, index) {
    const identifier = [
        block.number,
        block.part,
        block.sub
    ]
        .filter(value => value.trim())
        .join(" ");

    return identifier
        ? `Question ${identifier}`
        : `Question block ${index + 1}`;
}

export default function MarkingSchemeGenerator() {
const [blocks, setBlocksState] = useState(
    () => cleanTextTree(initialBlocks())
  );

  function setBlocks(updater) {
    setBlocksState(previous => {
      const next = typeof updater === "function"
        ? updater(previous)
        : updater;

      return cleanTextTree(next);
    });
  }

    const [selectedTool, setActiveTool] = useState("questionPaper");
    const [generatorMode, setGeneratorMode] = useState("practice");
    const [juniorMode, setJuniorMode] = useState(false);
    const [juniorDraft, setJuniorDraft] = useState(makeJuniorExam);
    const [juniorStep, setJuniorStep] = useState("type");
    const [practiceQuestionType, setPracticeQuestionType] = useState("dbq");
    const [practiceEssays, setPracticeEssays] = useState(() => [makeEssayQuestion()]);
    const [practiceSchemes, setPracticeSchemes] = useState({});
    const [practiceEssayLanguage, setPracticeEssayLanguage] = useState("en");
    const [editorRevision, setEditorRevision] = useState(0);
    const [examSetup, setExamSetup] = useState("two");
    const [examDrafts, setExamDrafts] = useState(() => ({
        two: makeExamSettings("two"),
        twoEssay: makeExamSettings("twoEssay"),
        fourDbq: makeExamSettings("fourDbq"),
        essayPaper: makeExamSettings("essayPaper")
    }));
    const [examSchemes, setExamSchemes] = useState({});

    const modeDrafts = useRef({});
    const examMode = generatorMode === "exam";
    const exam = examDrafts[examSetup];
    const essayOnly = examMode && examSetup === "essayPaper";
    const examHasEssays = examMode && (essayOnly || examSetup === "twoEssay");
    const currentExamSchemes = examSchemes[examSetup] ?? NO_SCHEMES;
    const activeTool = essayOnly ? "questionPaper" : selectedTool;

    function setExam(updater) {
        setExamDrafts(previous => ({
            ...previous,
            [examSetup]: updater(previous[examSetup])
        }));
    }

    function changeGeneratorMode(nextMode) {
        if (nextMode === generatorMode || exporting) return;

        modeDrafts.current[generatorMode] = getEditorDocument();

        const freshPaper = initialPaper();
        loadEditorDocument(modeDrafts.current[nextMode] || {
            version: 1,
            languageMode: "en",
            paperLanguageChoice: "en",
            activeTool: "questionPaper",
            paper: freshPaper,
            blocks: nextMode === "exam" ? examQuestions(freshPaper.sections[0].id) : initialBlocks()
        });

        setGeneratorMode(nextMode);
        setStatus("");
    }

const [paper, setPaperState] = useState(
    () => cleanTextTree(initialPaper())
  );

  function setPaper(updater) {
    setPaperState(previous => {
      const next = typeof updater === "function"
        ? updater(previous)
        : updater;

      return cleanTextTree(next);
    });
  }

    const [paperLanguageChoice, setPaperLanguage] =
        useState("en");
    const [examPageChoice, setExamPageChoice] = useState("");
    const dbqNavigation = useEditorGroupNavigation(paper.sections.map(section => [section.id]),
        id => setExamPageChoice(`dbq-${id}`));
    const visibleDbqSection = examMode && !essayOnly && dbqNavigation.single ? dbqNavigation.ids[0] : null;
    const showDbqBlock = block => !visibleDbqSection || paperSectionId(block, paper) === visibleDbqSection;

    const [languageMode, setLanguageMode] = useState("en");

    /*
     * Single-language mode always shows that language.
     * Both mode remembers the preferred source-editor tab.
     */
    const paperLanguage = languageMode === "both"
        ? paperLanguageChoice
        : languageMode;
    const [blockLanguages, setBlockLanguages] = useState({});
    const [previewLanguage, setPreviewLanguage] =
        useState("zh");

    const [access, setAccess] = useState("checking");
    const [accessMessage, setAccessMessage] = useState("");
    const [accessAttempt, setAccessAttempt] = useState(0);

    const [exporting, setExporting] = useState(false);
    const [status, setStatus] = useState("");
    const wordDownloadDisabled = exporting || (!essayOnly && blocks.length === 0);

    const overviewRef = useRef(null);
    const languages = languagesForMode(languageMode);

    const effectivePreviewLanguage =
        languages.includes(previewLanguage)
            ? previewLanguage
            : languages[0];

    const practiceEssay = !examMode && practiceQuestionType === "essay";

    // Page view edits the same paper, questions and exam settings as the forms.
    const { view, setView, wideEnough } = useEditorView();
    const pageView = view === "page";
    const pageDraft = useMemo(() => practiceEssay
        ? { paper, blocks, exam: null, essays: practiceEssays, essaySchemes: practiceSchemes }
        : examMode ? { paper, blocks, exam, essaySchemes: currentExamSchemes } : { paper, blocks, exam: null },
    [paper, blocks, exam, examMode, practiceEssay, practiceEssays, practiceSchemes, currentExamSchemes]);
    const setPageDraft = useCallback(next => {
        setPaperState(next.paper);
        setBlocksState(next.blocks);
        if (next.exam) setExamDrafts(previous => ({ ...previous, [next.exam.setup]: next.exam }));
        if (next.essays) setPracticeEssays(next.essays);
        if (next.essaySchemes && next.essaySchemes !== NO_SCHEMES) {
            if (next.exam) setExamSchemes(previous => ({ ...previous, [next.exam.setup]: next.essaySchemes }));
            else setPracticeSchemes(next.essaySchemes);
        }
    }, []);
    const pageHistory = useDraftHistory(pageDraft, setPageDraft);
    const [pageStart, setPageStart] = useState(null);
    // Imported DBQs waiting for the teacher to choose their places on the page.
    const [placing, setPlacing] = useState(null);
    const pageSection = useRef(null);
    const trackPageSection = useCallback(id => { pageSection.current = id; }, []);

    const stepIds = practiceEssay
        ? pageView ? ["setup", "paper", "scheme", "download"] : ["setup", "essays"]
        : examMode && !pageView
            ? ["setup", "cover", "paper", "scheme", "download"]
            : ["setup", "paper", "scheme", "download"];
    const [stepChoice, setStepChoice] = useState("setup");
    // Page view has the exam cover on the same page as the questions.
    // Essay worksheets have one "essays" step in Basic view and separate steps in Page view.
    const choice = !practiceEssay ? stepChoice
        : pageView ? (stepChoice === "essays" ? "paper" : stepChoice)
            : ["paper", "scheme", "download"].includes(stepChoice) ? "essays" : stepChoice;
    const step = pageView && choice === "cover" ? "paper" : stepIds.includes(choice) ? choice : "setup";
    const onPage = pageView && !juniorMode && (step === "paper" || step === "scheme");
    // The marking scheme opens beside the paper; the Marking scheme step always shows it.
    const [schemeChoice, setSchemeChoice] = useState(false);
    const schemeOpen = step === "scheme" || schemeChoice;
    const stepIndex = stepIds.indexOf(step);
    const pendingStepTarget = useRef(null);
    const [stepRequest, setStepRequest] = useState(0);

    function goToStep(nextStep, target = null) {
        if (nextStep === "cover") setPageStart("cover");
        if (nextStep === "paper") setPageStart(null);
        if (nextStep === "paper" || nextStep === "cover") setActiveTool("questionPaper");
        if (nextStep === "scheme") setActiveTool("markingScheme");
        if (nextStep !== step && (nextStep === "paper" || nextStep === "scheme")) {
            setStatus("");
        }

        pendingStepTarget.current = target || { id: "msg-step-intro" };
        setStepChoice(nextStep);
        setStepRequest(previous => previous + 1);
    }

    useEffect(() => {
        const target = pendingStepTarget.current;
        if (!target) return;
        pendingStepTarget.current = null;

        document.getElementById(target.id)?.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });

        if (target.focusId) {
            document
                .getElementById(target.focusId)
                ?.focus({ preventScroll: true });
        }
    }, [stepRequest]);

    const blockHasAnswers = block =>
        (block.answerGroups || []).some(group =>
            (group.answers || []).some(answer =>
                String(answer.text ?? "").trim() ||
                String(answer.textZh ?? "").trim()
            )
        );
    const answeredCount = blocks.filter(blockHasAnswers).length;
    const coverFields = [
        "academicYear",
        "date",
        "startTime",
        ...(languageMode !== "zh" ? ["schoolEn", "termEn"] : []),
        ...(languageMode !== "en" ? ["schoolZh", "termZh"] : [])
    ];
    const coverFilled = coverFields.filter(
        key => String(exam[key] ?? "").trim()
    ).length;
    const essayCount = examHasEssays ? exam.essays.length : practiceEssay ? practiceEssays.length : 0;
    const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

    const STEP_INFO = {
        setup: {
            title: "Set up",
            summary: [
                examMode ? "Exam" : "Practice",
                examMode
                    ? { two: "2 DBQs", twoEssay: "DBQs + essays", fourDbq: "Paper 1", essayPaper: "Paper 2" }[examSetup]
                    : practiceEssay ? "Essays" : "DBQs",
                practiceEssay ? null : { en: "English", zh: "中文", both: "Bilingual" }[languageMode]
            ].filter(Boolean).join(" · "),
            intro: "Choose what you are making and which language the Word documents use. You can come back and change this at any time — your work for each document type is kept."
        },
        cover: {
            title: "Exam cover",
            summary: coverFilled === coverFields.length
                ? "✓ Complete"
                : `${coverFilled}/${coverFields.length} filled`,
            intro: "Check the cover as you type. For the final calculated instructions, choose Cover in the Question paper preview and refresh."
        },
        paper: {
            title: pageView ? "Write paper" : "Question paper",
            summary: essayOnly || practiceEssay
                ? plural(essayCount, "essay")
                : [plural(blocks.length, "question"), essayCount ? plural(essayCount, "essay") : null]
                    .filter(Boolean).join(" · "),
            intro: pageView && practiceEssay
                ? "Click the paper and type the essay questions. Use the + buttons to add a question or the worksheet heading."
                : pageView
                ? "Click the paper and type. Use Insert, or the + buttons on the paper, to add questions and sources. Open Save document at the top of the page to keep your work."
                : essayOnly
                ? "Write the essay questions offered in Paper 2, then check the preview."
                : "Add each question with its number and marks, then enter the sources. Write the marking scheme whenever suits you: use “Marking scheme →” on a question to answer it straight away, or finish every question first."
        },
        scheme: {
            title: "Marking scheme",
            summary: essayOnly || practiceEssay
                ? plural(essayCount, "essay")
                : `${answeredCount}/${blocks.length} answered`,
            intro: essayOnly
                ? "Write the marking scheme for each essay. Change the essay questions in the Question paper step."
                : "Choose descriptors and enter suggested answers for each question. Questions without answers are marked ○ below. Use “← Question paper” to add or change questions at any time.",
            ...(onPage ? {
                intro: "Type the marking scheme beside the paper. Click a question on either side to find it on the other."
            } : {})
        },
        download: {
            title: "Download",
            summary: "Word documents",
            intro: "Download the finished documents as Word files."
        },
        essays: {
            title: "Essays & marking schemes",
            summary: "Questions, schemes, Word",
            intro: "Write each essay question and its marking scheme, then download the Word documents at the bottom of this step."
        }
    };

    const callApi = useMemo(() => {
        const functions = getFunctions(
            auth.app,
            "us-central1"
        );

        return httpsCallable(
            functions,
            "markingSchemeApi",
            { timeout: 120000 }
        );
    }, []);

    useEffect(() => {
        let cancelled = false;

        async function checkAccess() {
            setAccess("checking");
            setAccessMessage("");

            try {
                await callApi({ action: "authorize" });

                if (!cancelled) {
                    setAccess("allowed");
                }
            } catch (error) {
                if (!cancelled) {
                    setAccess("denied");

                    setAccessMessage(
                        error.message ||
                        "Administrator access could not be verified."
                    );
                }
            }
        }

        checkAccess();

        return () => {
            cancelled = true;
        };
    }, [callApi, accessAttempt]);

function getEditorDocument() {
        return {
            version: 1,
            languageMode,
            paperLanguageChoice,
            activeTool,
            paper,
            blocks
        };
    }

    function loadEditorDocument(document) {
        /*
         * Restore complete state directly.
         *
         * Do not call updateBlock() here: loading should
         * preserve separately saved paper/scheme wording
         * rather than trigger the one-way editing sync.
         */
        setPaper(document.paper);
        setBlocks(document.blocks);

        setLanguageMode(document.languageMode || "en");
        setPaperLanguage(document.paperLanguageChoice || "en");
        setActiveTool(document.activeTool || "questionPaper");
        setStepChoice(previous =>
            previous === "paper" || previous === "scheme"
                ? document.activeTool === "markingScheme" ? "scheme" : "paper"
                : previous
        );

        setBlockLanguages({});

        setPreviewLanguage(
            document.languageMode === "en" ? "en" : "zh"
        );

        setStatus("Editor document loaded.");
    }

    function getSavedDocument() {
        if (juniorMode) {
            return { version: 2, kind: "juniorExam", step: juniorStep, junior: juniorDraft };
        }

        const editor = getEditorDocument();
        if (practiceEssay || essayOnly) {
            // These papers have no DBQs. Retain the worksheet heading and its topic, not unrelated questions.
            const { topic, topicZh } = paper.sections[0];
            editor.paper = { worksheet: paper.worksheet, sections: [{ id: "worksheet", topic, topicZh, sources: [] }] };
            editor.blocks = [];
        }
        // Saved essay worksheets keep the step names of Basic view.
        const saved = { version: 2, step: practiceEssay && step !== "setup" ? "essays" : step, editor };
        if (examMode) {
            return { ...saved, kind: "seniorExam", exam, essaySchemes: currentExamSchemes };
        }
        if (practiceEssay) {
            return {
                ...saved, kind: "practiceEssay", essays: practiceEssays,
                essaySchemes: practiceSchemes, essayLanguage: practiceEssayLanguage
            };
        }
        return { ...saved, kind: "practiceDbq" };
    }

    function loadSavedDocument(saved) {
        const document = saved.version === 1
            ? { kind: "practiceDbq", step: saved.activeTool === "markingScheme" ? "scheme" : "paper", editor: saved }
            : saved;

        if (document.kind === "juniorExam") {
            setJuniorDraft(document.junior);
            setJuniorStep(document.step);
            setJuniorMode(true);
        } else {
            const nextMode = document.kind === "seniorExam" ? "exam" : "practice";
            if (nextMode !== generatorMode) modeDrafts.current[generatorMode] = getEditorDocument();
            if (document.kind === "seniorExam") {
                const loadedExam = document.exam;
                setExamSetup(loadedExam.setup);
                setExamDrafts(previous => ({ ...previous, [loadedExam.setup]: loadedExam }));
                setExamSchemes(previous => ({ ...previous, [loadedExam.setup]: document.essaySchemes }));
            } else {
                setPracticeQuestionType(document.kind === "practiceEssay" ? "essay" : "dbq");
                if (document.kind === "practiceEssay") {
                    setPracticeEssays(document.essays);
                    setPracticeSchemes(document.essaySchemes);
                    setPracticeEssayLanguage(document.essayLanguage);
                }
            }

            const editor = document.editor;
            if (document.kind === "practiceEssay" || document.exam?.setup === "essayPaper") {
                const initial = initialPaper();
                const { topic, topicZh } = editor.paper.sections[0];
                loadEditorDocument({
                    ...editor,
                    paper: { worksheet: editor.paper.worksheet, sections: [{ ...initial.sections[0], topic, topicZh }] },
                    blocks: initialBlocks()
                });
            } else {
                loadEditorDocument(editor);
            }
            setStepChoice(document.step);
            setGeneratorMode(nextMode);
            setJuniorMode(false);
        }

        setEditorRevision(previous => previous + 1);
        pendingStepTarget.current = { id: "msg-step-intro" };
        setStepRequest(previous => previous + 1);
    }

    function editBlock(blockId, updater) {
        setBlocks(previous =>
            previous.map(block =>
                block.id === blockId
                    ? updater(block)
                    : block
            )
        );
    }

    function updateBlock(blockId, patch) {
        editBlock(blockId, block => patchBlock(block, patch));
    }

    function changePreset(blockId, mode) {
        if (mode === "custom") return;

        editBlock(blockId, block => {
            const key = mode === "auto"
                ? automaticPresetKey(block.marks)
                : mode;

            return {
                ...block,
                presetMode: mode,

                levels: mode === "none"
                    ? []
                    : getPresetLevels(key)
            };
        });
    }

    function updateLevel(blockId, levelId, patch) {
        editBlock(blockId, block => ({
            ...block,
            presetMode: "custom",

            levels: block.levels.map(level =>
                level.id === levelId
                    ? { ...level, ...patch }
                    : level
            )
        }));
    }

    function addLevel(blockId) {
        editBlock(blockId, block => ({
            ...block,
            presetMode: "custom",
            levels: [...block.levels, makeLevel()]
        }));
    }

    function removeLevel(blockId, levelId) {
        if (
            !window.confirm(
                "Remove this level from both language versions?"
            )
        ) {
            return;
        }

        editBlock(blockId, block => ({
            ...block,
            presetMode: "custom",

            levels: block.levels.filter(
                level => level.id !== levelId
            )
        }));
    }

    function addGroup(blockId) {
        editBlock(blockId, block => ({
            ...block,

            answerGroups: [
                ...block.answerGroups,
                makeAnswerGroup()
            ]
        }));
    }

    function updateGroup(blockId, groupId, patch) {
        editBlock(blockId, block => ({
            ...block,

            answerGroups: block.answerGroups.map(group =>
                group.id === groupId
                    ? { ...group, ...patch }
                    : group
            )
        }));
    }

    function removeGroup(blockId, groupId) {
        if (
            !window.confirm(
                "Remove this heading and all its answers from both language versions?"
            )
        ) {
            return;
        }

        editBlock(blockId, block => ({
            ...block,

            answerGroups: block.answerGroups.filter(
                group => group.id !== groupId
            )
        }));
    }

    function updateAnswer(
        blockId,
        groupId,
        answerId,
        patch
    ) {
        editBlock(blockId, block => ({
            ...block,

            answerGroups: block.answerGroups.map(group =>
                group.id !== groupId
                    ? group
                    : {
                        ...group,

                        answers: group.answers.map(answer =>
                            answer.id === answerId
                                ? { ...answer, ...patch }
                                : answer
                        )
                    }
            )
        }));
    }

    function addAnswer(blockId, groupId) {
        editBlock(blockId, block => ({
            ...block,

            answerGroups: block.answerGroups.map(group =>
                group.id !== groupId
                    ? group
                    : {
                        ...group,

                        answers: [
                            ...group.answers,
                            makeAnswer()
                        ]
                    }
            )
        }));
    }

    function removeAnswer(
        blockId,
        groupId,
        answerId
    ) {
        if (
            !window.confirm(
                "Remove this answer from both language versions?"
            )
        ) {
            return;
        }

        editBlock(blockId, block => ({
            ...block,

            answerGroups: block.answerGroups.map(group =>
                group.id !== groupId
                    ? group
                    : {
                        ...group,

                        answers: group.answers.filter(
                            answer => answer.id !== answerId
                        )
                    }
            )
        }));
    }

    function addBlock() {
        setBlocks(previous => [
            ...previous,
            makeBlock(visibleDbqSection ? { paperSectionId: visibleDbqSection } : {})
        ]);
    }

    function hasExistingContent() {
        return blocks.length > 1 || blocks.some(block => {
            const hasQuestionText = [
                block.number,
                block.part,
                block.sub,
                block.marks,
                block.question,
                block.questionZh,
                block.paperQuestion,
                block.paperQuestionZh
            ].some(value => String(value ?? "").trim());

            const hasChangedSettings =
                block.presetMode !== "auto" ||
                block.examplesMode !== "auto" ||
                block.extendAnswers ||
                block.levels.length > 0;

            const hasAnswerContent =
                block.answerGroups.some(group =>
                    group.heading.trim() ||
                    group.headingZh.trim() ||
                    group.answers.some(answer =>
                        answer.text.trim() ||
                        answer.clues.trim() ||
                        answer.textZh.trim() ||
                        answer.cluesZh.trim()
                    )
                );

            const hasAddedStructure =
                block.answerGroups.length !== 1 ||
                block.answerGroups.some(
                    group => group.answers.length !== 1
                );

            return (
                hasQuestionText ||
                hasChangedSettings ||
                hasAnswerContent ||
                hasAddedStructure
            );
        });
    }

    function inputSampleText() {
        if (
            hasExistingContent() &&
            !window.confirm(
                "Replace the shared question list and marking-scheme answers with the sample? Existing question-paper wording will be removed, but source sections will be kept."
            )
        ) {
            return;
        }

        setBlocks(sampleBlocks());
        setBlockLanguages({});
        setStatus("Bilingual sample marking scheme loaded.");

        overviewRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }

    function startBlankScheme() {
        if (
            hasExistingContent() &&
            !window.confirm(
                "Clear the shared question list, question-paper wording and marking-scheme answers in both languages? Source sections will be kept."
            )
        ) {
            return;
        }

        setBlocks(initialBlocks());
        setBlockLanguages({});
        setStatus("Blank marking scheme ready.");

        overviewRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }

    function removeBlock(blockId) {
        if (
            !window.confirm(
                "Remove this shared question, its question-paper wording, and its marking-scheme descriptors and answers in both languages?"
            )
        ) {
            return;
        }

        setBlocks(previous =>
            previous.filter(block => block.id !== blockId)
        );
    }

    function moveBlock(blockId, direction) {
        setBlocks(previous => {
            const from = previous.findIndex(
                block => block.id === blockId
            );

            let to = from + direction;
            while (visibleDbqSection && previous[to] && !showDbqBlock(previous[to])) to += direction;

            if (
                from < 0 ||
                to < 0 ||
                to >= previous.length
            ) {
                return previous;
            }

            const next = [...previous];

            [next[from], next[to]] = [
                next[to],
                next[from]
            ];

            return next;
        });
    }

    function goToAnswers(blockId) {
        document
            .getElementById(`msg-block-${blockId}`)
            ?.scrollIntoView({
                behavior: "smooth",
                block: "start"
            });
    }

    function goToOverview(blockId) {
        overviewRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });

        document
            .getElementById(
                `msg-question-${blockId}-${languages[0]}`
            )
            ?.focus({ preventScroll: true });
    }

    async function exportWord(kind = activeTool === "questionPaper" ? "paper" : "scheme") {
        if (!essayOnly && blocks.length === 0) {
            setStatus("Add at least one question first.");
            return;
        }

        const exportingPaper = kind === "paper";

        setExporting(true);
        setStatus(
            exportingPaper
                ? "Creating question paper…"
                : "Creating marking-scheme document(s)…"
        );

        let downloaded = 0;

        try {
            const { paper, blocks } = essayOnly
                ? { paper: null, blocks: [] }
                : examMode
                    ? prepareExamDbqs(getEditorDocument())
                    : renumberDbqSources(getEditorDocument());

            if (examMode) {
                const exportLanguages = languagesForMode(languageMode);
                const schemes = {};
                if (!exportingPaper && examHasEssays) {
                    for (const language of exportLanguages) {
                        schemes[language] = exam.essays.map((essay, i) => {
                            const scheme = essaySchemeForExport(currentExamSchemes[essayDraftKey(essay, language)]);
                            if (!essay[language]?.trim() || !scheme) {
                                throw new Error(`Enter the ${languageLabel(language)} question and complete all rubric bands for Essay ${i + 1}.`);
                            }
                            return scheme;
                        });
                    }
                }

                for (const language of exportLanguages) {
                    setStatus(
                        `Creating ${languageLabel(language)} exam ${exportingPaper ? "question paper" : "marking scheme"}…`
                    );

                    const response = await callApi({
                        action: "exportExam",
                        kind,
                        language,
                        exam,
                        ...(essayOnly ? {} : {
                            paper: exportingPaper
                                ? localizePaper(paper, language)
                                : { sections: paper.sections.map(({ id }) => ({ id })) },
                            paperBlocks: blocks.map(block => ({
                                number: block.number,
                                part: block.part,
                                sub: block.sub,
                                marks: block.marks,
                                paperQuestion: language === "zh"
                                    ? block.paperQuestionZh || ""
                                    : block.paperQuestion || "",
                                paperSectionId: paperSectionId(block, paper)
                            }))
                        }),
                        ...(!exportingPaper && !essayOnly ? { blocks: exportPayload(blocks) } : {}),
                        ...(!exportingPaper && examHasEssays ? { essaySchemes: schemes[language] } : {})
                    });

                    const result = response.data;

                    if (typeof result?.base64 !== "string") {
                        throw new Error("The server did not return an exam Word file.");
                    }

                    downloadBase64(result.base64, result.filename);
                    downloaded += 1;

                    if (downloaded < exportLanguages.length) {
                        await new Promise(resolve => window.setTimeout(resolve, 500));
                    }
                }

                setStatus(
                    downloaded > 1
                        ? exportingPaper
                            ? "Chinese and English exam question papers created. Allow multiple downloads if prompted."
                            : "Chinese and English exam marking schemes created. Allow multiple downloads if prompted."
                        : exportingPaper
                            ? "Exam question paper created."
                            : "Exam marking scheme created."
                );
                return;
            }

            if (exportingPaper) {
                const response = await callApi({
                    action: "exportQuestionPaper",

                    language: paperLanguage,

                    paper: localizePaper(
                        paper,
                        paperLanguage
                    ),

                    blocks: blocks.map(block => ({
                        number: block.number,
                        part: block.part,
                        sub: block.sub,
                        marks: block.marks,

                        paperQuestion: paperLanguage === "zh"
                            ? block.paperQuestionZh || ""
                            : block.paperQuestion || "",

                        paperSectionId: paperSectionId(
                            block,
                            paper
                        )
                    }))
                });

                const result = response.data;

                if (typeof result?.base64 !== "string") {
                    throw new Error(
                        "The server did not return a Word document."
                    );
                }

                downloadBase64(
                    result.base64,
                    result.filename || "question-paper-english.docx"
                );

                downloaded = 1;

                setStatus(
                    `${languageLabel(paperLanguage)} question paper created.`
                );
                return;
            }

            /*
             * Both means two separate API exports and downloads.
             * The server never receives "both" for this button.
             */
            const exportLanguages =
                languagesForMode(languageMode);

            for (const language of exportLanguages) {
                setStatus(
                    `Creating ${languageLabel(language)} marking scheme…`
                );

                const response = await callApi({
                    action: "export",
                    languageMode: language,
                    blocks: exportPayload(blocks)
                });

                const result = response.data;

                if (typeof result?.base64 !== "string") {
                    throw new Error(
                        "The server did not return a Word document."
                    );
                }

                downloadBase64(
                    result.base64,
                    result.filename ||
                    `marking-scheme-${language}.docx`
                );

                downloaded += 1;

                /*
                 * Give the browser a short interval between
                 * separate download requests.
                 */
                if (exportLanguages.length > 1) {
                    await new Promise(resolve =>
                        window.setTimeout(resolve, 500)
                    );
                }
            }

            setStatus(
                downloaded === 2
                    ? "Two documents created: Chinese and English. If only one appears, allow multiple downloads for this site."
                    : "Marking-scheme document created."
            );
        } catch (error) {
            console.error("Word export failed:", error);

            setStatus(
                `${downloaded
                    ? `${downloaded} document downloaded. `
                    : ""
                }Could not complete export: ${error.message || "Unknown error"
                }`
            );
        } finally {
            setExporting(false);
        }
    }

    async function exportCombined() {
        if (!blocks.length) {
            setStatus("Add at least one question first.");
            return;
        }

        /*
         * Follow the shared language selection:
         * English -> one English document
         * Chinese -> one Chinese document
         * Both -> two separate documents
         */
        const selectedLanguages =
            languagesForMode(languageMode);

        const missing = selectedLanguages.some(language =>
            blocks.some(block => {
                const paperText = language === "zh"
                    ? block.paperQuestionZh
                    : block.paperQuestion;

                const schemeText = language === "zh"
                    ? block.questionZh
                    : block.question;

                return !paperText?.trim() || !schemeText?.trim();
            })
        );

        if (
            missing &&
            !window.confirm(
                "Some question wording is blank in the selected language(s). Blank contents will remain blank and will not be translated automatically. Continue?"
            )
        ) {
            return;
        }

        setExporting(true);
        let downloaded = 0;

        try {
            const { paper, blocks } = renumberDbqSources(getEditorDocument());

            for (const language of selectedLanguages) {
                setStatus(
                    `Creating combined ${languageLabel(language)} document…`
                );

                const response = await callApi({
                    action: "exportCombined",
                    languageMode: language,

                    blocks: exportPayload(blocks),

                    paper: localizePaper(paper, language),

                    paperBlocks: blocks.map(block => ({
                        number: block.number,
                        part: block.part,
                        sub: block.sub,
                        marks: block.marks,

                        paperQuestion: language === "zh"
                            ? block.paperQuestionZh || ""
                            : block.paperQuestion || "",

                        paperSectionId: paperSectionId(
                            block,
                            paper
                        )
                    }))
                });

                const result = response.data;

                if (typeof result?.base64 !== "string") {
                    throw new Error(
                        "The server did not return a Word document."
                    );
                }

                downloadBase64(
                    result.base64,
                    result.filename
                );

                downloaded += 1;

                if (selectedLanguages.length > 1) {
                    await new Promise(resolve =>
                        window.setTimeout(resolve, 500)
                    );
                }
            }

            setStatus(
                selectedLanguages.length === 2
                    ? "Two combined documents created: Chinese and English. Each marking scheme starts on a new page. Allow multiple downloads if your browser asks."
                    : `${languageLabel(selectedLanguages[0])} combined document created. The marking scheme starts on a new page.`
            );
        } catch (error) {
            console.error("Combined export failed:", error);

            setStatus(
                `${downloaded
                    ? `${downloaded} document downloaded. `
                    : ""
                }Combined export failed: ${error.message || "Unknown error"
                }`
            );
        } finally {
            setExporting(false);
        }
    }

    const openDocument = useSteady(getSavedDocument());
    const recovery = useDraftRecovery({
        uid: access === "allowed" ? auth.currentUser?.uid : undefined,
        document: openDocument
    });

    if (access === "checking") {
        return (
            <main className="msg-page">
                <section className="msg-panel" role="status">
                    Checking administrator access…
                </section>
            </main>
        );
    }

    if (access === "denied") {
        return (
            <main className="msg-page">
                <section className="msg-panel">
                    <h1>Document Generator</h1>

                    <p>Administrator access is required.</p>

                    <p className="msg-note" role="alert">
                        {accessMessage}
                    </p>

                    <button
                        type="button"
                        onClick={() =>
                            setAccessAttempt(previous => previous + 1)
                        }
                    >
                        Check access again
                    </button>
                </section>
            </main>
        );
    }

    function focusPaperItem(editor, sectionId, itemId = sectionId) {
        if (examMode) setExamPageChoice(`dbq-${sectionId}`);
        requestAnimationFrame(() => revealPreviewItem(editor, itemId));
    }

    async function loadExamPreview() {
        const draft = essayOnly ? null : prepareExamDbqs(getEditorDocument());
        const localized = draft && localizePaper(draft.paper, paperLanguage);
        const paperBlocks = draft?.blocks.map(block => ({
            number: block.number,
            part: block.part,
            sub: block.sub,
            marks: block.marks,
            paperSectionId: paperSectionId(block, draft.paper),
            paperQuestion: paperLanguage === "zh" ? block.paperQuestionZh || "" : block.paperQuestion || ""
        }));
        const response = await callApi({
            action: "exportExam",
            kind: "preview",
            language: paperLanguage,
            exam,
            ...(draft ? { paper: localized, paperBlocks } : {})
        });
        if (!draft) return response.data;
        return {
            ...response.data,
            paper: localized,
            blocks: draft.blocks.map((block, index) => ({
                ...block,
                number: questionNumber(block.number),
                part: parenthesized(block.part),
                sub: parenthesized(block.sub),
                paperQuestion: paperBlocks[index].paperQuestion
            }))
        };
    }

    function switchView(next) {
        const id = pageSection.current;
        if (next === "basic") {
            setActiveTool(step === "scheme" ? "markingScheme" : "questionPaper");
            if (id === "cover") setStepChoice("cover");
            else if (id === "essays") setExamPageChoice("essays");
            else if (paper.sections.some(section => section.id === id)) setExamPageChoice(`dbq-${id}`);
        } else {
            setPageStart(step === "cover" ? "cover" : examPageChoice.replace(/^dbq-/, "") || null);
        }
        setView(next);
    }
    const viewSwitch = <ViewSwitch view={view} wideEnough={wideEnough} onChange={switchView} />;

    function essayMaker(part) {
        return practiceEssay ? (
            <EssaySchemeMaker key={`${editorRevision}:${part}`} part={part} worksheetPaper={paper} setWorksheetPaper={setPaper}
                practice={practiceEssays} setPractice={setPracticeEssays}
                practiceDrafts={practiceSchemes} setPracticeDrafts={setPracticeSchemes}
                practiceLanguage={practiceEssayLanguage} setPracticeLanguage={setPracticeEssayLanguage} disabled={exporting} />
        ) : (
            <EssaySchemeMaker key={`${editorRevision}:${exam.setup}:${part}`} part={part} exam={exam} setExam={setExam}
                examSchemes={currentExamSchemes}
                setExamSchemes={update => setExamSchemes(previous => ({
                    ...previous,
                    [examSetup]: update(previous[examSetup] ?? {})
                }))}
                disabled={exporting} />
        );
    }

    const modeChoices = (
        <div className="msg-choice-cards" role="group" aria-label="Generator mode">
            <button type="button" aria-pressed={!juniorMode && !examMode} disabled={exporting}
                onClick={() => { setJuniorMode(false); changeGeneratorMode("practice"); }}>
                <strong>Practice &amp; quizzes</strong>
                <span>Worksheets with data-based or essay questions</span>
            </button>
            <button type="button" aria-pressed={juniorMode} disabled={exporting}
                onClick={() => setJuniorMode(true)}>
                <strong>S1–S3 exams</strong>
                <span>English question paper with a cover and multiple-choice sections</span>
            </button>
            <button type="button" aria-pressed={!juniorMode && examMode} disabled={exporting}
                onClick={() => { setJuniorMode(false); changeGeneratorMode("exam"); }}>
                <strong>S4–S6 exams</strong>
                <span>Full exam paper with a cover page and marking scheme</span>
            </button>
        </div>
    );

    return (
        <main className="msg-page">
            <header className="msg-page-header">
                <h1>Question papers and marking schemes</h1>
                <p className="msg-note">
                    Work through the steps below. You can jump to any step at any time — nothing is lost when you switch.
                </p>
            </header>

            <DocumentSaveSlots callApi={callApi} getDocument={getSavedDocument} onSaved={recovery.markSaved}
                onLoad={document => { loadSavedDocument(document); recovery.markLoaded(); }}
                showLoad={juniorMode ? juniorStep === "type" : step === "setup"} disabled={exporting} />

            <DraftRecoveryNotice recovery={recovery} current={openDocument} onRestore={loadSavedDocument} />

            {juniorMode ? (
                <JuniorExamDesigner key={editorRevision} modeChoices={modeChoices} draft={juniorDraft} setDraft={setJuniorDraft}
                    step={juniorStep} setStep={setJuniorStep}
                    callApi={callApi} downloadBase64={downloadBase64} />
            ) : <>
            <nav id="msg-steps" className={`msg-stepper${onPage ? " is-static" : ""}`} aria-label="Generator steps">
                <ol>
                    {stepIds.map((id, index) => (
                        <li key={id}>
                            <button
                                type="button"
                                className={index < stepIndex ? "msg-step-visited" : undefined}
                                aria-current={id === step ? "step" : undefined}
                                onClick={() => goToStep(id)}
                            >
                                <span className="msg-step-number" aria-hidden="true">{index + 1}</span>
                                <span className="msg-step-text">
                                    <span className="msg-step-title">{STEP_INFO[id].title}</span>
                                    <span className="msg-step-summary">{STEP_INFO[id].summary}</span>
                                </span>
                            </button>
                        </li>
                    ))}
                </ol>
            </nav>

            <section id="msg-step-intro" className="msg-step-intro" aria-live="polite">
                <p className="msg-step-count">Step {stepIndex + 1} of {stepIds.length}</p>
                <h2>{STEP_INFO[step].title}</h2>
                <p>{STEP_INFO[step].intro}</p>
                {!onPage && (step === "paper" || step === "cover" || step === "essays" || (step === "scheme" && !essayOnly)) && <p>{viewSwitch}</p>}
            </section>

            {onPage && (
                <SeniorPageView
                    key={`${editorRevision}:${examMode ? examSetup : practiceEssay ? "essays" : "practice"}`}
                    draft={pageDraft}
                    history={pageHistory}
                    languages={practiceEssay ? ["en", "zh"] : languages}
                    language={practiceEssay ? practiceEssayLanguage : paperLanguage}
                    onLanguage={practiceEssay ? setPracticeEssayLanguage : setPaperLanguage}
                    startAt={pageStart}
                    onSectionChange={trackPageSection}
                    schemeOpen={schemeOpen}
                    onToggleScheme={open => {
                        setSchemeChoice(open);
                        if (!open && step === "scheme") goToStep("paper");
                    }}
                    placing={placing}
                    onPlacingDone={() => setPlacing(null)}
                    viewSwitch={viewSwitch}
                />
            )}

            {step !== "download" && (
                <details className="msg-descriptor-details msg-save-tools msg-poe-tools">
                    <summary>Import or draft with Grok</summary>
                    <div className="msg-poe-parts">
                        {!essayOnly && !practiceEssay && (
                            <section className="msg-poe-part" aria-labelledby="msg-poe-dbq">
                                <h3 id="msg-poe-dbq">Data-based questions</h3>
                                <p className="msg-note">Upload the DBQ pages of a paper. Grok turns them into sources, questions and any marking scheme.</p>
                                <GeneratorDocumentTools
                                key={`${editorRevision}:${examMode ? examSetup : generatorMode}`}
                                onImportDbqs={loadEditorDocument}
                                placement={{
                                    draft: pageDraft,
                                    onPlace: (document, places) => {
                                        pageHistory.edit(current => placeImportedDbqs(current, document, places));
                                        setStatus("Imported DBQs placed.");
                                    },
                                    onPlaceOnPage: wideEnough ? document => {
                                        setPlacing({ document });
                                        if (view !== "page") setView("page");
                                        goToStep("paper");
                                    } : null
                                }}
                                examDbqCount={examMode ? (examSetup === "fourDbq" ? 4 : 2) : undefined}
                                disabled={exporting}
                    />
                            </section>
                        )}
                        {(examHasEssays || practiceEssay) && (
                            <section className="msg-poe-part" aria-labelledby="msg-poe-essays">
                                <h3 id="msg-poe-essays">Essays</h3>
                                {essayMaker("poe")}
                            </section>
                        )}
                    </div>
                </details>
            )}

            <section className="msg-panel msg-step-panel" hidden={step !== "setup"}>
                <h3>What are you making?</h3>
                {modeChoices}

                <div className="msg-setup-fields">
                    {!examMode && (
                        <label className="msg-field msg-compact-field">
                            <span>Practice or quiz question type</span>
                            <select
                                value={practiceQuestionType}
                                disabled={exporting}
                                onChange={event => setPracticeQuestionType(event.target.value)}
                            >
                                <option value="dbq">Data-based questions (DBQ)</option>
                                <option value="essay">Essay questions</option>
                            </select>
                        </label>
                    )}

                    {examMode && (
                        <ExamSettings
                            part="setup"
                            exam={exam}
                            setExam={setExam}
                            onSetupChange={nextSetup => {
                                setExamSetup(nextSetup);
                                setStatus("");
                            }}
                            languageMode={languageMode}
                            disabled={exporting}
                        />
                    )}

                    {!practiceEssay && (
                        <label className="msg-field msg-compact-field">
                            <span>Word document language</span>
                            <select
                                value={languageMode}
                                disabled={exporting}
                                onChange={event => setLanguageMode(event.target.value)}
                            >
                                <option value="en">English</option>
                                <option value="zh">中文</option>
                                <option value="both">Both / 中英雙語</option>
                            </select>
                        </label>
                    )}
                </div>
            </section>

            {examMode && (
                <div className="msg-workspace" hidden={step !== "cover"}>
                    <section className="msg-panel msg-step-panel" onFocus={event => {
                        if (event.target.lang) setPaperLanguage(event.target.lang === "zh-TW" ? "zh" : "en");
                    }}>
                        <ExamSettings
                            part="cover"
                            exam={exam}
                            setExam={setExam}
                            onSetupChange={setExamSetup}
                            languageMode={languageMode}
                            disabled={exporting}
                        />
                    </section>
                    <DraftCoverPreview exam={exam} language={paperLanguage} blocks={blocks} />
                </div>
            )}

            <div hidden={step !== "essays"}>
                {practiceEssay && !pageView && essayMaker("editor")}
            </div>
            {practiceEssay && pageView && <div id="msg-downloads" hidden={step !== "download"}>{essayMaker("download")}</div>}

            {examMode && !essayOnly && !onPage && (
                <div hidden={step !== "paper"}>
                    <ExamSettings
                        part="dbqNote"
                        exam={exam}
                        setExam={setExam}
                        onSetupChange={setExamSetup}
                        languageMode={languageMode}
                        disabled={exporting}
                    />
                </div>
            )}

            {!onPage && <div
                id="msg-edit-dbqs"
                className="msg-workspace"
                hidden={
                    practiceEssay ||
                    !(step === "paper" || (step === "scheme" && !essayOnly))
                }
            >
            <div>
            {examMode && !essayOnly && (
                <EditorGroupNavigation navigation={dbqNavigation} unit="DBQ set"
                    labels={paper.sections.map((_, index) => `DBQ set ${index + 1}`)} />
            )}
            <section
                id="msg-overview"
                ref={overviewRef}
                className="msg-panel msg-overview"
                hidden={essayOnly}
            >
                <div className="msg-section-header">
                    <h2>Question overview</h2>

                    <div className="msg-overview-buttons">
                        <button
                            type="button"
                            className="msg-primary"
                            onClick={addBlock}
                        >
                            + Add question
                        </button>
                        <details className="msg-descriptor-details">
                            <summary>Sample and reset</summary>
                            <div className="msg-actions">
                                <button type="button" disabled={exporting} onClick={inputSampleText}>
                                    Load marking-scheme sample
                                </button>
                                <button type="button" disabled={exporting} onClick={startBlankScheme}>
                                    Clear questions / answers
                                </button>
                            </div>
                        </details>
                    </div>
                </div>
                {status && <p className="msg-note">{status}</p>}

                <details className="msg-descriptor-details">
                <summary>Help with numbering, marks and languages</summary>
                <p className="msg-note">
                    Numbers, parts, subquestions and marks are shared.
                    Paper wording updates the matching language’s
                    marking-scheme wording, never the reverse.
                    English and Chinese source contents remain separate.
                    Switching languages does not delete either version.
                </p>

                <p className="msg-note">
                    Enter a number such as 2, a part such as a,
                    and a subquestion such as ii. Output automatically
                    adds the full stop and parentheses: 2., (a), (ii).
                    Leave repeated numbers or unused parts blank.
                    Enter marks once, such as 3; output formats
                    them for each language.
                </p>
                </details>

                <div className="msg-overview-scroll">
                    <table className="msg-overview-table">
                        <colgroup>
                            <col style={{ width: "42px" }} />
                            <col style={{ width: "75px" }} />
                            <col style={{ width: "75px" }} />
                            <col style={{ width: "88px" }} />
                            <col style={{ width: "110px" }} />
                            <col />
                            <col style={{ width: "148px" }} />
                        </colgroup>

                        <thead>
                            <tr>
                                <th scope="col">#</th>
                                <th scope="col">Number</th>
                                <th scope="col">Part</th>
                                <th scope="col">Subquestion</th>
                                <th scope="col">Total marks</th>
                                <th scope="col">Question text</th>
                                <th scope="col">Actions</th>
                            </tr>
                        </thead>

                        <tbody>
                            {blocks.map((block, index) => showDbqBlock(block) && (
                                <tr key={block.id} onFocus={event => {
                                    const language = event.target.lang === "zh-TW" ? "zh" : "en";
                                    if (activeTool === "questionPaper") {
                                        if (event.target.tagName === "TEXTAREA") setPaperLanguage(language);
                                        focusPaperItem(event.currentTarget, paperSectionId(block, paper), block.id);
                                    } else {
                                        if (event.target.tagName === "TEXTAREA") setPreviewLanguage(language);
                                        revealPreviewItem(event.currentTarget, block.id);
                                    }
                                }}>
                                    <td className="msg-row-number">
                                        {index + 1}
                                    </td>

                                    {[
                                        ["number", "number", "3"],
                                        ["part", "part", "a"],
                                        ["sub", "subquestion", "i"],
                                        ["marks", "total marks", "3"]
                                    ].map(([key, label, placeholder]) => (
                                        <td key={key}>
                                            <input
                                                aria-label={
                                                    `Question ${index + 1}: ${label}`
                                                }
                                                value={block[key]}
                                                placeholder={placeholder}
                                                onChange={event =>
                                                    updateBlock(block.id, {
                                                        [key]: event.target.value
                                                    })
                                                }
                                            />
                                        </td>
                                    ))}

                                    <td>
                                        {activeTool === "questionPaper" ? (
                                            <>
                                                <label className="msg-field msg-compact-field">
                                                    <span>Main question group</span>

                                                    <select
                                                        value={paperSectionId(block, paper)}
                                                        onChange={event => {
                                                            focusPaperItem(event.currentTarget, event.target.value, block.id);
                                                            updateBlock(block.id, {
                                                                paperSectionId:
                                                                    event.target.value
                                                            });
                                                        }}
                                                    >
                                                        {paper.sections.map(
                                                            (section, sectionIndex) => (
                                                                <option
                                                                    key={section.id}
                                                                    value={section.id}
                                                                >
                                                                    Group {sectionIndex + 1}
                                                                    {section.topic.trim()
                                                                        ? ` — ${section.topic}`
                                                                        : ""}
                                                                </option>
                                                            )
                                                        )}
                                                    </select>
                                                </label>

                                                {languages.map(language => {
                                                    const chinese = language === "zh";

                                                    const key = chinese
                                                        ? "paperQuestionZh"
                                                        : "paperQuestion";

                                                    return (
                                                        <label
                                                            key={language}
                                                            className="msg-overview-language-field"
                                                        >
                                                            <span>
                                                                {chinese
                                                                    ? "中文試卷題目"
                                                                    : "English question-paper wording"}
                                                            </span>

                                                            <textarea
                                                                id={
                                                                    `msg-paper-question-${block.id}-${language}`
                                                                }
                                                                aria-label={
                                                                    `Question ${index + 1}: ${languageLabel(language)
                                                                    } question-paper text`
                                                                }
                                                                lang={chinese ? "zh-TW" : "en"}
                                                                className={
                                                                    chinese
                                                                        ? "msg-chinese-input"
                                                                        : undefined
                                                                }
                                                                rows={3}
                                                                value={block[key] || ""}
                                                                placeholder={
                                                                    chinese
                                                                        ? "輸入中文試卷題目……"
                                                                        : "Enter question-paper wording…"
                                                                }
                                                                onChange={event =>
                                                                    updateBlock(block.id, {
                                                                        [key]: event.target.value
                                                                    })
                                                                }
                                                            />
                                                        </label>
                                                    );
                                                })}
                                            </>
                                        ) : (
                                            languages.map(language => {
                                                const key = language === "zh"
                                                    ? "questionZh"
                                                    : "question";

                                                return (
                                                    <label
                                                        key={language}
                                                        className="msg-overview-language-field"
                                                    >
                                                        <span>
                                                            {languageLabel(language)}
                                                            {" "}marking-scheme wording
                                                        </span>

                                                        <textarea
                                                            id={
                                                                `msg-question-${block.id}-${language}`
                                                            }
                                                            aria-label={
                                                                `Question ${index + 1}: ${languageLabel(language)
                                                                } marking-scheme question text`
                                                            }
                                                            lang={
                                                                language === "zh"
                                                                    ? "zh-TW"
                                                                    : "en"
                                                            }
                                                            className={
                                                                language === "zh"
                                                                    ? "msg-chinese-input"
                                                                    : undefined
                                                            }
                                                            rows={2}
                                                            value={block[key]}
                                                            placeholder={
                                                                language === "zh"
                                                                    ? "輸入中文題目……"
                                                                    : "Enter English question text…"
                                                            }
                                                            onChange={event =>
                                                                updateBlock(block.id, {
                                                                    [key]:
                                                                        event.target.value
                                                                })
                                                            }
                                                        />
                                                    </label>
                                                );
                                            })
                                        )}
                                    </td>

                                    <td>
                                        <div className="msg-row-actions">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    if (activeTool === "questionPaper") {
                                                        document
                                                            .getElementById("msg-paper-editor")
                                                            ?.scrollIntoView({
                                                                behavior: "smooth",
                                                                block: "start"
                                                            });

                                                        return;
                                                    }

                                                    goToAnswers(block.id);
                                                }}
                                            >
                                                {activeTool === "questionPaper"
                                                    ? "Edit sources"
                                                    : "Edit answers"}
                                            </button>

                                            {activeTool === "questionPaper" && (
                                                <button
                                                    type="button"
                                                    className="msg-jump-button"
                                                    onClick={() =>
                                                        goToStep("scheme", {
                                                            id: `msg-block-${block.id}`
                                                        })
                                                    }
                                                >
                                                    {blockHasAnswers(block) ? "✓ " : ""}
                                                    Marking scheme →
                                                </button>
                                            )}

                                            <div className="msg-inline-actions">
                                                <button
                                                    type="button"
                                                    aria-label={
                                                        `Move question ${index + 1} up`
                                                    }
                                                    disabled={visibleDbqSection ? !blocks.slice(0, index).some(showDbqBlock) : index === 0}
                                                    onClick={() =>
                                                        moveBlock(block.id, -1)
                                                    }
                                                >
                                                    ↑
                                                </button>

                                                <button
                                                    type="button"
                                                    aria-label={
                                                        `Move question ${index + 1} down`
                                                    }
                                                    disabled={
                                                        visibleDbqSection ? !blocks.slice(index + 1).some(showDbqBlock) : index === blocks.length - 1
                                                    }
                                                    onClick={() =>
                                                        moveBlock(block.id, 1)
                                                    }
                                                >
                                                    ↓
                                                </button>

                                                <button
                                                    type="button"
                                                    className="msg-danger"
                                                    onClick={() =>
                                                        removeBlock(block.id)
                                                    }
                                                >
                                                    Remove
                                                </button>
                                            </div>
                                        </div>
                                    </td>
                                </tr>
                            ))}

                            {!blocks.some(showDbqBlock) && (
                                <tr>
                                    <td colSpan={7} className="msg-empty">
                                        {visibleDbqSection ? "No questions in this set yet." : "No questions yet."} Click “Add question”.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>

                <div className="msg-overview-footer">
                    <button type="button" onClick={addBlock}>
                        + Add question
                    </button>

                    <span className="msg-note">
                        Automatic presets: 3 → source;
                        4 → source; 8 → eight-mark preset.
                    </span>
                </div>
            </section>

            {activeTool === "questionPaper" && (
                <div id="msg-paper-editor">
{!examMode && (
            <WorksheetSettings
              paper={paper}
              setPaper={setPaper}
              blocks={blocks}
            />
          )}

          <LanguageTabs
            id="msg-paper-source-language"
            languages={languages}
            value={paperLanguage}
            onChange={setPaperLanguage}
            label="Question-paper source language"
          />

                    <div
                        id="msg-paper-source-language-panel"
                        role={
                            languages.length > 1
                                ? "tabpanel"
                                : undefined
                        }
                        aria-labelledby={
                            languages.length > 1
                                ? `msg-paper-source-language-tab-${paperLanguage}`
                                : undefined
                        }
                    >
                        <section className="msg-panel" hidden={essayOnly}>
                            <div className="msg-actions">
                                <button
                                    type="button"
                                    disabled={exporting}
                                    onClick={() => {
                                        try {
                                            const updated = examMode
                                                ? prepareExamDbqs(getEditorDocument())
                                                : renumberDbqSources(getEditorDocument());

                                            setPaper(updated.paper);
                                            setBlocks(updated.blocks);
                                            setStatus(
                                                examMode
                                                    ? "Exam questions, sources and references renumbered. Review the preview before saving."
                                                    : "DBQ sources and references renumbered. Review the preview before saving."
                                            );
                                        } catch (error) {
                                            setStatus(error.message || "Could not renumber the DBQ sources.");
                                        }
                                    }}
                                >
                                    {examMode ? "Renumber exam questions and sources" : "Renumber DBQ sources"}
                                </button>
                            </div>

                            <p className="msg-note">
                                When entering a DBQ by hand, use the original letters
                                in the source labels and question wording first.
                                Then click this button to update them together.
                                Word downloads also apply this numbering automatically.
                            </p>
                        </section>

                        {!essayOnly && <QuestionPaper
                            key={`${editorRevision}:${examMode ? exam.setup : "practice"}`}
                            paper={paper}
                            setPaper={setPaper}
                            blocks={blocks}
                            updateBlock={updateBlock}
                            language={paperLanguage}
                            onFocusSection={focusPaperItem}
                            visibleSectionId={visibleDbqSection}
                            onAddSection={examMode ? id => {
                                dbqNavigation.select(id);
                                setBlocks(previous => [...previous, ...examQuestions(id)]);
                            } : undefined}
                            topicRequired={examMode}
                        />}
                    </div>

                    {examHasEssays && (
                        <section className="msg-panel" onFocus={event => {
                            setExamPageChoice("essays");
                            if (event.target.tagName === "TEXTAREA") {
                                setPaperLanguage(event.target.lang === "zh-TW" ? "zh" : "en");
                                const editor = event.currentTarget;
                                const id = event.target.dataset.essayId;
                                requestAnimationFrame(() => revealPreviewItem(editor, id));
                            }
                        }}>
                            <ExamSettings part="essays" exam={exam} setExam={setExam}
                                languageMode={languageMode} disabled={exporting} />
                        </section>
                    )}
                </div>
            )}

            {activeTool === "markingScheme" && (
                <>
                    <h2 className="msg-stage-title">
                        Descriptors and answers
                    </h2>

                    {blocks.some(showDbqBlock) && (
                        <nav className="msg-question-checklist" aria-label="Jump to a question's marking scheme">
                            {blocks.map((block, index) => {
                                if (!showDbqBlock(block)) return null;
                                const done = blockHasAnswers(block);

                                return (
                                    <button
                                        key={block.id}
                                        type="button"
                                        className={done ? "msg-check-done" : undefined}
                                        title={done ? "Answers entered" : "No answers yet"}
                                        onClick={() => goToAnswers(block.id)}
                                    >
                                        <span aria-hidden="true">{done ? "✓" : "○"}</span>
                                        {" "}{questionLabel(block, index)}
                                        <span className="msg-visually-hidden">
                                            {done ? " — answers entered" : " — no answers yet"}
                                        </span>
                                    </button>
                                );
                            })}
                        </nav>
                    )}

                    {blocks.map((block, index) => {
                        if (!showDbqBlock(block)) return null;
                        const selectedLanguage =
                            blockLanguages[block.id];

                        const language =
                            languages.includes(selectedLanguage)
                                ? selectedLanguage
                                : languages[0];

                        const chinese = language === "zh";

                        const questionText = chinese
                            ? block.questionZh
                            : block.question;

                        const descriptionKey = chinese
                            ? "descriptionZh"
                            : "description";

                        const headingKey = chinese
                            ? "headingZh"
                            : "heading";

                        const answerKey = chinese
                            ? "textZh"
                            : "text";

                        const cluesKey = chinese
                            ? "cluesZh"
                            : "clues";

                        const tabId = `msg-content-${block.id}`;
                        const hasExamples = showExamplesForBlock(block);

                        return (
                            <section
                                key={block.id}
                                id={`msg-block-${block.id}`}
                                className="msg-panel msg-question-block"
                                onFocus={event => {
                                    setPreviewLanguage(language);
                                    revealPreviewItem(event.currentTarget, block.id);
                                }}
                            >
                                <div className="msg-section-header">
                                    <h2>
                                        {questionLabel(block, index)}

                                        {block.marks.trim() && (
                                            <span className="msg-marks-badge">
                                                {block.marks}
                                            </span>
                                        )}
                                    </h2>

                                    <div className="msg-overview-buttons">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                goToOverview(block.id)
                                            }
                                        >
                                            Edit question above ↑
                                        </button>

                                        <button
                                            type="button"
                                            className="msg-jump-button"
                                            onClick={() =>
                                                goToStep("paper", {
                                                    id: "msg-overview",
                                                    focusId: `msg-paper-question-${block.id}-${languages[0]}`
                                                })
                                            }
                                        >
                                            ← Question paper
                                        </button>
                                    </div>
                                </div>

                                <div className="msg-shared-settings msg-compact-settings">
                                    <label className="msg-field">
                                        <span>Descriptor preset</span>

                                        <select
                                            value={block.presetMode}
                                            title="Changing the preset replaces descriptors in both languages."
                                            onChange={event =>
                                                changePreset(
                                                    block.id,
                                                    event.target.value
                                                )
                                            }
                                        >
                                            <option value="auto">
                                                Automatic — follow marks
                                            </option>

                                            {Object.entries(PRESETS).map(
                                                ([key, preset]) => (
                                                    <option key={key} value={key}>
                                                        {preset.label}
                                                    </option>
                                                )
                                            )}

                                            <option value="none">
                                                No descriptors
                                            </option>

                                            <option value="custom" disabled>
                                                Custom
                                            </option>
                                        </select>
                                    </label>

                                    <label
                                        className="msg-checkbox"
                                        title="Extend headings, answers and details into the empty marks column."
                                    >
                                        <input
                                            type="checkbox"
                                            checked={block.extendAnswers}
                                            onChange={event =>
                                                updateBlock(block.id, {
                                                    extendAnswers: event.target.checked
                                                })
                                            }
                                        />

                                        <span>Use full answer width</span>
                                    </label>

                                    <label className="msg-checkbox">
                                        <input
                                            type="checkbox"
                                            checked={hasExamples}
                                            onChange={event =>
                                                updateBlock(block.id, {
                                                    examplesMode: event.target.checked
                                                        ? "on"
                                                        : "off"
                                                })
                                            }
                                        />

                                        <span>“e.g.” / “例：”</span>
                                    </label>
                                </div>

                                <LanguageTabs
                                    id={tabId}
                                    languages={languages}
                                    value={language}
                                    onChange={nextLanguage => {
                                        setPreviewLanguage(nextLanguage);
                                        setBlockLanguages(previous => ({
                                            ...previous,
                                            [block.id]: nextLanguage
                                        }));
                                    }}
                                />

                                <div
                                    id={`${tabId}-panel`}
                                    role={
                                        languages.length > 1
                                            ? "tabpanel"
                                            : undefined
                                    }
                                    aria-labelledby={
                                        languages.length > 1
                                            ? `${tabId}-tab-${language}`
                                            : undefined
                                    }
                                >
                                    <p className="msg-content-language">
                                        Editing: {languageLabel(language)}
                                    </p>

                                    {questionText.trim() && (
                                        <p
                                            className={
                                                `msg-question-reference ${chinese ? "msg-chinese-content" : ""
                                                }`
                                            }
                                            lang={chinese ? "zh-TW" : "en"}
                                        >
                                            <RichText
                                                text={questionText}
                                                language={language}
                                            />
                                        </p>
                                    )}

                                    <details className="msg-descriptor-details">
                                        <summary>
                                            <span>
                                                {chinese
                                                    ? "等級描述 / Level descriptors"
                                                    : "Level descriptors"}
                                            </span>

                                            <span className="msg-descriptor-status">
                                                {descriptorSummary(block)}
                                            </span>
                                        </summary>

                                        <div className="msg-descriptor-body">
                                            <p className="msg-note">
                                                Level labels and maximum marks are
                                                shared. Descriptor wording is separate
                                                for each language. Maximum marks such
                                                as 3 or [max. 3] are automatically
                                                displayed as [最多3分] in Chinese.
                                            </p>

                                            {block.levels.map(level => (
                                                <div
                                                    key={level.id}
                                                    className="msg-level-row"
                                                >
                                                    <Field
                                                        label="Level — shared"
                                                        value={level.label}
                                                        placeholder="L1"
                                                        onChange={label =>
                                                            updateLevel(
                                                                block.id,
                                                                level.id,
                                                                { label }
                                                            )
                                                        }
                                                    />

                                                    <Field
                                                        label={
                                                            chinese ? "中文描述" : "English descriptor"
                                                        }
                                                        multiline
                                                        language={language}
                                                        value={level[descriptionKey]}
                                                        onChange={description =>
                                                            updateLevel(
                                                                block.id,
                                                                level.id,
                                                                {
                                                                    [descriptionKey]: description
                                                                }
                                                            )
                                                        }
                                                    />

                                                    <Field
                                                        label="Max. marks — shared"
                                                        value={level.marks}
                                                        placeholder="3"
                                                        onChange={marks =>
                                                            updateLevel(
                                                                block.id,
                                                                level.id,
                                                                { marks }
                                                            )
                                                        }
                                                    />

                                                    <button
                                                        type="button"
                                                        className="msg-danger"
                                                        onClick={() =>
                                                            removeLevel(
                                                                block.id,
                                                                level.id
                                                            )
                                                        }
                                                    >
                                                        Remove
                                                    </button>
                                                </div>
                                            ))}

                                            <button
                                                type="button"
                                                onClick={() =>
                                                    addLevel(block.id)
                                                }
                                            >
                                                + Add level to both languages
                                            </button>
                                        </div>
                                    </details>

                                    <div className="msg-answer-toolbar">
                                        <h3>
                                            {chinese ? "答案 / Answers" : "Answers"}
                                        </h3>

                                        <span className="msg-note">
                                            {languageLabel(language)} contents
                                        </span>
                                    </div>

                                    {block.answerGroups.map(
                                        (group, groupIndex) => (
                                            <div
                                                key={group.id}
                                                className="msg-answer-group"
                                            >
                                                <div className="msg-group-heading">
                                                    <Field
                                                        label={
                                                            chinese
                                                                ? `答案組 ${groupIndex + 1} 標題 — 可留空`
                                                                : `Answer group ${groupIndex + 1} heading — optional`
                                                        }
                                                        language={language}
                                                        value={group[headingKey]}
                                                        placeholder={
                                                            chinese ? "原因：" : "Reasons:"
                                                        }
                                                        onChange={heading =>
                                                            updateGroup(
                                                                block.id,
                                                                group.id,
                                                                { [headingKey]: heading }
                                                            )
                                                        }
                                                    />

                                                    <button
                                                        type="button"
                                                        className="msg-danger"
                                                        onClick={() =>
                                                            removeGroup(
                                                                block.id,
                                                                group.id
                                                            )
                                                        }
                                                    >
                                                        Remove group
                                                    </button>
                                                </div>

                                                {group.answers.map(
                                                    (answer, answerIndex) => (
                                                        <div
                                                            key={answer.id}
                                                            className="msg-answer-row"
                                                        >
                                                            <div className="msg-answer-index">
                                                                {answerIndex + 1}
                                                            </div>

                                                            <div className="msg-answer-fields">
                                                                <Field
                                                                    label={
                                                                        chinese ? "答案" : "Answer"
                                                                    }
                                                                    multiline
                                                                    language={language}
                                                                    value={answer[answerKey]}
                                                                    onChange={text =>
                                                                        updateAnswer(
                                                                            block.id,
                                                                            group.id,
                                                                            answer.id,
                                                                            { [answerKey]: text }
                                                                        )
                                                                    }
                                                                />

                                                                <Field
                                                                    label={
                                                                        chinese
                                                                            ? "線索 / 支持細節"
                                                                            : "Clues / supporting details"
                                                                    }
                                                                    multiline
                                                                    language={language}
                                                                    value={answer[cluesKey]}
                                                                    placeholder={
                                                                        chinese ? "可留空" : "Optional"
                                                                    }
                                                                    onChange={clues =>
                                                                        updateAnswer(
                                                                            block.id,
                                                                            group.id,
                                                                            answer.id,
                                                                            { [cluesKey]: clues }
                                                                        )
                                                                    }
                                                                />
                                                            </div>

                                                            <button
                                                                type="button"
                                                                className="msg-danger"
                                                                aria-label={
                                                                    `Remove answer ${answerIndex + 1}`
                                                                }
                                                                onClick={() =>
                                                                    removeAnswer(
                                                                        block.id,
                                                                        group.id,
                                                                        answer.id
                                                                    )
                                                                }
                                                            >
                                                                Remove
                                                            </button>
                                                        </div>
                                                    )
                                                )}

                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        addAnswer(block.id, group.id)
                                                    }
                                                >
                                                    + Add answer to both languages
                                                </button>
                                            </div>
                                        )
                                    )}

                                    <button
                                        type="button"
                                        onClick={() =>
                                            addGroup(block.id)
                                        }
                                    >
                                        + Add heading / answer group to both languages
                                    </button>
                                </div>
                            </section>
                        );
                    })}

                </>
            )}
            </div>
            {activeTool === "questionPaper" ? (
                <QuestionPaperPreview
                    key={`${editorRevision}:${examMode ? exam.setup : "practice"}`}
                    paper={paper} blocks={blocks} language={paperLanguage}
                    examPageChoice={visibleDbqSection && !["cover", "essays"].includes(examPageChoice)
                        ? `dbq-${visibleDbqSection}` : examPageChoice}
                    setExamPageChoice={id => {
                        if (visibleDbqSection && id.startsWith("dbq-")) dbqNavigation.select(id.slice(4));
                        else setExamPageChoice(id);
                    }}
                    examPreview={examMode ? { exam, essayOnly, hasEssays: examHasEssays, load: loadExamPreview } : null}
                />
            ) : (
                    <section className="msg-panel msg-live-preview">
                        <h2>Marking scheme preview</h2>

                        <p className="msg-note">
                            Each question uses its own layout.
                            The preview reflects the answer-width checkbox.
                            Language tabs change only the preview, not which
                            languages are exported.
                        </p>

                        <LanguageTabs
                            id="msg-preview-language"
                            languages={languages}
                            value={effectivePreviewLanguage}
                            onChange={setPreviewLanguage}
                            label="Preview language"
                        />

                        <div
                            id="msg-preview-language-panel"
                            role={
                                languages.length > 1
                                    ? "tabpanel"
                                    : undefined
                            }
                            aria-labelledby={
                                languages.length > 1
                                    ? `msg-preview-language-tab-${effectivePreviewLanguage}`
                                    : undefined
                            }
                        >
                            <div className="msg-preview-scroll">
                                <div className="msg-preview">
                                    {blocks.filter(showDbqBlock).map(block => (
                                        <PreviewBlock
                                            key={block.id}
                                            block={block}
                                            language={effectivePreviewLanguage}
                                        />
                                    ))}
                                </div>
                            </div>
                        </div>

                        <p className="msg-note">
                            Word output: A4 portrait, 12 pt, hidden table
                            borders. Chinese uses PMingLiU / 新細明體;
                            Latin letters and numbers use Times New Roman.
                            Browser and Word line wrapping may differ.
                            Enter both languages yourself; ordinary question
                            and answer text is not automatically translated.
                        </p>

                    </section>
            )}
            </div>}
            {examHasEssays && !onPage && (
                <div hidden={step !== "scheme"}>{essayMaker("editor")}</div>
            )}
            {(examMode || practiceQuestionType === "dbq") && (
                <section id="msg-downloads" className="msg-panel msg-download-panel" hidden={step !== "download"}>
                    <h2>Download Word documents</h2>
                    <ul className="msg-download-checklist" aria-label="Before you download">
                        {examMode && (
                            <li className={coverFilled === coverFields.length ? "msg-check-done" : undefined}>
                                <span aria-hidden="true">{coverFilled === coverFields.length ? "✓" : "○"}</span>
                                {" "}Exam cover: {coverFilled}/{coverFields.length} details filled
                                {coverFilled < coverFields.length && (
                                    <button type="button" className="msg-small-button" onClick={() => goToStep("cover")}>
                                        Go to exam cover
                                    </button>
                                )}
                            </li>
                        )}
                        {!essayOnly && (
                            <li className={blocks.length > 0 && answeredCount === blocks.length ? "msg-check-done" : undefined}>
                                <span aria-hidden="true">{blocks.length > 0 && answeredCount === blocks.length ? "✓" : "○"}</span>
                                {" "}DBQ marking scheme: {answeredCount}/{blocks.length} questions answered
                                {answeredCount < blocks.length && (
                                    <button type="button" className="msg-small-button" onClick={() => goToStep("scheme")}>
                                        Go to marking scheme
                                    </button>
                                )}
                            </li>
                        )}
                        {examHasEssays && (
                            <li>
                                <span aria-hidden="true">•</span>
                                {" "}{plural(essayCount, "essay question")}
                                <button type="button" className="msg-small-button" onClick={() => goToStep("scheme")}>
                                    Check essay marking schemes
                                </button>
                            </li>
                        )}
                    </ul>
                    <p className="msg-note">
                        {examHasEssays
                            ? "The exam marking scheme includes all essays and any DBQs in this setup."
                            : "Download the question paper or marking scheme in your selected language(s)."}
                    </p>
                    <div className="msg-actions">
                        <button type="button" className="msg-primary" disabled={wordDownloadDisabled}
                            onClick={() => exportWord("scheme")}>
                            {examMode ? "Download exam marking scheme" : "Download marking scheme"}
                        </button>
                        <button type="button" disabled={wordDownloadDisabled} onClick={() => exportWord("paper")}>
                            {examMode ? "Download exam question paper" : "Download question paper"}
                        </button>
                        {!examMode && (
                            <button type="button" disabled={exporting || !blocks.length} onClick={exportCombined}>
                                Download paper + marking scheme
                            </button>
                        )}
                    </div>
                    <p role="status" className="msg-note">{status}</p>
                    <p className="msg-warning">
                        Changes are not saved automatically. Use Save document to save the whole draft.
                        Word downloads do not update a save slot.
                    </p>
                </section>
            )}

            <nav className="msg-step-footer" aria-label="Previous or next step">
                {stepIndex > 0 ? (
                    <button type="button" onClick={() => goToStep(stepIds[stepIndex - 1])}>
                        ← Back: {STEP_INFO[stepIds[stepIndex - 1]].title}
                    </button>
                ) : <span />}
                {stepIndex < stepIds.length - 1 && (
                    <button type="button" className="msg-primary" onClick={() => goToStep(stepIds[stepIndex + 1])}>
                        Next: {STEP_INFO[stepIds[stepIndex + 1]].title} →
                    </button>
                )}
            </nav>
            </>}
        </main>
    );
}