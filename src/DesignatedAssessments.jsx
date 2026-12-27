import React, {
    useCallback,
    useEffect,
    useRef,
    useState
} from 'react';

import { getFunctions, httpsCallable } from 'firebase/functions';
import { RefreshCw, X } from 'lucide-react';

import { auth } from './firebase.js';
import { useAuth } from './main.jsx';
import { loadAccessibleArchives } from './archiveAccessClient.js';
import { useDragAutoScroll } from './designatedDragScroll.js';

import DesignatedWorkspace from './DesignatedWorkspace.jsx';

import {
    DesignatedIncomingProvider,
    DesignatedClassLanguageSettings,
    DesignatedCommonDocumentLinker,
    DesignatedCommonFiles
} from './DesignatedIncoming.jsx';

const request = httpsCallable(
    getFunctions(auth.app, 'us-central1'),
    'designatedAssessments',
    { timeout: 120000 }
);

const BUCKETS = {
    S4: [
        ['ut1', 'Before 1st UT'],
        ['exam1', 'Before 1st Exam'],
        ['ut2', 'Before 2nd UT'],
        ['exam2', 'Before 2nd Exam']
    ],
    S5: [
        ['ut1', 'Before 1st UT'],
        ['exam1', 'Before 1st Exam'],
        ['ut2', 'Before 2nd UT'],
        ['exam2', 'Before 2nd Exam']
    ],
    S6: [['all', 'S6 Assessments']]
};

function defaultTerms(name) {
    return name.includes('HIST EMI') || name.includes('HIST CMI')
        ? ['S4 Term 1', 'S4 Term 2', 'S5 Term 1', 'S5 Term 2', 'S6']
        : ['Term 1', 'Term 2'];
}

const inputClass =
    'w-full rounded-lg border border-slate-300 bg-white p-2 text-sm';

const buttonClass =
    'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm ' +
    'font-bold text-slate-700 disabled:opacity-40';

