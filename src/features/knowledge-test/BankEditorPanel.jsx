import React, { useEffect, useRef, useState } from "react";
import { knowledgeApi, TOPICS, topicName } from "./api.js";
import { TYPE_LABELS, recordVisibility } from "./bankLabels.js";

export function BankRecordContent({ record }) {
    const answer = value => {
        if (value.type === "event") return String(value.year);

        if (value.type === "mc") {
            return value.choices?.[record.answer] || "—";
        }

        if (value.type === "blank") {
            return (value.answer || []).join(" / ");
        }

        if (value.type === "sequence") {
            return (record.answer || [])
                .map(index => value.items?.[index])
                .join(" → ");
        }

        return (value.left || []).map((left, index) =>
            `${left} → ${value.right?.[record.answer?.[index]] || "—"}`
        ).join("; ");
    };

    const versions = [
        ["English", record],
        ...(record.zh ? [
            ["中文", { ...record, ...record.zh }]
        ] : [])
    ];

    return (
        <div>
            <p className="kt-muted">
                {record.id} · {topicName(record.topic)} · {record.type}
            </p>

            {record.reportHold && (
                <p className="kt-notice">
                    Still held: another unresolved report may remain.
                </p>
            )}

            {versions.map(([label, value]) => (
                <section className="kt-review" key={label}>
                    <strong>{label} — {value.subtopic}</strong>
                    <h3>{value.prompt}</h3>

                    {(value.choices || value.items || []).map((item, index) => (
                        <p key={index}>{index + 1}. {item}</p>
                    ))}

                    {value.type === "matching" && (
                        <>
                            <p>Left: {(value.left || []).join(" / ")}</p>
                            <p>Right: {(value.right || []).join(" / ")}</p>
                        </>
                    )}

                    <p><strong>Answer: </strong>{answer(value)}</p>
                    <p className="kt-explanation">{value.explanation}</p>
                </section>
            ))}
        </div>
    );
}

export function VisibilityBadge({ record }) {
    const status = recordVisibility(record);

    return (
        <span className={`kt-status kt-status-${status.tone}`} title={status.help}>
            {status.label}
        </span>
    );
}

