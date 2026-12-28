import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { Check, ChevronLeft, ChevronRight, Eye, Plus, Trash2, X } from 'lucide-react';

import { useAuth } from './main.jsx';
import { convertBatchWord } from './convertBatchWord.js';
import PoeImportPanel, { BATCH_PROMPT } from './PoeImportPanel.jsx';
import { TagPicker } from './ArchiveTagFields.jsx';
import { asArray, collectArchiveTags, useArchiveTiers } from './archiveTags.js';
import {
    mergeMissingTranslation,
    parseTranslationJson
} from './archiveTranslationMerge.js';
import {
    loadDesignatedBatch,
    newDesignatedBatch,
    newDesignatedBatchQuestion,
    parseDesignatedBatchJson,
    saveDesignatedBatch
} from './designatedArchiveFiles.js';
import {
    TITLE_HINTS,
    previewRecordTitles,
    suggestArchiveTitle
} from './designatedStatus.js';

const DBQ = 'Paper 1 (DBQ)';
const ESSAY = 'Paper 2 (Essay)';

const ORIGINS = [
    'DSE Pastpaper',
    'CE/AL',
    'Internal School Exam',
    'Mock Examination',
    'Quiz',
    'Exercise'
];

const LANGUAGES = [
    ['en', 'English'],
    ['zh', '中文']
];

const STEPS = {
    new: [
        ['files', 'Upload files'],
        ['autofill', 'Auto-fill'],
        ['basics', 'Basic information'],
        ['questions', 'Questions & pages'],
        ['types', 'Topic & question types'],
        ['review', 'Review & upload']
    ],
    translation: [
        ['files', 'Upload files'],
        ['autofill', 'Auto-fill'],
        ['questions', 'Wording & question types'],
        ['review', 'Review & save']
    ]
};

const PAGE_PATTERN =
    /^[1-9]\d*(?:\s*-\s*[1-9]\d*)?(?:\s*,\s*[1-9]\d*(?:\s*-\s*[1-9]\d*)?)*$/;

const input =
    'mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm font-normal';

const secondary =
    'inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white ' +
    'px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40';

const primary =
    'inline-flex items-center gap-1 rounded-lg bg-blue-700 px-4 py-2 text-sm ' +
    'font-bold text-white hover:bg-blue-800 disabled:opacity-40';

const languageLabel = language => language === 'zh' ? '中文' : 'English';
const suffixOf = language => language === 'zh' ? 'Chi' : '';
const wordingField = language => language === 'zh' ? 'contentChi' : 'content';

function pageProblem(value, source, description) {
    const text = String(value || '').trim().replace(/[–—]/g, '-').replace(/，/g, ',');

    if (!text) return '';
    if (!source?.pdf) return `${description}: upload its file first.`;
    if (!PAGE_PATTERN.test(text)) {
        return `${description}: use pages such as "2", "2-4" or "2, 5-6".`;
    }

    const count = source.pdf.getPageCount();

    for (const part of text.split(',')) {
        const [start, end = start] = part.trim().split('-').map(Number);

        if (start < 1 || end < start || end > count) {
            return `${description}: "${part.trim()}" is outside its ${count}-page file.`;
        }
    }

    return '';
}