export default function DesignatedAssessments() {
    const { user, impersonatedEmail } = useAuth();

    useDragAutoScroll();

    const allowed = Boolean(
        user?.isAuthorized &&
        user?.isAdmin &&
        !user?.isImpersonating &&
        !impersonatedEmail
    );

    const [data, setData] = useState(null);
    const [level, setLevel] = useState('S4');
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [configDraft, setConfigDraft] = useState(null);
    const [draft, setDraft] = useState(null);
    // Opens the document search for the item editor's draft.
    const [showDocumentLinker, setShowDocumentLinker] = useState(false);

    const [archives, setArchives] = useState([]);
    const [archiveError, setArchiveError] = useState('');
    const [archiveLoading, setArchiveLoading] = useState(false);

    const lock = useRef(false);
    const loadSequence = useRef(0);

    const currentDraftState = useRef({});

    useEffect(() => {
        currentDraftState.current = { data, configDraft };
    });

    const apply = useCallback((result, preserveDrafts = false) => {
        const current = currentDraftState.current;

        const sameLevel = current.data?.level === result.level;

        const configHasUnsavedChanges = Boolean(
            sameLevel &&
            current.configDraft &&
            JSON.stringify(current.configDraft) !==
            JSON.stringify(current.data?.config)
        );

        currentDraftState.current = { ...current, data: result };
        setData(result);
        setLevel(result.level || 'S4');

        if (!(preserveDrafts && configHasUnsavedChanges)) {
            setConfigDraft(JSON.parse(JSON.stringify(result.config)));
        }
    }, []);

    const load = useCallback(async requestedLevel => {
        if (!allowed || lock.current) return;

        const sequence = ++loadSequence.current;

        setBusy(true);
        setError('');

        try {
            const response = await request({
                action: 'load',
                level: requestedLevel
            });

            if (sequence !== loadSequence.current) return;

            apply(response.data, true);
        } catch (failure) {
            if (sequence === loadSequence.current) {
                setError(failure.message || 'Could not load the list.');
            }
        } finally {
            if (sequence === loadSequence.current) {
                setBusy(false);
            }
        }
    }, [allowed, apply]);

    useEffect(() => {
        load('S4');

        return () => {
            loadSequence.current++;
        };
    }, [load]);

    // Load once, on explicit refresh, or after this page uploads a PDF.
    // No polling, focus refresh or archive revision listener.
    useEffect(() => {
        if (!allowed) return;

        let cancelled = false;
        let sequence = 0;

        const refresh = async event => {
            const current = ++sequence;

            // Show documents saved by the embedded editor immediately.
            // A subsequent server-catalogue failure must not lose this result.
            const saved = event?.detail?.archives;

            if (Array.isArray(saved)) {
                setArchives(previous => {
                    const combined = new Map(
                        previous.map(value => [value.id, value])
                    );

                    saved.forEach(value => combined.set(value.id, value));

                    return [...combined.values()];
                });
            }

            setArchiveLoading(true);
            setArchiveError('');

            try {
                const documents = await loadAccessibleArchives({
                    effectiveEmail: user.email
                });

                if (!cancelled && current === sequence) {
                    setArchives(documents);
                }
            } catch (failure) {
                if (!cancelled && current === sequence) {
                    setArchiveError(
                        failure.message || 'Could not load archive documents.'
                    );
                }
            } finally {
                if (!cancelled && current === sequence) {
                    setArchiveLoading(false);
                }
            }
        };

        refresh();

        window.addEventListener('designated-refresh-archives', refresh);
        window.addEventListener('designated-pdf-uploaded', refresh);

        return () => {
            cancelled = true;
            sequence++;

            window.removeEventListener(
                'designated-refresh-archives',
                refresh
            );

            window.removeEventListener(
                'designated-pdf-uploaded',
                refresh
            );
        };
    }, [allowed, user?.email]);

    const run = async (operation, onSuccess) => {
        if (lock.current) return false;

        lock.current = true;
        setBusy(true);
        setError('');
        setMessage('');

        try {
            const result = await operation();
            await onSuccess?.(result);
            return true;
        } catch (failure) {
            setError(failure.message || 'The operation failed.');
            return false;
        } finally {
            lock.current = false;
            setBusy(false);
        }
    };

    // Common-item calls used by the guided workspace. They throw on failure,
    // so the wizard or workspace can show the error where the admin is.
    const commonCall = async (action, payload) => {
        const current = currentDraftState.current.data;

        const response = await request({
            action,
            level: current?.level || level,
            groupRevision: current?.revision,
            ...payload
        });

        apply(response.data, true);
        return response.data;
    };

    const linkCommon = (item, selection) => commonCall('linkCommon', {
        id: item.id,
        expectedLink: item.linkedDocId || '',
        archiveId: selection.archiveId,
        linkedDocId: selection.linkedDocId
    });

    const syncLinks = id => commonCall('syncLinks', id ? { id } : {});

    const promoteLinks = () => commonCall('promoteLinks', {});

    const addQuickItem = async (bucket, category, values) => {
        if (!data || busy || lock.current) return false;

        const id = crypto.randomUUID();

        return run(
            async () => {
                const response = await request({
                    action: 'saveItem',
                    level,
                    groupRevision: data.revision,
                    id,
                    item: {
                        name: values.name,
                        bucket,
                        category,
                        archiveId: '',
                        linkedDocId: '',
                        order: Date.now(),
                        ...(data.owner
                            ? { addToMarks: values.addToMarks }
                            : {})
                    }
                });

                return response.data;
            },
            result => {
                apply(result);

                setMessage(
                    `Item added. ${result.result.created} Marks copy/copies created. ` +
                    'Use “Add document” on its row when the document is ready.'
                );
            }
        );
    };

    // Saves an existing common item with changed fields, e.g. a new
    // period/column.
    const saveCommonItem = (item, changes, describe) => {
        if (!data?.owner || lock.current) return Promise.resolve(false);

        const next = { ...item, ...changes };

        return run(
            async () => {
                const response = await request({
                    action: 'saveItem',
                    level,
                    groupRevision: data.revision,
                    id: item.id,
                    item: {
                        name: next.name,
                        bucket: next.bucket,
                        category: next.category,
                        archiveId: next.archiveId || '',
                        linkedDocId: next.linkedDocId || '',
                        order: Number(next.order),
                        addToMarks: next.addToMarks !== false
                    }
                });

                return response.data;
            },
            result => {
                apply(result);
                setMessage(describe(result.result));
            }
        );
    };

    const bucketLabel = bucket =>
        BUCKETS[level].find(([value]) => value === bucket)?.[1] || bucket;

    const columnLabel = category =>
        category === 'Quizzes' ? 'Quiz' : 'Assignment';

    const moveCommonItem = (id, bucket, category) => {
        const item = data?.items.find(value => value.id === id);

        if (!item || !data.owner || busy) return;

        const nextCategory = category || item.category;

        if (item.bucket === bucket && item.category === nextCategory) return;

        if (!window.confirm(
            `Move "${item.name}"\n` +
            `from ${bucketLabel(item.bucket)} · ${columnLabel(item.category)}\n` +
            `to ${bucketLabel(bucket)} · ${columnLabel(nextCategory)}?\n\n` +
            'Its class Marks copies follow the term assigned to the new period. ' +
            'Marks, names and document links are kept.'
        )) return;

        if (draft?.id === id) setDraft(null);

        const order = Math.max(
            0,
            ...data.items
                .filter(value =>
                    value.id !== id &&
                    value.bucket === bucket &&
                    value.category === nextCategory
                )
                .map(value => Number(value.order) || 0)
        ) + 1;

        saveCommonItem(
            item,
            { bucket, category: nextCategory, order },
            result =>
                `"${item.name}" moved to ${bucketLabel(bucket)} · ${columnLabel(nextCategory)}. ` +
                `${result.updated} class Marks item(s) updated; ${result.created} created.`
        );
    };

    const saveConfig = () => {
        if (!data?.owner || !configDraft) return;

        run(
            async () => {
                const response = await request({
                    action: 'saveConfig',
                    level,
                    groupRevision: data.revision,
                    config: configDraft
                });

                return response.data;
            },
            result => {
                apply(result);

                setMessage(
                    `Class settings saved. ` +
                    `${result.result.created} Marks item(s) created; ` +
                    `${result.result.updated} updated.`
                );
            }
        );
    };

    const saveItem = event => {
        event.preventDefault();

        if (!draft || !data) return;

        run(
            async () => {
                const item = {
                    name: draft.name,
                    bucket: draft.bucket,
                    category: draft.category,
                    archiveId: draft.archiveId,
                    linkedDocId: draft.linkedDocId,
                    order: Number(draft.order),
                    ...(data.owner
                        ? { addToMarks: draft.addToMarks }
                        : {})
                };

                const response = await request({
                    action: 'saveItem',
                    level,
                    groupRevision: data.revision,
                    id: draft.id,
                    item
                });

                return response.data;
            },
            result => {
                apply(result);
                setDraft(null);

                setMessage(
                    `Item saved. ${result.result.created} Marks item(s) created; ` +
                    `${result.result.updated} updated. ` +
                    'Existing marks and marking settings were not replaced.'
                );
            }
        );
    };

    const removeItem = item => {
        if (!window.confirm(
            `Delete "${item.name}" from the designated list?\n\n` +
            'Associated Marks items without student data will be deleted.\n' +
            'Items containing student data will be retained and reported.\n' +
            'The archive document and its PDFs will NOT be deleted.'
        )) return;

        run(
            async () => {
                const response = await request({
                    action: 'deleteItem',
                    level,
                    groupRevision: data.revision,
                    id: item.id
                });

                return response.data;
            },
            result => {
                apply(result);

                if (draft?.id === item.id) setDraft(null);

                const retained = result.result.retained;

                const summary =
                    `Designated item deleted.\n` +
                    `Empty Marks items deleted: ${result.result.removed.length}\n` +
                    `Marks items retained: ${retained.length}` +
                    (retained.length
                        ? '\n\nRetained because student data exists:\n' +
                        retained.map(value =>
                            `${value.className} — ${value.name}\nID: ${value.id}`
                        ).join('\n\n') +
                        '\n\nA notification was added to the superadmin logs.'
                        : '');

                setMessage(summary);

                if (retained.length) window.alert(summary);
            }
        );
    };

    const changeLevel = next => {
        if (
            draft &&
            !window.confirm('Discard the open item draft and change level?')
        ) return;

        setDraft(null);
        setMessage('');
        load(next);
    };

    const termsFor = name =>
        Array.isArray(data?.termMap?.[name])
            ? data.termMap[name]
            : defaultTerms(name);

    const selectClass = (name, checked) => {
        setConfigDraft(previous => {
            const selected = checked
                ? [...previous.classes, name]
                : previous.classes.filter(value => value !== name);

            if (selected.length > 2) return previous;

            const nextTerms = {};

            BUCKETS[level].forEach(([bucket]) => {
                nextTerms[bucket] = {};

                selected.forEach(className => {
                    nextTerms[bucket][className] =
                        previous.terms?.[bucket]?.[className] ||
                        termsFor(className)[0] ||
                        '';
                });
            });

            return {
                classes: selected,
                terms: nextTerms
            };
        });
    };

    const editItem = item => {
        if (!data?.owner) return;

        if (
            draft &&
            draft.id !== item.id &&
            !window.confirm('Discard the open draft?')
        ) return;

        setDraft({ ...item });
    };

    if (!allowed) {
        return (
            <div className="mx-auto max-w-xl p-6 text-center text-slate-700">
                Administrator access is required. Exit Debug Mode before editing.
            </div>
        );
    }

    const settingsPanel = data && (
        <div className="space-y-5">
            <div>
                <h2 className="text-lg font-bold text-slate-900">Classes & languages · {level}</h2>
                <p className="text-xs text-slate-500">
                    {data.owner
                        ? 'At most two classes per level. Removing a class does not delete its Marks items.'
                        : 'Set by the superadmin.'}
                </p>
            </div>

            <section className="space-y-2">
                <h3 className="text-sm font-bold text-slate-700">Assigned classes</h3>

                {data.owner ? (
                    <div className="flex max-h-48 flex-wrap gap-2 overflow-y-auto">
                        {data.classes.map(info => (
                            <label
                                key={info.name}
                                className="flex items-center gap-2 rounded-lg border bg-white p-2 text-xs"
                            >
                                <input
                                    type="checkbox"
                                    disabled={busy}
                                    checked={Boolean(configDraft?.classes.includes(info.name))}
                                    onChange={event =>
                                        selectClass(info.name, event.target.checked)
                                    }
                                />

                                <span>
                                    {info.name.replace(/\u200B/g, '')}
                                    <span className="text-slate-400"> — {info.owner}</span>
                                </span>
                            </label>
                        ))}
                    </div>
                ) : (
                    <p className="text-sm text-slate-700">
                        {data.config.classes
                            .map(name => name.replace(/\u200B/g, ''))
                            .join(' + ')}
                    </p>
                )}
            </section>

            <DesignatedClassLanguageSettings />

            <section className="space-y-2">
                <h3 className="text-sm font-bold text-slate-700">Term of each period</h3>

                <div className="overflow-x-auto rounded-lg border">
                    <table className="w-full text-sm">
                        <thead className="bg-slate-50 text-left text-xs text-slate-500">
                            <tr>
                                <th className="p-2">Period</th>
                                {(configDraft?.classes || []).map(name => (
                                    <th key={name} className="p-2">{name.replace(/\u200B/g, '')}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {BUCKETS[level].map(([bucket, label]) => (
                                <tr key={bucket} className="border-t">
                                    <td className="p-2 font-bold text-slate-700">{label}</td>
                                    {(configDraft?.classes || []).map(name => (
                                        <td key={name} className="p-2">
                                            <select
                                                disabled={!data.owner || busy}
                                                value={configDraft.terms?.[bucket]?.[name] || ''}
                                                className={inputClass}
                                                onChange={event => {
                                                    const term = event.target.value;

                                                    setConfigDraft(previous => ({
                                                        ...previous,
                                                        terms: {
                                                            ...previous.terms,
                                                            [bucket]: {
                                                                ...previous.terms[bucket],
                                                                [name]: term
                                                            }
                                                        }
                                                    }));
                                                }}
                                            >
                                                <option value="" disabled>Select term</option>

                                                {termsFor(name).map(term => (
                                                    <option key={term} value={term}>{term}</option>
                                                ))}
                                            </select>
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>

            {data.owner && (
                <button
                    type="button"
                    disabled={busy}
                    onClick={saveConfig}
                    className="rounded-lg bg-indigo-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
                >
                    Save classes / terms and sync
                </button>
            )}
        </div>
    );

    return (
        <DesignatedIncomingProvider
            data={data}
            archives={archives}
            archiveLoading={archiveLoading}
            archiveError={archiveError}
            onCommonChanged={() => load(level)}
        >
            <main className="mx-auto w-full max-w-7xl space-y-4 p-4 md:p-6">
                <header className="flex flex-wrap items-center gap-3">
                    <div className="mr-auto">
                        <h1 className="text-2xl font-bold text-slate-800">
                            Designated Assessment
                        </h1>

                        <p className="text-sm text-slate-600">
                            Shared assignments and quizzes for both classes of each form.
                        </p>
                    </div>

                    {data?.levels?.length > 0 && (
                        <nav className="flex rounded-xl border border-slate-200 bg-slate-100 p-1" aria-label="Form">
                            {data.levels.map(value => (
                                <button
                                    key={value}
                                    type="button"
                                    disabled={busy}
                                    onClick={() => changeLevel(value)}
                                    className={`rounded-lg px-5 py-1.5 text-sm font-bold ${level === value
                                        ? 'bg-white text-blue-700 shadow'
                                        : 'text-slate-500 hover:text-slate-800'
                                        }`}
                                >
                                    {value}
                                </button>
                            ))}
                        </nav>
                    )}

                    <button
                        type="button"
                        disabled={busy}
                        title="Reload the lists and the document catalogue"
                        className={`${buttonClass} inline-flex items-center gap-1`}
                        onClick={() => {
                            // Explicitly reload both independent data sources.
                            window.dispatchEvent(
                                new Event('designated-refresh-archives')
                            );

                            window.dispatchEvent(
                                new Event('designated-refresh-incoming')
                            );

                            load(level);
                        }}
                    >
                        <RefreshCw size={14} /> Reload
                    </button>
                </header>

                {busy && (
                    <p role="status" className="rounded-lg bg-blue-50 p-2 text-sm text-blue-700">
                        Working—please keep this page open.
                    </p>
                )}

                {error && (
                    <p
                        role="alert"
                        className="whitespace-pre-wrap rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                    >
                        {error}
                    </p>
                )}

                {message && (
                    <p
                        role="status"
                        className="whitespace-pre-wrap rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800"
                    >
                        {message}
                    </p>
                )}

                {archiveError && (
                    <p role="alert" className="text-sm text-red-700">
                        Archive catalogue: {archiveError}
                    </p>
                )}

                {data?.levels?.length === 0 && (
                    <div className="rounded-xl border bg-white p-6 text-slate-600">
                        No designated list is assigned to a class you manage.
                        Ask the superadmin to configure the class assignments first.
                    </div>
                )}

                {data?.levels?.length > 0 && (
                    <DesignatedWorkspace
                        key={level}
                        data={data}
                        level={level}
                        buckets={BUCKETS[level]}
                        busy={busy}
                        archives={archives}
                        archiveLoading={archiveLoading}
                        archiveError={archiveError}
                        userEmail={user.email}
                        settings={settingsPanel}
                        actions={{
                            linkCommon,
                            syncLinks,
                            promoteLinks,
                            addItem: addQuickItem,
                            editItem,
                            removeItem,
                            moveItem: moveCommonItem
                        }}
                    />
                )}

                {draft && data?.owner && !showDocumentLinker && (
                    <div
                        role="dialog"
                        aria-modal="true"
                        aria-label="Common item settings"
                        className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 p-3"
                    >
                        <form
                            onSubmit={saveItem}
                            className="max-h-[92dvh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl"
                        >
                            <div className="flex items-center justify-between gap-3">
                                <h2 className="text-lg font-bold text-slate-800">Common item settings</h2>
                                <button
                                    type="button"
                                    aria-label="Close"
                                    disabled={busy}
                                    onClick={() => setDraft(null)}
                                    className="rounded-full p-1 text-slate-400 hover:bg-slate-100"
                                >
                                    <X size={18} />
                                </button>
                            </div>

                            <label className="block text-sm font-bold">
                                Common reference name
                                <input
                                    required
                                    maxLength={160}
                                    disabled={busy}
                                    value={draft.name}
                                    onChange={event =>
                                        setDraft(previous => ({
                                            ...previous,
                                            name: event.target.value
                                        }))
                                    }
                                    className={`${inputClass} mt-1`}
                                />

                                <span className="mt-1 block text-xs font-normal text-slate-500">
                                    Initial name for new Marks copies. Existing class names in Marks are kept.
                                </span>
                            </label>

                            <div className="grid gap-3 sm:grid-cols-3">
                                <label className="text-sm font-bold">
                                    Period
                                    <select
                                        disabled={busy}
                                        value={draft.bucket}
                                        className={`${inputClass} mt-1`}
                                        onChange={event =>
                                            setDraft(previous => ({
                                                ...previous,
                                                bucket: event.target.value
                                            }))
                                        }
                                    >
                                        {BUCKETS[level].map(([value, label]) => (
                                            <option key={value} value={value}>{label}</option>
                                        ))}
                                    </select>
                                </label>

                                <label className="text-sm font-bold">
                                    Type
                                    <select
                                        disabled={busy}
                                        value={draft.category}
                                        className={`${inputClass} mt-1`}
                                        onChange={event =>
                                            setDraft(previous => ({
                                                ...previous,
                                                category: event.target.value
                                            }))
                                        }
                                    >
                                        <option value="Assignments">Assignment</option>
                                        <option value="Quizzes">Quiz</option>
                                    </select>
                                </label>

                                <label className="text-sm font-bold">
                                    Order (smaller first)
                                    <input
                                        type="number"
                                        required
                                        disabled={busy}
                                        value={draft.order}
                                        className={`${inputClass} mt-1`}
                                        onChange={event =>
                                            setDraft(previous => ({
                                                ...previous,
                                                order: event.target.value
                                            }))
                                        }
                                    />
                                </label>
                            </div>

                            <label className="flex items-start gap-2 rounded-lg bg-indigo-50 p-3 text-sm">
                                <input
                                    type="checkbox"
                                    disabled={busy}
                                    checked={draft.addToMarks}
                                    className="mt-1"
                                    onChange={event =>
                                        setDraft(previous => ({
                                            ...previous,
                                            addToMarks: event.target.checked
                                        }))
                                    }
                                />

                                <span>
                                    <strong>Add to Marks</strong>
                                    <br />
                                    OFF keeps existing copies but stops synchronization.
                                </span>
                            </label>

                            <div className="space-y-2 rounded-lg border bg-slate-50 p-3">
                                <h3 className="text-sm font-bold">Linked document</h3>

                                <div className="flex flex-wrap gap-2">
                                    <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => setShowDocumentLinker(true)}
                                        className={buttonClass}
                                    >
                                        {draft.linkedDocId
                                            ? 'Change linked document'
                                            : 'Search / link document'}
                                    </button>

                                    {draft.linkedDocId && (
                                        <button
                                            type="button"
                                            disabled={busy}
                                            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-bold text-red-700"
                                            onClick={() =>
                                                setDraft(previous => ({
                                                    ...previous,
                                                    archiveId: '',
                                                    linkedDocId: ''
                                                }))
                                            }
                                        >
                                            Remove document link
                                        </button>
                                    )}
                                </div>

                                <DesignatedCommonFiles
                                    item={draft}
                                    archives={archives}
                                    loading={archiveLoading}
                                    disabled={busy}
                                    uploadAllowed={Boolean(data?.levels?.includes(level))}
                                />
                            </div>

                            <div className="flex flex-wrap justify-end gap-2">
                                <button
                                    type="button"
                                    disabled={busy}
                                    className={buttonClass}
                                    onClick={() => setDraft(null)}
                                >
                                    Cancel
                                </button>

                                <button
                                    type="submit"
                                    disabled={busy || !draft.name.trim()}
                                    className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
                                >
                                    Save item
                                </button>
                            </div>
                        </form>
                    </div>
                )}

                {showDocumentLinker && draft && data?.owner && (
                    <DesignatedCommonDocumentLinker
                        archives={archives}
                        loading={archiveLoading}
                        error={archiveError}
                        selectedId={draft.linkedDocId}
                        initialTitle={draft.name || ''}
                        category={draft.category || 'Assignments'}
                        allowArchiveEditing={true}
                        onClose={() => setShowDocumentLinker(false)}
                        onSelect={selection => {
                            setDraft(previous => ({
                                ...previous,
                                ...selection
                            }));

                            setShowDocumentLinker(false);
                        }}
                    />
                )}
            </main>
        </DesignatedIncomingProvider>
    );
}