export function RecordEditor({
    loaded,
    mode = "edit",
    readOnly,
    onClose,
    onSaved,
    closeLabel = "← Back to search results",
    statusSlot = null
}) {
    const creating = mode === "create";

    const [draft, setDraft] = useState(() =>
        JSON.parse(JSON.stringify(loaded.record))
    );
    const [hasChinese, setHasChinese] = useState(Boolean(draft.zh));
    const [answerOrder, setAnswerOrder] = useState(
        Array.isArray(draft.answer) && draft.type !== "blank"
            ? draft.answer.map(index => index + 1).join(", ")
            : ""
    );
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const pending = useRef(null);
    const lock = useRef(false);

    const recognition = draft.topic === "question-type";

    const update = (field, value, chinese = false) => {
        if (pending.current) return;

        setDraft(previous => chinese
            ? {
                ...previous,
                zh: { ...(previous.zh || {}), [field]: value }
            }
            : { ...previous, [field]: value }
        );
    };

    const save = async () => {
        if (lock.current || readOnly) return;

        lock.current = true;
        setSaving(true);
        setError("");

        try {
            if (!pending.current) {
                const record = JSON.parse(JSON.stringify(draft));

                if (!hasChinese) delete record.zh;

                if (["matching", "sequence"].includes(record.type)) {
                    record.answer = answerOrder
                        .split(",")
                        .map(value => Number(value.trim()) - 1);
                }

                pending.current = creating
                    ? { requestId: crypto.randomUUID(), record }
                    : {
                        id: loaded.record.id,
                        expectedVersion: loaded.version,
                        requestId: crypto.randomUUID(),
                        record
                    };
            }

            const result = await knowledgeApi(
                creating ? "bankCreate" : "bankSave",
                pending.current
            );

            pending.current = null;
            await onSaved(result.id);
        } catch (problem) {
            // Retain the exact request after an uncertain failure.
            setError(problem.message || "Save failed.");
        } finally {
            lock.current = false;
            setSaving(false);
        }
    };

    const frozen = readOnly || saving || Boolean(pending.current);

    const textField = (field, label, chinese = false, max = 2400) => (
        <label className="kt-field" key={field}>
            {label}
            <textarea
                className="kt-author-textarea"
                rows={field === "prompt" || field === "explanation" ? 4 : 2}
                maxLength={max}
                value={
                    chinese
                        ? draft.zh?.[field] || ""
                        : draft[field] || ""
                }
                onChange={event => update(field, event.target.value, chinese)}
            />
        </label>
    );

    const arrayField = (field, label, chinese = false) => {
        const value = chinese ? draft.zh?.[field] : draft[field];

        return (
            <label className="kt-field" key={field}>
                {label} — one item per line
                <textarea
                    className="kt-author-textarea"
                    rows={Math.max(3, value?.length || 3)}
                    disabled={recognition && field === "choices"}
                    value={(value || []).join("\n")}
                    onChange={event => update(
                        field,
                        event.target.value.split("\n"),
                        chinese
                    )}
                />
            </label>
        );
    };

    const languageFields = chinese => (
        <section className="kt-review">
            <h3>{chinese ? "Chinese version / 中文" : "English version"}</h3>

            {textField("subtopic", "Subtopic / category", chinese, 160)}
            {textField(
                "prompt",
                draft.type === "event" ? "Event name" : "Question",
                chinese,
                draft.type === "event" ? 400 : 1600
            )}
            {textField(
                "explanation",
                "Explanation / context shown after answering",
                chinese,
                draft.type === "event" ? 1000 : 2400
            )}

            {draft.type === "mc" &&
                arrayField("choices", "Four options", chinese)}

            {draft.type === "blank" &&
                arrayField("answer", "Accepted answers", chinese)}

            {draft.type === "matching" && (
                <>
                    {arrayField("left", "Left items", chinese)}
                    {arrayField("right", "Right options", chinese)}
                </>
            )}

            {draft.type === "sequence" &&
                arrayField("items", "Sequence items", chinese)}
        </section>
    );

    return (
        <section className="kt-card">
            {onClose && (
                <button
                    type="button"
                    className="kt-link"
                    disabled={saving}
                    onClick={onClose}
                >
                    {closeLabel}
                </button>
            )}

            <div className="kt-between kt-spaced">
                <h2>
                    {creating
                        ? `New ${TYPE_LABELS[draft.type] || draft.type} — ${topicName(draft.topic)}`
                        : `Edit ${draft.id}`}
                </h2>
                {!creating && <VisibilityBadge record={loaded.record} />}
            </div>

            <p className="kt-muted">
                {creating
                    ? "An ID is assigned automatically when you save (for example WW1-MANUAL-MC-0001)."
                    : `${topicName(draft.topic)} · ${TYPE_LABELS[draft.type] || draft.type}. The ID, topic and type cannot change; student progress and past reports are kept.`}
            </p>

            {statusSlot}

            {error && <p className="kt-error">{error}</p>}

            {pending.current && !saving && (
                <p className="kt-notice">
                    The save was not confirmed. Retry the same save, or close
                    and reopen this record before preparing different changes.
                </p>
            )}

            <fieldset disabled={frozen} className="kt-answer-fieldset">
                <label className="kt-check">
                    <input
                        type="checkbox"
                        checked={draft.active}
                        onChange={event => update("active", event.target.checked)}
                    />
                    Active — students may receive this record
                    {loaded.record.reportHold
                        ? " once its reports are resolved"
                        : ""}
                </label>

                <label className="kt-check">
                    <input
                        type="checkbox"
                        checked={hasChinese}
                        onChange={event => setHasChinese(event.target.checked)}
                    />
                    Include a complete Chinese version
                </label>

                {languageFields(false)}
                {hasChinese && languageFields(true)}

                {draft.type === "mc" && (
                    <label className="kt-field">
                        Correct option — applies to both languages
                        <select
                            value={draft.answer}
                            onChange={event => update(
                                "answer",
                                Number(event.target.value)
                            )}
                        >
                            {(draft.choices || []).map((choice, index) => (
                                <option key={index} value={index}>
                                    {index + 1}. {choice}
                                </option>
                            ))}
                        </select>
                    </label>
                )}

                {["matching", "sequence"].includes(draft.type) && (
                    <label className="kt-field">
                        {draft.type === "matching"
                            ? "Correct right-option number for each left item, in order"
                            : "Correct item order"}
                        <input
                            value={answerOrder}
                            placeholder="For example: 3, 1, 2"
                            onChange={event => setAnswerOrder(event.target.value)}
                        />
                        <span className="kt-muted">
                            Use 1-based numbers separated by English commas.
                            English and Chinese item positions must match.
                        </span>
                    </label>
                )}

                {draft.type === "event" && (
                    <>
                        <label className="kt-field">
                            Correct event year
                            <input
                                type="number"
                                min="1"
                                max="3000"
                                value={draft.year}
                                onChange={event => update(
                                    "year",
                                    event.target.value === ""
                                        ? ""
                                        : Number(event.target.value)
                                )}
                            />
                        </label>

                        <label className="kt-check">
                            <input
                                type="checkbox"
                                checked={draft.allowOutsideCentury === true}
                                onChange={event => update(
                                    "allowOutsideCentury",
                                    event.target.checked
                                )}
                            />
                            Authorize a year outside 1901–2000
                        </label>
                    </>
                )}

                {recognition && (
                    <p className="kt-muted">
                        Essay-recognition options remain the fixed 11 labels.
                        You can edit its wording, explanation and correct type.
                    </p>
                )}
            </fieldset>

            <div className="kt-row">
                <button
                    type="button"
                    disabled={saving || readOnly}
                    onClick={save}
                >
                    {saving
                        ? "Saving…"
                        : pending.current
                            ? "Retry save"
                            : creating
                                ? "Add to question bank"
                                : "Save changes"}
                </button>

                {onClose && (
                    <button
                        type="button"
                        className="kt-secondary"
                        disabled={saving}
                        onClick={onClose}
                    >
                        Cancel
                    </button>
                )}
            </div>
        </section>
    );
}