function StepBar({ steps, current, reached, onSelect, disabled }) {
    return (
        <ol className="flex flex-wrap gap-1.5">
            {steps.map(([key, label], index) => {
                const done = index < current;
                const active = index === current;

                return (
                    <li key={key}>
                        <button
                            type="button"
                            disabled={disabled || index > reached}
                            onClick={() => onSelect(index)}
                            className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${active
                                ? 'border-blue-600 bg-blue-600 text-white'
                                : done
                                    ? 'border-green-300 bg-green-50 text-green-800'
                                    : 'border-slate-200 bg-white text-slate-500'
                                } disabled:cursor-not-allowed`}
                        >
                            <span className={`flex h-4 w-4 items-center justify-center rounded-full text-[10px] ${active ? 'bg-white text-blue-700' : done ? 'bg-green-600 text-white' : 'bg-slate-200'}`}>
                                {done ? <Check size={10} /> : index + 1}
                            </span>
                            {label}
                        </button>
                    </li>
                );
            })}
        </ol>
    );
}

function Problems({ items }) {
    if (!items.length) return null;

    return (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <p className="font-bold">Before continuing:</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {items.slice(0, 12).map(item => <li key={item}>{item}</li>)}
                {items.length > 12 && <li>…and {items.length - 12} more.</li>}
            </ul>
        </div>
    );
}

function Choice({ selected, onClick, title, description, disabled }) {
    return (
        <button
            type="button"
            disabled={disabled}
            onClick={onClick}
            aria-pressed={selected}
            className={`flex-1 rounded-xl border-2 p-3 text-left ${selected
                ? 'border-blue-600 bg-blue-50'
                : 'border-slate-200 bg-white hover:border-slate-300'
                } disabled:opacity-50`}
        >
            <span className="flex items-center gap-2 text-sm font-bold text-slate-800">
                <span className={`flex h-4 w-4 items-center justify-center rounded-full border ${selected ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300'}`}>
                    {selected && <Check size={10} />}
                </span>
                {title}
            </span>
            {description && (
                <span className="mt-1 block pl-6 text-xs text-slate-500">{description}</span>
            )}
        </button>
    );
}

// Step-by-step document upload.
//   mode "new":         upload a new question-set document to the archive.
//   mode "translation": add one language to an existing archive document.
// onSaved(savedArchives) may link the document and return a status message.
export default function DocumentWizard({
    mode = 'new',
    archives = [],
    archiveId = '',
    language = '',
    languages = [],
    initialTitle = '',
    category = 'Assignments',
    heading = '',
    target = '',
    onClose,
    onSaved
}) {
    const { user, impersonatedEmail } = useAuth();
    const tiers = useArchiveTiers();
    const translating = mode === 'translation';
    const steps = STEPS[translating ? 'translation' : 'new'];

    const [step, setStep] = useState(0);
    const [reached, setReached] = useState(0);
    const [draft, setForm] = useState(null);
    const [selected, setSelected] = useState(() => {
        if (translating) return [language];
        const preferred = languages.filter(value => ['en', 'zh'].includes(value));
        return preferred.length ? [...new Set(preferred)] : ['en'];
    });
    const [layout, setLayout] = useState('combined');
    const [sources, setSources] = useState({});
    const [json, setJson] = useState('');
    const [filled, setFilled] = useState('');
    const [titleTouched, setTitleTouched] = useState(false);
    const [busy, setBusy] = useState(false);
    const [poeBusy, setPoeBusy] = useState(false);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [saved, setSaved] = useState(null);
    const [result, setResult] = useState('');
    const [linkIndex, setLinkIndex] = useState(0);

    const originals = useRef([]);
    const urls = useRef(new Set());
    const lock = useRef(false);

    const allowed = Boolean(
        user?.isAuthorized &&
        user?.isAdmin &&
        !user?.isImpersonating &&
        !impersonatedEmail
    );

    const locked = busy || poeBusy || Boolean(saved);

    useEffect(() => {
        let cancelled = false;

        const start = async () => {
            try {
                if (translating) {
                    const loaded = await loadDesignatedBatch(archiveId);
                    if (cancelled) return;
                    originals.current = loaded.originals;
                    setForm(loaded.form);
                } else {
                    setForm(newDesignatedBatch({ title: initialTitle, category }));
                }
            } catch (failure) {
                if (!cancelled) setError(failure.message || 'Could not open the document.');
            }
        };

        start();

        return () => {
            cancelled = true;
        };
    }, [translating, archiveId, initialTitle, category]);

    useEffect(() => {
        const previous = document.body.style.overflow;
        const created = urls.current;
        document.body.style.overflow = 'hidden';

        return () => {
            document.body.style.overflow = previous;
            created.forEach(url => URL.revokeObjectURL(url));
            created.clear();
        };
    }, []);

    const tierName = tiers.find(tier => tier.id === draft?.tier)?.name || '';

    const suggestedTitle = draft
        ? ['Quiz', 'Exercise'].includes(draft.origin)
            ? initialTitle
            : suggestArchiveTitle({ origin: draft.origin, year: draft.year, tierName })
        : '';

    // The name follows the origin/year/tier format until it is edited.
    const form = draft && !translating && !titleTouched && suggestedTitle
        ? { ...draft, title: suggestedTitle }
        : draft;

    const tagOptions = useMemo(
        () => collectArchiveTags([...archives, ...(draft?.questions || [])]),
        [archives, draft]
    );

    const setField = (field, value) =>
        setForm(previous => ({ ...previous, [field]: value }));

    const updateQuestion = (index, update) =>
        setForm(previous => ({
            ...previous,
            questions: previous.questions.map((question, position) =>
                position === index ? { ...question, ...update } : question
            )
        }));

    const updateSub = (questionIndex, subIndex, update) =>
        setForm(previous => ({
            ...previous,
            questions: previous.questions.map((question, position) =>
                position !== questionIndex ? question : {
                    ...question,
                    subQuestions: question.subQuestions.map((sub, index) =>
                        index === subIndex ? { ...sub, ...update } : sub
                    )
                }
            )
        }));

    const answerRole = value => layout === 'separate' ? `answer_${value}` : '';

    const selectFile = async (role, original) => {
        if (!original || lock.current) return;

        lock.current = true;
        setBusy(true);
        setError('');
        setMessage('Reading the file…');

        try {
            if (!/\.(pdf|docx)$/i.test(original.name)) {
                throw new Error('Select a PDF or Word (.docx) file.');
            }

            const file = /\.docx$/i.test(original.name)
                ? await convertBatchWord(original)
                : original;

            const pdf = await PDFDocument.load(await file.arrayBuffer());
            const url = URL.createObjectURL(file);

            urls.current.add(url);

            setSources(previous => {
                const old = previous[role];

                if (old?.url) {
                    URL.revokeObjectURL(old.url);
                    urls.current.delete(old.url);
                }

                return { ...previous, [role]: { file, pdf, url } };
            });

            // A changed file invalidates any earlier auto-fill draft.
            setJson('');
            setMessage(`${file.name}: ${pdf.getPageCount()} pages.`);
        } catch (failure) {
            setError('The file could not be read.\n\n' + (failure.message || ''));
        } finally {
            lock.current = false;
            setBusy(false);
        }
    };

    const removeFile = role =>
        setSources(previous => {
            const next = { ...previous };
            if (next[role]?.url) {
                URL.revokeObjectURL(next[role].url);
                urls.current.delete(next[role].url);
            }
            delete next[role];
            return next;
        });

    // Only files that belong to the chosen languages and layout are used.
    const activeSources = useMemo(() => {
        const active = {};

        selected.forEach(value => {
            if (sources[`question_${value}`]) {
                active[`question_${value}`] = sources[`question_${value}`];
            }

            const answer = answerRole(value);
            if (answer && sources[answer]) active[answer] = sources[answer];
        });

        return active;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [sources, selected, layout]);

    // Answers come from the answer file when one was uploaded, otherwise
    // from the combined question-answer file.
    const normalisedForm = () => ({
        ...form,
        questions: form.questions.map(question => {
            const next = { ...question };

            LANGUAGES.forEach(([value]) => {
                const suffix = suffixOf(value);
                const field = `ansSource${suffix}`;

                if (!activeSources[`answer_${value}`]) {
                    next[field] = 'main';
                } else if (!['main', 'answer'].includes(next[field])) {
                    next[field] = 'answer';
                }
            });

            return next;
        })
    });

    const savedAttachment = (question, value) =>
        Boolean(question[`fileUrl${suffixOf(value)}`]);

    const problems = useMemo(() => {
        if (!form) return [];

        const key = steps[step]?.[0];
        const list = [];

        if (key === 'files') {
            if (!selected.length) list.push('Choose at least one language.');

            selected.forEach(value => {
                const needed = !translating ||
                    form.questions.some(question =>
                        question.paperType === DBQ && !savedAttachment(question, value)
                    );

                if (needed && !activeSources[`question_${value}`]) {
                    list.push(`Upload the ${languageLabel(value)} ${layout === 'combined' ? 'question-and-answer' : 'question'} file.`);
                }
            });
        }

        if (key === 'basics') {
            if (!form.origin) list.push('Choose the origin.');
            if (!/^\d{4}$/.test(String(form.year || ''))) list.push('Enter a four-digit year.');
            if (!String(form.title || '').trim()) list.push('Enter the document name.');
            if (/[[\]]/.test(form.title || '')) list.push('Replace the [bracketed] parts of the name.');
            if (!form.tier) list.push('Choose the document tier.');
        }

        if (key === 'questions') {
            if (!form.questions.length) list.push('Keep at least one question set.');

            form.questions.forEach((question, index) => {
                const name = question.paperType === ESSAY
                    ? 'Essay set'
                    : `DBQ ${question.questionNumber || index + 1}`;

                const languagesHere = translating ? [language] : selected;

                languagesHere.forEach(value => {
                    const suffix = suffixOf(value);
                    const main = activeSources[`question_${value}`];
                    const answer = activeSources[`answer_${value}`] || main;

                    const pages = question[`pagesStr${suffix}`];
                    const problem = pageProblem(pages, main, `${name} ${languageLabel(value)} question pages`) ||
                        pageProblem(question[`ansPagesStr${suffix}`], answer, `${name} ${languageLabel(value)} answer pages`);

                    if (problem) list.push(problem);

                    if (
                        question.paperType === DBQ &&
                        !savedAttachment(question, value) &&
                        !String(pages || '').trim()
                    ) {
                        list.push(`${name}: enter the ${languageLabel(value)} question pages.`);
                    }
                });

                const labels = new Set();

                question.subQuestions.forEach(sub => {
                    const label = String(sub.label || '').trim().toLowerCase();

                    if (!label) list.push(`${name}: every part needs a label.`);
                    else if (labels.has(label)) list.push(`${name}: label "${sub.label}" is repeated.`);
                    labels.add(label);

                    languagesHere.forEach(value => {
                        if (!String(sub[wordingField(value)] || '').trim()) {
                            list.push(`${name} (${sub.label || '?'}): enter the ${languageLabel(value)} wording.`);
                        }
                    });

                    if (
                        question.paperType === DBQ &&
                        String(sub.marks ?? '') !== '' &&
                        !/^\d+(?:\.\d+)?$/.test(String(sub.marks))
                    ) {
                        list.push(`${name} (${sub.label}): marks must be a number.`);
                    }
                });
            });
        }

        if (key === 'types') {
            form.questions.forEach((question, index) => {
                const name = question.paperType === ESSAY
                    ? 'Essay set'
                    : `DBQ ${question.questionNumber || index + 1}`;

                if (question.paperType === DBQ && !asArray(question.topic).length) {
                    list.push(`${name}: choose a topic.`);
                }

                question.subQuestions.forEach(sub => {
                    if (!asArray(sub.questionType).length) {
                        list.push(`${name} (${sub.label}): choose a question type.`);
                    }

                    if (question.paperType === ESSAY && !asArray(sub.topic).length) {
                        list.push(`${name} (${sub.label}): choose a topic.`);
                    }
                });
            });
        }

        return list;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [form, step, selected, layout, activeSources, translating, language]);

    const go = index => {
        setError('');
        setMessage('');
        setStep(index);
        setReached(previous => Math.max(previous, index));
    };

    const close = () => {
        if (busy || poeBusy) return;

        if (
            !saved &&
            (Object.keys(sources).length || step > 0) &&
            !window.confirm('Close the wizard? Nothing has been uploaded yet; your entries will be lost.')
        ) return;

        onClose();
    };

    const applyAutoFill = () => {
        setError('');

        try {
            if (translating) {
                const rows = parseTranslationJson(json);
                const merged = mergeMissingTranslation({
                    form,
                    rows,
                    language,
                    sources: activeSources
                });

                setForm(merged.form);
                setFilled(`${merged.filledFields} ${languageLabel(language)} field(s) filled.`);
                setMessage(
                    merged.filledFields
                        ? `Filled ${merged.filledFields} empty ${languageLabel(language)} field(s). Check them in the next step.`
                        : 'Nothing new to fill: every field already had wording.'
                );
                return;
            }

            const parsed = parseDesignatedBatchJson(json);

            setForm(previous => ({
                ...previous,
                origin: ORIGINS.includes(parsed.origin) && !previous.origin
                    ? parsed.origin
                    : previous.origin,
                questions: parsed.questions,
                aiSourceFiles: Object.fromEntries(
                    Object.entries(activeSources).map(([role, source]) => [role, source.file])
                )
            }));

            const parts = parsed.questions.reduce(
                (sum, question) => sum + question.subQuestions.length,
                0
            );

            setFilled(`${parsed.questions.length} question set(s), ${parts} part(s).`);
            setMessage(
                `Filled ${parsed.questions.length} question set(s) with ${parts} part(s). ` +
                'You will check everything in the next steps.' +
                (parsed.warnings.length ? '\n\nAI notes:\n' + parsed.warnings.join('\n') : '')
            );
        } catch (failure) {
            setError('Auto-fill stopped; nothing was changed.\n\n' + (failure.message || ''));
        }
    };

    const save = async () => {
        if (!allowed || locked || lock.current) return;

        lock.current = true;
        setBusy(true);
        setError('');
        setMessage('Uploading. Keep this window open…');

        let stored = null;

        try {
            stored = await saveDesignatedBatch({
                form: normalisedForm(),
                originals: originals.current,
                sources: activeSources,
                email: user.email
            });

            if (!stored) {
                setMessage('Upload cancelled. Nothing was saved.');
                return;
            }

            setSaved(stored);
            window.dispatchEvent(new CustomEvent('designated-pdf-uploaded', {
                detail: { archives: stored }
            }));

            setMessage('Document saved. Finishing…');
            const note = await onSaved?.(stored, {
                linkIndex: Math.min(linkIndex, stored.length - 1)
            });
            setResult(note || 'Done.');
            setMessage('');
        } catch (failure) {
            setMessage('');
            setError(
                (stored
                    ? 'The document was saved, but the next step failed:\n\n'
                    : 'Upload failed. Nothing new was linked.\n\n') +
                (failure.message || 'Unknown error.') +
                (stored ? '' : '\n\nIf the connection dropped, check the archive before uploading again.')
            );
        } finally {
            lock.current = false;
            setBusy(false);
        }
    };

    const key = steps[step]?.[0];
    const last = step === steps.length - 1;

    const fileSlot = (role, label, help) => {
        const source = sources[role];

        return (
            <div className="rounded-lg border border-slate-200 bg-white p-3">
                <p className="text-sm font-bold text-slate-700">{label}</p>
                {help && <p className="text-xs text-slate-500">{help}</p>}

                {source ? (
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded bg-green-50 px-2 py-1 font-bold text-green-800">
                            ✓ {source.file.name} · {source.pdf.getPageCount()} pages
                        </span>
                        <a href={source.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-blue-700 underline">
                            <Eye size={12} /> Preview
                        </a>
                        <button type="button" disabled={locked} onClick={() => removeFile(role)} className="text-red-700 underline disabled:opacity-40">
                            Remove
                        </button>
                    </div>
                ) : (
                    <input
                        type="file"
                        accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                        disabled={locked}
                        onChange={event => {
                            const file = event.target.files?.[0];
                            event.target.value = '';
                            selectFile(role, file);
                        }}
                        className="mt-2 block w-full text-xs"
                    />
                )}
            </div>
        );
    };

    const pageInputs = (question, questionIndex, value) => {
        const suffix = suffixOf(value);
        const main = activeSources[`question_${value}`];
        const separate = Boolean(activeSources[`answer_${value}`]);

        if (savedAttachment(question, value) && translating) {
            return (
                <p className="text-xs text-green-800">
                    {languageLabel(value)} question PDF already saved.
                </p>
            );
        }

        return (
            <div className="grid gap-2 sm:grid-cols-2">
                <label className="text-xs font-bold text-slate-600">
                    {languageLabel(value)} question pages
                    {question.paperType === ESSAY && ' (optional)'}
                    <span className="flex gap-1">
                        <input
                            value={question[`pagesStr${suffix}`] || ''}
                            placeholder="e.g. 2-4"
                            onChange={event => updateQuestion(questionIndex, {
                                [`pagesStr${suffix}`]: event.target.value
                            })}
                            className={input}
                        />
                        {main && (
                            <button
                                type="button"
                                title="Use every page of the file"
                                className="mt-1 shrink-0 rounded-lg border px-2 text-[11px]"
                                onClick={() => updateQuestion(questionIndex, {
                                    [`pagesStr${suffix}`]: `1-${main.pdf.getPageCount()}`
                                })}
                            >
                                All pages
                            </button>
                        )}
                    </span>
                </label>

                <label className="text-xs font-bold text-slate-600">
                    {languageLabel(value)} answer pages (optional)
                    <input
                        value={question[`ansPagesStr${suffix}`] || ''}
                        placeholder={separate ? 'Pages in the answer file' : 'Pages in the same file'}
                        onChange={event => updateQuestion(questionIndex, {
                            [`ansPagesStr${suffix}`]: event.target.value,
                            ...(separate ? {} : { [`ansSource${suffix}`]: 'main' })
                        })}
                        className={input}
                    />
                </label>
            </div>
        );
    };

    const questionName = (question, index) => question.paperType === ESSAY
        ? 'Essay questions'
        : `DBQ question ${question.questionNumber || index + 1}`;

    const renderStep = () => {
        if (!form) {
            return <p className="text-sm text-slate-500">{error ? '' : 'Loading…'}</p>;
        }

        if (key === 'files') {
            return (
                <div className="space-y-5">
                    {translating ? (
                        <p className="rounded-lg bg-indigo-50 p-3 text-sm text-indigo-950">
                            You are adding the <strong>{languageLabel(language)}</strong> version of
                            {' '}<strong>{form.title}</strong>. Its name, tier and topics stay as they are.
                        </p>
                    ) : (
                        <section>
                            <h3 className="text-sm font-bold text-slate-800">1. Which language(s) are you uploading?</h3>
                            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                                {LANGUAGES.map(([value, label]) => (
                                    <Choice
                                        key={value}
                                        selected={selected.includes(value)}
                                        disabled={locked}
                                        title={label}
                                        onClick={() => setSelected(previous =>
                                            previous.includes(value)
                                                ? previous.filter(item => item !== value)
                                                : [...previous, value]
                                        )}
                                    />
                                ))}
                            </div>
                            <p className="mt-1 text-xs text-slate-500">
                                Only one language? That is fine: the other admin can add the translation later.
                            </p>
                        </section>
                    )}

                    <section>
                        <h3 className="text-sm font-bold text-slate-800">
                            {translating ? '1.' : '2.'} How are the files organised?
                        </h3>
                        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                            <Choice
                                selected={layout === 'combined'}
                                disabled={locked}
                                onClick={() => setLayout('combined')}
                                title="One file"
                                description="Questions and answers are in the same file (or there are no answers)."
                            />
                            <Choice
                                selected={layout === 'separate'}
                                disabled={locked}
                                onClick={() => setLayout('separate')}
                                title="Two files"
                                description="A question file and a separate answer file."
                            />
                        </div>
                    </section>

                    <section className="space-y-2">
                        <h3 className="text-sm font-bold text-slate-800">
                            {translating ? '2.' : '3.'} Choose the files (PDF or Word)
                        </h3>
                        {selected.map(value => (
                            <div key={value} className="grid gap-2 md:grid-cols-2">
                                {fileSlot(
                                    `question_${value}`,
                                    layout === 'combined'
                                        ? `${languageLabel(value)} question-and-answer file`
                                        : `${languageLabel(value)} question file`
                                )}
                                {layout === 'separate' && fileSlot(
                                    `answer_${value}`,
                                    `${languageLabel(value)} answer file`,
                                    'Optional'
                                )}
                            </div>
                        ))}
                    </section>
                </div>
            );
        }

        if (key === 'autofill') {
            const entries = Object.entries(activeSources).map(([role, source]) => ({
                role,
                label: role.replace('_', ' ').replace('question', 'Question file').replace('answer', 'Answer file'),
                file: source.file
            }));

            return (
                <div className="space-y-4">
                    <p className="text-sm text-slate-700">
                        Let the AI read your file{entries.length === 1 ? '' : 's'} and fill in
                        {translating
                            ? ` the ${languageLabel(language)} wording and page numbers.`
                            : ' the questions, wording, marks and page numbers.'}
                        {' '}You will check everything afterwards. You can also skip this and type it yourself.
                    </p>

                    {filled && (
                        <p className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm font-bold text-green-800">
                            ✓ Auto-filled: {filled}
                        </p>
                    )}

                    <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-3">
                        <h3 className="mb-2 text-sm font-bold text-indigo-950">Option A — Grok reads the files</h3>
                        <PoeImportPanel
                            mode="batch"
                            entries={entries}
                            disabled={locked && !poeBusy}
                            onBusyChange={setPoeBusy}
                            onInvalidate={() => setJson('')}
                            onDraft={draft => {
                                setJson(draft.text);
                                setMessage('Grok finished. Click “Fill the form” below.');
                            }}
                        />
                    </div>

                    <details className="rounded-xl border border-slate-200 bg-white p-3">
                        <summary className="cursor-pointer text-sm font-bold text-slate-700">
                            Option B — use another AI and paste its answer
                        </summary>
                        <div className="mt-2 space-y-2">
                            {!translating && (
                                <button
                                    type="button"
                                    className={secondary}
                                    onClick={async () => {
                                        try {
                                            await navigator.clipboard.writeText(BATCH_PROMPT);
                                            setMessage('Prompt copied. Give it and your files to the AI, then paste its reply below.');
                                        } catch {
                                            setError('Clipboard access was blocked.');
                                        }
                                    }}
                                >
                                    Copy AI prompt
                                </button>
                            )}
                            <textarea
                                rows={6}
                                value={json}
                                disabled={locked}
                                onChange={event => setJson(event.target.value)}
                                placeholder="Paste the AI's JSON reply here."
                                className="w-full rounded-lg border p-2 font-mono text-xs"
                            />
                        </div>
                    </details>

                    <div className="flex flex-wrap gap-2">
                        <button
                            type="button"
                            disabled={locked || !json.trim()}
                            onClick={applyAutoFill}
                            className={primary}
                        >
                            Fill the form
                        </button>
                        <span className="self-center text-xs text-slate-500">
                            Or click Next to fill everything in yourself.
                        </span>
                    </div>
                </div>
            );
        }

        if (key === 'basics') {
            return (
                <div className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <label className="text-sm font-bold text-slate-700">
                            1. Origin
                            <select
                                value={form.origin}
                                onChange={event => setField('origin', event.target.value)}
                                className={input}
                            >
                                <option value="">Choose…</option>
                                {ORIGINS.map(value => <option key={value}>{value}</option>)}
                            </select>
                        </label>

                        <label className="text-sm font-bold text-slate-700">
                            2. Year
                            <input
                                inputMode="numeric"
                                maxLength={4}
                                value={form.year}
                                onChange={event => setField('year', event.target.value.replace(/\D/g, ''))}
                                className={input}
                            />
                        </label>
                    </div>

                    <label className="block text-sm font-bold text-slate-700">
                        3. Document name
                        <input
                            value={form.title}
                            maxLength={160}
                            placeholder={suggestArchiveTitle({ origin: form.origin, year: form.year, tierName }) || 'Document name'}
                            onChange={event => {
                                setTitleTouched(true);
                                setField('title', event.target.value);
                            }}
                            className={input}
                        />
                        <span className="mt-1 block text-xs font-normal text-slate-500">
                            Format: {TITLE_HINTS[form.origin] || 'choose the origin first.'}
                            {form.origin === 'Internal School Exam' && ' The assessment part follows the tier below.'}
                        </span>
                        {titleTouched && suggestedTitle && form.title !== suggestedTitle && (
                            <button
                                type="button"
                                className="mt-1 text-xs font-bold text-blue-700 underline"
                                onClick={() => {
                                    setTitleTouched(false);
                                    setField('title', suggestedTitle);
                                }}
                            >
                                Use “{suggestedTitle}”
                            </button>
                        )}
                    </label>

                    <label className="block text-sm font-bold text-slate-700">
                        4. Document tier
                        <select
                            value={form.tier || ''}
                            onChange={event => setField('tier', event.target.value)}
                            className={`${input} ${form.tier ? '' : 'border-amber-400'}`}
                        >
                            <option value="" disabled>Choose…</option>
                            {tiers.map(tier => <option key={tier.id} value={tier.id}>{tier.name}</option>)}
                        </select>
                        <span className="mt-1 block text-xs font-normal text-slate-500">
                            Decides which students can see this document in the archive.
                        </span>
                    </label>
                </div>
            );
        }

        if (key === 'questions') {
            const languagesHere = translating ? [language] : selected;

            return (
                <div className="space-y-4">
                    <p className="text-sm text-slate-600">
                        {translating
                            ? `Check the ${languageLabel(language)} wording of every part. The other language is shown for reference. Adjust question types if this version differs.`
                            : 'Check each question set. Page numbers count from page 1 of each file, including covers.'}
                    </p>

                    {form.questions.map((question, questionIndex) => (
                        <fieldset key={question.id} disabled={locked} className="space-y-3 rounded-xl border-2 border-slate-200 bg-white p-3">
                            <div className="flex flex-wrap items-center gap-2">
                                <h3 className="mr-auto text-sm font-bold text-slate-800">
                                    {questionName(question, questionIndex)}
                                </h3>

                                {!translating && (
                                    <>
                                        <select
                                            value={question.paperType}
                                            onChange={event => updateQuestion(questionIndex, {
                                                paperType: event.target.value,
                                                ...(event.target.value === ESSAY
                                                    ? { topic: [], questionNumber: '' }
                                                    : {})
                                            })}
                                            className="rounded-lg border p-1.5 text-xs"
                                        >
                                            <option value={DBQ}>DBQ (Paper 1)</option>
                                            <option value={ESSAY}>Essay (Paper 2)</option>
                                        </select>

                                        {question.paperType === DBQ && (
                                            <label className="text-xs">
                                                Q no.{' '}
                                                <input
                                                    value={question.questionNumber || ''}
                                                    placeholder={String(questionIndex + 1)}
                                                    onChange={event => updateQuestion(questionIndex, {
                                                        questionNumber: event.target.value.replace(/\D/g, '')
                                                    })}
                                                    className="w-14 rounded-lg border p-1.5"
                                                />
                                            </label>
                                        )}

                                        {form.questions.length > 1 && (
                                            <button
                                                type="button"
                                                title="Remove this question set"
                                                className="text-red-700"
                                                onClick={() => setForm(previous => ({
                                                    ...previous,
                                                    questions: previous.questions.filter((_, index) => index !== questionIndex)
                                                }))}
                                            >
                                                <Trash2 size={15} />
                                            </button>
                                        )}
                                    </>
                                )}
                            </div>

                            <div className="space-y-2 rounded-lg bg-slate-50 p-2">
                                {languagesHere.map(value => (
                                    <div key={value}>{pageInputs(question, questionIndex, value)}</div>
                                ))}
                            </div>

                            {question.subQuestions.map((sub, subIndex) => (
                                <div key={sub.id} className="space-y-2 rounded-lg border border-slate-200 p-2">
                                    <div className="flex items-center gap-2">
                                        <label className="text-xs font-bold text-slate-600">
                                            Part{' '}
                                            <input
                                                value={sub.label}
                                                readOnly={translating}
                                                onChange={event => updateSub(questionIndex, subIndex, { label: event.target.value })}
                                                className="w-16 rounded border p-1 text-xs"
                                            />
                                        </label>

                                        {question.paperType === DBQ && (
                                            <label className="text-xs font-bold text-slate-600">
                                                Marks{' '}
                                                <input
                                                    value={sub.marks ?? ''}
                                                    readOnly={translating}
                                                    onChange={event => updateSub(questionIndex, subIndex, {
                                                        marks: event.target.value,
                                                        sourceType: event.target.value !== '' && Number(event.target.value) <= 7
                                                            ? asArray(sub.sourceType)
                                                            : []
                                                    })}
                                                    className="w-14 rounded border p-1 text-xs"
                                                />
                                            </label>
                                        )}

                                        {!translating && question.subQuestions.length > 1 && (
                                            <button
                                                type="button"
                                                title="Remove this part"
                                                className="ml-auto text-red-700"
                                                onClick={() => updateQuestion(questionIndex, {
                                                    subQuestions: question.subQuestions.filter((_, index) => index !== subIndex)
                                                })}
                                            >
                                                <Trash2 size={14} />
                                            </button>
                                        )}
                                    </div>

                                    {translating && (() => {
                                        const other = language === 'zh' ? sub.content : sub.contentChi;
                                        return other ? (
                                            <p className="whitespace-pre-wrap rounded bg-slate-50 p-2 text-xs text-slate-500">
                                                {other}
                                            </p>
                                        ) : null;
                                    })()}

                                    {languagesHere.map(value => (
                                        <label key={value} className="block text-xs font-bold text-slate-600">
                                            {languageLabel(value)} wording
                                            <textarea
                                                rows={2}
                                                value={sub[wordingField(value)] || ''}
                                                onChange={event => updateSub(questionIndex, subIndex, {
                                                    [wordingField(value)]: event.target.value
                                                })}
                                                className={input}
                                            />
                                        </label>
                                    ))}

                                    {translating && (
                                        <div className="text-xs font-bold text-slate-600">
                                            Question type
                                            <TagPicker
                                                options={tagOptions.questionType[question.paperType] || []}
                                                value={sub.questionType}
                                                disabled={locked}
                                                onChange={values => updateSub(questionIndex, subIndex, { questionType: values })}
                                            />
                                        </div>
                                    )}
                                </div>
                            ))}

                            {!translating && (
                                <button
                                    type="button"
                                    className={secondary}
                                    onClick={() => {
                                        const sub = newDesignatedBatchQuestion(question.paperType).subQuestions[0];
                                        sub.label = question.paperType === ESSAY
                                            ? String(question.subQuestions.length + 1)
                                            : String.fromCharCode(97 + question.subQuestions.length);
                                        updateQuestion(questionIndex, {
                                            subQuestions: [...question.subQuestions, sub]
                                        });
                                    }}
                                >
                                    <Plus size={14} /> Add a part
                                </button>
                            )}
                        </fieldset>
                    ))}

                    {!translating && (
                        <div className="flex flex-wrap gap-2">
                            {[[DBQ, 'Add a DBQ question'], [ESSAY, 'Add essay questions']].map(([type, label]) => (
                                <button
                                    key={type}
                                    type="button"
                                    disabled={locked || (type === ESSAY && form.questions.some(question => question.paperType === ESSAY))}
                                    className={secondary}
                                    onClick={() => setForm(previous => ({
                                        ...previous,
                                        questions: [...previous.questions, newDesignatedBatchQuestion(type)]
                                    }))}
                                >
                                    <Plus size={14} /> {label}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            );
        }

        if (key === 'types') {
            return (
                <div className="space-y-4">
                    <p className="text-sm text-slate-600">
                        Choose existing tags where possible; type a new one and press Enter only if none fits.
                    </p>

                    {form.questions.map((question, questionIndex) => (
                        <section key={question.id} className="space-y-3 rounded-xl border-2 border-slate-200 bg-white p-3">
                            <h3 className="text-sm font-bold text-slate-800">{questionName(question, questionIndex)}</h3>

                            {question.paperType === DBQ && (
                                <div className="text-xs font-bold text-slate-600">
                                    Topic
                                    <TagPicker
                                        options={tagOptions.topic}
                                        value={question.topic}
                                        disabled={locked}
                                        onChange={topic => updateQuestion(questionIndex, { topic })}
                                    />
                                </div>
                            )}

                            {question.subQuestions.map((sub, subIndex) => (
                                <div key={sub.id} className="grid gap-2 rounded-lg border border-slate-200 p-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                                    <p className="text-xs text-slate-600 md:col-span-2">
                                        <strong>({sub.label})</strong>{' '}
                                        {String(sub.content || sub.contentChi || '').slice(0, 160)}
                                    </p>

                                    <div className="text-xs font-bold text-slate-600">
                                        Question type
                                        <TagPicker
                                            options={tagOptions.questionType[question.paperType] || []}
                                            value={sub.questionType}
                                            disabled={locked}
                                            onChange={values => updateSub(questionIndex, subIndex, { questionType: values })}
                                        />
                                    </div>

                                    {question.paperType === ESSAY ? (
                                        <div className="text-xs font-bold text-slate-600">
                                            Essay topic
                                            <TagPicker
                                                options={tagOptions.topic}
                                                value={sub.topic}
                                                disabled={locked}
                                                onChange={values => updateSub(questionIndex, subIndex, { topic: values })}
                                            />
                                        </div>
                                    ) : String(sub.marks ?? '') !== '' && Number(sub.marks) <= 7 ? (
                                        <div className="text-xs font-bold text-slate-600">
                                            Source type (optional)
                                            <TagPicker
                                                options={tagOptions.sourceType}
                                                value={sub.sourceType}
                                                disabled={locked}
                                                onChange={values => updateSub(questionIndex, subIndex, { sourceType: values })}
                                            />
                                        </div>
                                    ) : null}
                                </div>
                            ))}
                        </section>
                    ))}
                </div>
            );
        }

        // Review
        const titles = translating
            ? form.questions.map(question => question.originalTitle)
            : previewRecordTitles(form.title, form.questions);

        return (
            <div className="space-y-4">
                {result ? (
                    <div className="rounded-xl border-2 border-green-300 bg-green-50 p-4 text-sm text-green-900">
                        <p className="text-base font-bold">✓ Finished</p>
                        <p className="mt-1 whitespace-pre-wrap">{result}</p>
                    </div>
                ) : (
                    <p className="text-sm text-slate-600">
                        Check the summary, then {translating ? 'save the translation' : 'upload'}.
                    </p>
                )}

                <dl className="grid gap-x-4 gap-y-1 rounded-xl border border-slate-200 bg-white p-3 text-sm sm:grid-cols-[auto_1fr]">
                    <dt className="font-bold text-slate-500">Document</dt>
                    <dd>{form.title}</dd>
                    <dt className="font-bold text-slate-500">Origin · year</dt>
                    <dd>{form.origin} · {form.year}</dd>
                    <dt className="font-bold text-slate-500">Tier</dt>
                    <dd>{tierName || form.tier}</dd>
                    <dt className="font-bold text-slate-500">{translating ? 'Adding' : 'Languages'}</dt>
                    <dd>{(translating ? [language] : selected).map(languageLabel).join(' + ')}</dd>
                    {target && (
                        <>
                            <dt className="font-bold text-slate-500">Then links to</dt>
                            <dd>{target}</dd>
                        </>
                    )}
                </dl>

                {target && !translating && form.questions.length > 1 && (
                    <label className="block rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm font-bold text-amber-950">
                        One item links one question set. Which one should be linked?
                        <select
                            value={linkIndex}
                            disabled={locked}
                            onChange={event => setLinkIndex(Number(event.target.value))}
                            className={input}
                        >
                            {titles.map((title, index) => (
                                <option key={title} value={index}>{title}</option>
                            ))}
                        </select>
                        <span className="mt-1 block text-xs font-normal">
                            All question sets are uploaded to the archive; the others can be linked to other items.
                        </span>
                    </label>
                )}

                <div className="rounded-xl border border-slate-200 bg-white p-3">
                    <p className="mb-2 text-xs font-bold uppercase text-slate-500">
                        {translating ? 'Records updated' : 'Records created'}
                    </p>
                    <ul className="space-y-1 text-sm">
                        {form.questions.map((question, index) => (
                            <li key={question.id} className="flex flex-wrap justify-between gap-2">
                                <span className="font-bold">{titles[index]}</span>
                                <span className="text-xs text-slate-500">
                                    {question.subQuestions.length} part(s)
                                    {' · '}
                                    {(translating ? [language] : selected).map(value =>
                                        `${languageLabel(value)} pages ${question[`pagesStr${suffixOf(value)}`] || (savedAttachment(question, value) ? 'saved' : '—')}`
                                    ).join(' · ')}
                                </span>
                            </li>
                        ))}
                    </ul>
                </div>
            </div>
        );
    };

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-label={heading || 'Document wizard'}
            className="fixed inset-0 z-[140] flex items-center justify-center bg-black/70 p-2 sm:p-4"
        >
            <div className="flex h-[94dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-slate-50 shadow-2xl">
                <header className="shrink-0 space-y-3 border-b bg-white p-4">
                    <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                            <h2 className="text-lg font-bold text-slate-900">
                                {heading || (translating ? 'Add a translation' : 'Upload a new document')}
                            </h2>
                            {target && (
                                <p className="truncate text-xs text-slate-500">For: {target}</p>
                            )}
                        </div>
                        <button type="button" onClick={close} disabled={busy || poeBusy} className="rounded-full p-1 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label="Close">
                            <X size={20} />
                        </button>
                    </div>

                    <StepBar
                        steps={steps}
                        current={step}
                        reached={saved ? -1 : reached}
                        disabled={busy || poeBusy}
                        onSelect={go}
                    />
                </header>

                <div className="min-h-0 flex-1 overflow-y-auto p-4">
                    {!allowed ? (
                        <p className="text-sm text-red-700">
                            Real administrator access is required. Exit Debug Mode first.
                        </p>
                    ) : renderStep()}
                </div>

                <footer className="shrink-0 space-y-2 border-t bg-white p-3">
                    {!result && <Problems items={problems} />}

                    {(message || poeBusy) && (
                        <p role="status" className="whitespace-pre-wrap text-xs text-blue-800">
                            {poeBusy ? 'Grok is reading the files. Keep this window open…' : message}
                        </p>
                    )}

                    {error && (
                        <p role="alert" className="whitespace-pre-wrap text-xs text-red-700">{error}</p>
                    )}

                    <div className="flex flex-wrap justify-between gap-2">
                        {saved ? (
                            <span />
                        ) : (
                            <button
                                type="button"
                                disabled={step === 0 || busy || poeBusy}
                                onClick={() => go(step - 1)}
                                className={secondary}
                            >
                                <ChevronLeft size={16} /> Back
                            </button>
                        )}

                        {saved ? (
                            <button type="button" onClick={onClose} disabled={busy} className={primary}>
                                Close
                            </button>
                        ) : last ? (
                            <button
                                type="button"
                                disabled={!allowed || locked || !form}
                                onClick={save}
                                className={`${primary} !bg-green-700 hover:!bg-green-800`}
                            >
                                {busy ? 'Uploading…' : translating ? 'Save translation' : 'Upload document'}
                            </button>
                        ) : (
                            <button
                                type="button"
                                disabled={!form || problems.length > 0 || busy || poeBusy}
                                onClick={() => go(step + 1)}
                                className={primary}
                            >
                                Next <ChevronRight size={16} />
                            </button>
                        )}
                    </div>
                </footer>
            </div>
        </div>
    );
}