// Loads one record by ID and keeps the editor open after each save.
export function BankRecordEditorById({ id, readOnly, run, onSaved, statusSlot }) {
    const [loaded, setLoaded] = useState(null);
    const [message, setMessage] = useState("");

    const load = async () => {
        setLoaded(await knowledgeApi("bankRecord", { id }));
    };

    // Callers key this component by ID, so state starts fresh per record.
    useEffect(() => {
        run(load);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id]);

    if (!loaded) return <section className="kt-card">Loading {id}…</section>;

    return (
        <>
            {message && <p className="kt-notice">{message}</p>}
            <RecordEditor
                key={`${loaded.record.id}:${loaded.version}`}
                loaded={loaded}
                readOnly={readOnly}
                statusSlot={statusSlot}
                onSaved={async () => {
                    await load();
                    setMessage(`Saved ${id}.`);
                    await onSaved?.();
                }}
            />
        </>
    );
}

export default function BankEditorPanel({
    busy,
    run,
    refreshHome,
    readOnly = false,
    initialId = "",
    initialStatus = "",
    onReviewReports = null
}) {
    const [filters, setFilters] = useState({
        search: "", topic: "", type: "", category: "", status: initialStatus
    });
    const [results, setResults] = useState({
        rows: [], categories: [], total: 0
    });
    const [offset, setOffset] = useState(0);
    const [loaded, setLoaded] = useState(null);
    const [message, setMessage] = useState("");

    const load = async (nextOffset = 0) => {
        const result = await knowledgeApi("bankSearch", {
            ...filters,
            offset: nextOffset,
            size: 20
        });

        setResults(result);
        setOffset(nextOffset);
    };

    const open = async id => {
        setMessage("");
        setLoaded(await knowledgeApi("bankRecord", { id }));
        window.scrollTo({ top: 0, behavior: "smooth" });
    };

    // Re-read the latest version so a concurrent edit is never overwritten.
    const toggleActive = async id => {
        const latest = await knowledgeApi("bankRecord", { id });

        await knowledgeApi("bankSave", {
            id,
            expectedVersion: latest.version,
            requestId: crypto.randomUUID(),
            record: { ...latest.record, active: !latest.record.active }
        });

        setMessage(`${id} is now ${latest.record.active ? "inactive" : "active"}.`);
        await load(offset);
        await refreshHome();
    };

    useEffect(() => {
        run(async () => {
            await load(0);
            if (initialId) await open(initialId);
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [initialId]);

    const setFilter = (key, value) => setFilters(previous => ({
        ...previous,
        [key]: value,
        ...(key === "topic" ? { category: "" } : {})
    }));

    if (loaded) {
        return (
            <RecordEditor
                key={`${loaded.record.id}:${loaded.version}`}
                loaded={loaded}
                readOnly={readOnly}
                onClose={() => setLoaded(null)}
                statusSlot={loaded.record.reportHold && (
                    <div className="kt-notice">
                        <strong>Hidden from students because of an open report.</strong>
                        {" "}Fix the content here, then resolve the report so the
                        record returns to students. Saving alone does not
                        release it.
                        {onReviewReports && (
                            <div className="kt-spaced">
                                <button
                                    type="button"
                                    className="kt-secondary"
                                    onClick={() => onReviewReports(loaded.record.id)}
                                >
                                    View the report(s) for this record →
                                </button>
                            </div>
                        )}
                        {!onReviewReports && (
                            <span> Only the superadmin can resolve reports.</span>
                        )}
                    </div>
                )}
                onSaved={async () => {
                    setLoaded(null);
                    setMessage(`Saved ${loaded.record.id}.`);
                    await load(offset);
                    await refreshHome();
                }}
            />
        );
    }

    return (
        <section className="kt-card">
            <h2>Find and edit questions</h2>

            <p className="kt-muted">
                Search English and Chinese wording, options, explanations,
                categories or an ID. Every keyword must match. Click
                {readOnly ? " Inspect" : " Edit"} to open a record.
            </p>

            <form onSubmit={event => {
                event.preventDefault();
                run(() => load(0));
            }}>
                <div className="kt-form-grid">
                    <label className="kt-field">
                        Keywords / ID
                        <input
                            value={filters.search}
                            placeholder="e.g. Versailles"
                            onChange={event => setFilter(
                                "search", event.target.value
                            )}
                        />
                    </label>

                    <label className="kt-field">
                        Topic
                        <select
                            value={filters.topic}
                            onChange={event => setFilter(
                                "topic", event.target.value
                            )}
                        >
                            <option value="">All topics</option>
                            {TOPICS.map(topic => (
                                <option key={topic.id} value={topic.id}>
                                    {topic.label}
                                </option>
                            ))}
                        </select>
                    </label>

                    <label className="kt-field">
                        Type
                        <select
                            value={filters.type}
                            onChange={event => setFilter(
                                "type", event.target.value
                            )}
                        >
                            <option value="">All types</option>
                            {Object.entries(TYPE_LABELS).map(([type, label]) => (
                                <option key={type} value={type}>{label}</option>
                            ))}
                        </select>
                    </label>

                    <label className="kt-field">
                        Category / subtopic
                        <select
                            value={filters.category}
                            onChange={event => setFilter(
                                "category", event.target.value
                            )}
                        >
                            <option value="">All categories</option>
                            {results.categories.map(category => (
                                <option key={category} value={category}>
                                    {category}
                                </option>
                            ))}
                        </select>
                    </label>

                    <label className="kt-field">
                        Student visibility
                        <select
                            value={filters.status}
                            onChange={event => setFilter(
                                "status", event.target.value
                            )}
                        >
                            <option value="">Any</option>
                            <option value="active">Visible to students</option>
                            <option value="held">Hidden — reported</option>
                            <option value="inactive">Inactive</option>
                        </select>
                    </label>
                </div>

                <button disabled={busy}>Search</button>
            </form>

            {message && <p className="kt-notice kt-spaced">{message}</p>}

            <p className="kt-spaced">
                <strong>{results.total}</strong> matching records
            </p>

            <div className="kt-table-wrap">
                <table>
                    <thead>
                        <tr>
                            <th>Question / event</th>
                            <th>Topic · type</th>
                            <th>Status</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {results.rows.map(record => (
                            <tr key={record.id}>
                                <td>
                                    {record.prompt}
                                    {record.zh?.prompt && <small>{record.zh.prompt}</small>}
                                    <small>
                                        {record.id}
                                        {record.subtopic ? ` · ${record.subtopic}` : ""}
                                        {record.demo ? " · DEMO" : ""}
                                    </small>
                                </td>
                                <td>
                                    {topicName(record.topic)}
                                    <small>{TYPE_LABELS[record.type] || record.type}</small>
                                </td>
                                <td><VisibilityBadge record={record} /></td>
                                <td>
                                    <div className="kt-row">
                                        <button
                                            type="button"
                                            disabled={busy}
                                            onClick={() => run(() => open(record.id))}
                                        >
                                            {readOnly ? "Inspect" : "Edit"}
                                        </button>

                                        {!readOnly && (
                                            <button
                                                type="button"
                                                className="kt-secondary"
                                                disabled={busy}
                                                onClick={() => run(() => toggleActive(record.id))}
                                            >
                                                {record.active ? "Deactivate" : "Activate"}
                                            </button>
                                        )}

                                        {record.reportHold && onReviewReports && (
                                            <button
                                                type="button"
                                                className="kt-secondary"
                                                disabled={busy}
                                                onClick={() => onReviewReports(record.id)}
                                            >
                                                Reports
                                            </button>
                                        )}
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            <div className="kt-row">
                <button
                    type="button"
                    className="kt-secondary"
                    disabled={busy || offset === 0}
                    onClick={() => run(() => load(Math.max(0, offset - 20)))}
                >
                    Previous
                </button>

                <span>
                    Page {Math.floor(offset / 20) + 1} of {Math.max(1, Math.ceil(results.total / 20))}
                </span>

                <button
                    type="button"
                    className="kt-secondary"
                    disabled={busy || offset + 20 >= results.total}
                    onClick={() => run(() => load(offset + 20))}
                >
                    Next
                </button>
            </div>
        </section>
    );
}
