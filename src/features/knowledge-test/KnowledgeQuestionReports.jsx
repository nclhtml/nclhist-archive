import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAuth } from "../../main.jsx";
import { useLanguage } from "../../LanguageContext.jsx";
import { knowledgeApi, hkTime } from "./api.js";
import { REPORT_REASONS, reasonLabel } from "./bankLabels.js";
import {
    BankRecordContent,
    BankRecordEditorById,
    VisibilityBadge
} from "./BankEditorPanel.jsx";

const REASONS = REPORT_REASONS;

export function QuestionIssueButton({ attempt, question }) {
    const { user, realUser } = useAuth();
    const { language } = useLanguage();
    const tr = (en, zh) => language === "zh" ? zh : en;

    const [open, setOpen] = useState(false);
    const [reason, setReason] = useState("");
    const [details, setDetails] = useState("");
    const [eventId, setEventId] = useState("");
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState("");
    const [submitted, setSubmitted] = useState(false);
    const pending = useRef(null);
    const lock = useRef(false);

    const allowed = Boolean(
        realUser?.isAuthorized &&
        !realUser?.isAdmin &&
        !user?.isImpersonating &&
        attempt.status === "submitted" &&
        attempt.email === realUser.email
    );

    if (!allowed) return null;

    const send = async event => {
        event.preventDefault();
        if (lock.current || submitted) return;

        lock.current = true;
        setBusy(true);
        setMessage("");

        try {
            if (!pending.current) {
                pending.current = {
                    requestId: crypto.randomUUID(),
                    attemptId: attempt.id,
                    questionId: question.id,
                    eventId,
                    reason,
                    details
                };
            }

            await knowledgeApi("questionReportSubmit", pending.current);

            setSubmitted(true);
            setOpen(false);
            setMessage(tr(
                "Report received. The affected bank question/event is held for everyone’s newly generated tests until its reports are resolved. Existing exercise reports are retained.",
                "已收到報告。相關題目／事件已暫停供所有學生的新練習抽選，直至報告處理完成。現有練習報告會保留。"
            ));
        } catch (problem) {
            setMessage(problem.message || "Report failed.");
        } finally {
            lock.current = false;
            setBusy(false);
        }
    };

    return (
        <div className="kt-spaced">
            {!submitted && (
                <button
                    type="button"
                    className="kt-danger"
                    disabled={busy}
                    onClick={() => setOpen(value => !value)}
                >
                    {tr("Report question / answer / translation", "舉報題目／答案／翻譯問題")}
                </button>
            )}

            {open && !submitted && (
                <form onSubmit={send} className="kt-review">
                    <h3>{tr("Report an issue", "報告問題")}</h3>

                    <fieldset
                        disabled={busy || Boolean(pending.current)}
                        className="kt-answer-fieldset"
                    >
                        <label className="kt-field">
                            {tr("Report type", "問題類型")}
                            <select
                                required
                                value={reason}
                                onChange={event => setReason(event.target.value)}
                            >
                                <option value="">{tr("Select a type", "選擇類型")}</option>
                                {REASONS.map(([value, en, zh]) => (
                                    <option key={value} value={value}>
                                        {tr(en, zh)}
                                    </option>
                                ))}
                            </select>
                        </label>

                        {question.generatedKind && (
                            <label className="kt-field">
                                {tr("Affected timeline event", "涉及的歷史事件")}
                                <select
                                    value={eventId}
                                    onChange={event => setEventId(event.target.value)}
                                >
                                    <option value="">
                                        {tr(
                                            "Whole question / not sure — hold all contributing events",
                                            "整條題目／未能確定 — 暫停所有涉及事件"
                                        )}
                                    </option>
                                    {(question.eventRecords || []).map(record => (
                                        <option key={record.id} value={record.id}>
                                            {language === "zh"
                                                ? record.zh?.prompt || record.prompt
                                                : record.prompt}
                                        </option>
                                    ))}
                                </select>
                            </label>
                        )}

                        <label className="kt-field">
                            {tr("Details — optional", "詳情 — 可選填")}
                            <textarea
                                className="kt-author-textarea"
                                rows={4}
                                maxLength={2000}
                                value={details}
                                onChange={event => setDetails(event.target.value)}
                            />
                        </label>
                    </fieldset>

                    <p className="kt-muted">
                        {tr(
                            "A report immediately holds the affected bank records for future tests. Please report a genuine content or translation issue, not merely an answer you got wrong.",
                            "提交後會立即暫停相關題目供新練習使用。請只報告真正的內容或翻譯問題，而不是單純因為自己答錯。"
                        )}
                    </p>

                    <button type="submit" disabled={busy || !reason}>
                        {busy
                            ? tr("Submitting…", "提交中…")
                            : pending.current
                                ? tr("Retry same report", "重試同一報告")
                                : tr("Submit report", "提交報告")}
                    </button>
                </form>
            )}

            {message && (
                <p className={submitted ? "kt-notice" : "kt-error"}>
                    {message}
                </p>
            )}
        </div>
    );
}

const DEFAULT_NOTES = {
    fixed: "Thank you for your report. We have corrected this question.",
    noChange: "Thank you for your report. We checked this question and it is correct as written."
};

export function ReportedQuestionEditor({
    reportId,
    busy,
    run,
    refreshHome,
    onBack
}) {
    const [report, setReport] = useState(null);
    const [editId, setEditId] = useState("");
    const [note, setNote] = useState("");
    const [loadError, setLoadError] = useState("");
    const [records, setRecords] = useState({});

    const loadRecords = async ids => {
        const entries = await Promise.all(ids.map(async id => {
            try {
                const result = await knowledgeApi("bankRecord", { id });
                return [id, result.record];
            } catch (problem) {
                if (problem.code === "functions/not-found") return [id, null];
                throw problem;
            }
        }));

        setRecords(Object.fromEntries(entries));
    };

    const load = async () => {
        const result = await knowledgeApi("questionReportRead", {
            id: reportId
        });

        setReport(result.report);
        setEditId(previous =>
            result.report.bankIds.includes(previous)
                ? previous
                : result.report.bankIds[0] || ""
        );
        await loadRecords(result.report.bankIds);
    };

    useEffect(() => {
        let active = true;

        setReport(null);
        setEditId("");
        setNote("");
        setLoadError("");
        setRecords({});

        knowledgeApi("questionReportRead", { id: reportId })
            .then(async result => {
                if (!active) return;

                setReport(result.report);
                setEditId(result.report.bankIds[0] || "");
                await loadRecords(result.report.bankIds);
            })
            .catch(problem => {
                if (active) setLoadError(problem.message);
            });

        return () => {
            active = false;
        };
    }, [reportId]);

    const resolved = report?.status === "resolved";
    const recordLabel = records[editId]?.type === "event" ? "timeline event" : "question";

    const resolve = async kind => {
        if (!report || report.status === "resolved") return;

        const deleting = kind === "delete";
        const message = note.trim() || (deleting
            ? `Thank you for your report. We removed the invalid ${recordLabel} from future exercises.`
            : DEFAULT_NOTES[kind]);

        const releasePrompt = (kind === "fixed"
                ? "Resolve this report as FIXED?\n\n" +
                "Make sure you pressed Save changes in step 2 first.\n\n"
                : "Resolve this report with NO CHANGE needed?\n\n") +
            "The record returns to students unless another report is still " +
            "open on it or it is set to inactive.";
        const prompt = deleting
            ? `Permanently delete ${recordLabel} ${editId} and close this report?\n\n` +
                "Only the selected record will be deleted. Existing exercises and reports are kept."
            : releasePrompt;
        if (!window.confirm(`${prompt}\n\nMessage sent to the student:\n“${message}”`)) return;

        await knowledgeApi("questionReportResolve", {
            id: report.id,
            note: message,
            ...(deleting && { deleteBankId: editId })
        });

        await load();
        await refreshHome();
    };

    return (
        <>
            {onBack && (
                <button
                    type="button"
                    className="kt-link"
                    onClick={onBack}
                >
                    ← Back to all open reports
                </button>
            )}

            <section className="kt-card">
                <div className="kt-between">
                    <h2>Reported question</h2>
                    {report && (
                        <span className={`kt-status kt-status-${resolved ? "active" : "held"}`}>
                            {resolved ? "Resolved" : "Open"}
                        </span>
                    )}
                </div>

                {loadError && (
                    <p className="kt-error">{loadError}</p>
                )}

                {!report && !loadError && <p>Loading report…</p>}

                {report && (
                    <>
                        <ol className="kt-steps">
                            <li className={resolved ? "done" : ""}>
                                <strong>Check the report</strong> — compare
                                the student’s comment with what they saw.
                            </li>
                            <li className={resolved ? "done" : ""}>
                                <strong>Fix the record</strong> if needed,
                                and press Save changes.
                            </li>
                            <li className={resolved ? "done" : ""}>
                                <strong>Resolve the report</strong> — release
                                the record or delete it if invalid. The student
                                is notified either way.
                            </li>
                        </ol>

                        <h3 className="kt-spaced">1. What the student reported</h3>

                        <div className="kt-review">
                            <p>
                                <span className="kt-tag">{reasonLabel(report.reason)}</span>
                            </p>
                            <p>
                                {report.details
                                    ? <>“{report.details}”</>
                                    : <span className="kt-muted">No details supplied.</span>}
                            </p>
                            <p className="kt-muted">
                                {report.reporterEmail} · {hkTime(report.createdAt)}
                            </p>
                        </div>

                        <details className="kt-details" open>
                            <summary>
                                What the student saw (snapshot at the time of
                                the exercise)
                            </summary>

                            <BankRecordContent
                                record={report.questionSnapshot}
                            />
                        </details>

                        <h3 className="kt-spaced">
                            Records hidden from students by this report
                        </h3>

                        <ul className="kt-plain-list">
                            {report.bankIds.map(id => (
                                <li key={id}>
                                    <code>{id}</code>{" "}
                                    {records[id]
                                        ? <VisibilityBadge record={records[id]} />
                                        : records[id] === null
                                            ? <span className="kt-muted">deleted from the bank</span>
                                            : <span className="kt-muted">loading…</span>}
                                </li>
                            ))}
                        </ul>

                        {resolved && (
                            <p className="kt-notice kt-spaced">
                                Resolved by {report.resolvedBy} on{" "}
                                {hkTime(report.resolvedAt)}. The student was
                                notified{report.resolutionNote
                                    ? `: “${report.resolutionNote}”`
                                    : "."}
                                {"\n"}Records above marked “Visible to
                                students” are back in new tests.
                                {report.deletedBankId && (
                                    <> Record <code>{report.deletedBankId}</code> was deleted.</>
                                )}
                            </p>
                        )}
                    </>
                )}
            </section>

            {report && editId && (
                <>
                    <h3 className="kt-step-heading">2. Fix the record</h3>

                    {report.bankIds.length > 1 && (
                        <label className="kt-field">
                            This chronology question uses several timeline
                            events. Choose the event to edit or delete:
                            <select
                                value={editId}
                                onChange={event =>
                                    setEditId(event.target.value)
                                }
                            >
                                {report.bankIds.map(id => (
                                    <option key={id} value={id}>
                                        {id}
                                        {records[id]?.prompt
                                            ? ` — ${records[id].prompt.slice(0, 60)}`
                                            : ""}
                                    </option>
                                ))}
                            </select>
                        </label>
                    )}

                    {records[editId] === null ? (
                        <p className="kt-notice">
                            {editId} was deleted from the bank, so there is
                            nothing to edit. You can still resolve the report.
                        </p>
                    ) : (
                        <BankRecordEditorById
                            key={`${report.id}:${editId}`}
                            id={editId}
                            run={run}
                            onSaved={async () => {
                                await loadRecords(report.bankIds);
                                await refreshHome();
                            }}
                        />
                    )}
                </>
            )}

            {report && !resolved && (
                <section className="kt-card">
                    <h3>3. Resolve the report</h3>

                    <p className="kt-muted">
                        Resolving releases the hold, so students can receive
                        the record again (unless it is inactive or another
                        report on it is still open). The reporting student
                        sees your message.
                    </p>

                    <label className="kt-field">
                        Message to the student — optional
                        <textarea
                            className="kt-author-textarea"
                            rows={3}
                            maxLength={2000}
                            placeholder={DEFAULT_NOTES.fixed}
                            value={note}
                            onChange={event =>
                                setNote(event.target.value)
                            }
                        />
                    </label>

                    <div className="kt-row">
                        <button
                            type="button"
                            disabled={busy}
                            onClick={() => run(() => resolve("fixed"))}
                        >
                            Fixed — release and notify student
                        </button>

                        <button
                            type="button"
                            className="kt-secondary"
                            disabled={busy}
                            onClick={() => run(() => resolve("noChange"))}
                        >
                            No error found — release and notify student
                        </button>

                        {records[editId] && (
                            <button
                                type="button"
                                className="kt-danger"
                                disabled={busy}
                                onClick={() => run(() => resolve("delete"))}
                            >
                                Delete {recordLabel} {report.bankIds.length > 1 ? editId : ""} and notify student…
                            </button>
                        )}
                    </div>
                </section>
            )}
        </>
    );
}

export function QuestionReportQueue({
    busy,
    run,
    refreshHome,
    initialReportId = "",
    bankId = "",
    onClearBankFilter,
    onLeaveReport,
    onCountChange
}) {
    const [selected, setSelected] = useState(initialReportId);
    const [seenReportId, setSeenReportId] = useState(initialReportId);
    const [rows, setRows] = useState(null);
    const [next, setNext] = useState(null);

    // Follow a newly linked report (e.g. from the superadmin log).
    if (seenReportId !== initialReportId) {
        setSeenReportId(initialReportId);
        setSelected(initialReportId);
    }

    const load = async (cursor = null) => {
        const result = await knowledgeApi("questionReportList", bankId
            ? { bankId }
            : { cursor });

        const combined = cursor
            ? [...(rows || []), ...result.records]
            : result.records;

        setRows(combined);
        setNext(result.next);

        if (!bankId) onCountChange?.(combined.length, Boolean(result.next));
    };

    useEffect(() => {
        if (!selected) run(() => load());
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selected, bankId]);

    if (selected) {
        return (
            <ReportedQuestionEditor
                key={selected}
                reportId={selected}
                busy={busy}
                run={run}
                refreshHome={refreshHome}
                onBack={() => {
                    setSelected("");
                    onLeaveReport?.();
                }}
            />
        );
    }

    return (
        <section className="kt-card">
            <h2>Student reports to review</h2>

            <p className="kt-muted">
                When a student reports a question, it is hidden from all new
                tests straight away. Open a report, fix the question if
                needed, then resolve it — the question then returns to
                students automatically.
            </p>

            {bankId && (
                <p className="kt-notice">
                    Showing open reports for <code>{bankId}</code> only.{" "}
                    <button
                        type="button"
                        className="kt-link"
                        onClick={onClearBankFilter}
                    >
                        Show all reports
                    </button>
                </p>
            )}

            {rows === null && <p>Loading reports…</p>}

            {rows && rows.length === 0 && (
                <p className="kt-notice">
                    No open reports. Every reported question has been dealt
                    with.
                </p>
            )}

            {rows && rows.length > 0 && (
                <div className="kt-table-wrap">
                    <table>
                        <thead>
                            <tr>
                                <th>Question</th>
                                <th>Problem</th>
                                <th>Reported</th>
                                <th />
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map(row => (
                                <tr key={row.id}>
                                    <td>
                                        {row.title || "(no question text)"}
                                        {row.details && <small>“{row.details}”</small>}
                                        <small>Hides: {row.bankIds.join(", ")}</small>
                                    </td>
                                    <td>{reasonLabel(row.reason)}</td>
                                    <td>
                                        {hkTime(row.createdAt)}
                                        <small>{row.reporterEmail}</small>
                                    </td>
                                    <td>
                                        <button
                                            type="button"
                                            disabled={busy}
                                            onClick={() => setSelected(row.id)}
                                        >
                                            Review &amp; fix
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {next && (
                <button
                    type="button"
                    className="kt-secondary"
                    disabled={busy}
                    onClick={() => run(() => load(next))}
                >
                    Load more reports
                </button>
            )}
        </section>
    );
}

export function BankProofreadingEditor({
    auditId,
    run,
    refreshHome
}) {
    const [audit, setAudit] = useState(null);
    const [editId, setEditId] = useState("");
    const [error, setError] = useState("");

    useEffect(() => {
        let active = true;

        setAudit(null);
        setEditId("");
        setError("");

        knowledgeApi("bankAuditRead", { id: auditId })
            .then(result => {
                if (!active) return;

                setAudit(result.audit);
                setEditId(result.audit.bankIds[0] || "");
            })
            .catch(problem => {
                if (active) setError(problem.message);
            });

        return () => {
            active = false;
        };
    }, [auditId]);

    return (
        <>
            <section className="kt-card">
                <h2>Proofread bank changes — opened from superadmin log</h2>

                {error && <p className="kt-error">{error}</p>}
                {!audit && !error && <p>Loading change log…</p>}

                {audit && (
                    <>
                        <p>
                            Changed by: <strong>{audit.editorEmail}</strong>
                        </p>

                        <p>
                            Operation: {audit.changeKind}
                            {" · "}
                            {audit.recordCount} records
                        </p>

                        <p className="kt-muted">{audit.timestamp}</p>

                        <label className="kt-field">
                            Choose a changed record to proofread
                            <select
                                value={editId}
                                onChange={event =>
                                    setEditId(event.target.value)
                                }
                            >
                                {audit.bankIds.map(id => (
                                    <option key={id} value={id}>
                                        {id}
                                    </option>
                                ))}
                            </select>
                        </label>

                        <p className="kt-muted">
                            The editor shows the current saved content.
                            This activity entry records who changed the bank
                            and which IDs were included; it is not a frozen
                            before-and-after snapshot.
                        </p>
                    </>
                )}
            </section>

            {editId && (
                <BankRecordEditorById
                    key={`${auditId}:${editId}`}
                    id={editId}
                    run={run}
                    onSaved={refreshHome}
                />
            )}
        </>
    );
}

export function ResolvedKnowledgeQuestion({ id, busy, run }) {
    const [result, setResult] = useState(null);

    useEffect(() => {
        let active = true;

        run(async () => {
            const data = await knowledgeApi("resolvedQuestion", { id });
            if (active) setResult(data);
        });

        return () => { active = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id]);

    return (
        <section className="kt-card">
            <h2>Resolved question report / 已處理題目報告</h2>

            {!result && <p>Loading…</p>}

            {result && (
                <>
                    <p>{result.title}</p>
                    {result.note && <p className="kt-notice">{result.note}</p>}

                    <p className="kt-muted">
                        These are the current bank records, not recalculated
                        historical exercise scores.
                    </p>

                    {result.records.map(record => (
                        <BankRecordContent key={record.id} record={record} />
                    ))}

                    {!result.records.length && (
                        <p>
                            The report was resolved, but its bank records
                            were removed. Historical reports remain stored.
                        </p>
                    )}
                </>
            )}
        </section>
    );
}

export function KnowledgeResolutionNotice({
    enabled,
    accountKey,
    language,
    onOpen
}) {
    const [notification, setNotification] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const lock = useRef(false);

    useEffect(() => {
        setNotification(null);
        setError("");
    }, [enabled, accountKey]);

    useEffect(() => {
        if (!enabled || notification) return undefined;

        let active = true;

        const poll = async () => {
            if (
                !active ||
                lock.current ||
                document.visibilityState !== "visible"
            ) return;

            lock.current = true;

            try {
                const result = await knowledgeApi("questionNotificationList");
                if (active) setNotification(result.notification);
            } catch (problem) {
                console.warn("Knowledge report notification check:", problem.message);
            } finally {
                lock.current = false;
            }
        };

        const initial = window.setTimeout(poll, 1500);
        const timer = window.setInterval(poll, 30000);
        document.addEventListener("visibilitychange", poll);

        return () => {
            active = false;
            window.clearTimeout(initial);
            window.clearInterval(timer);
            document.removeEventListener("visibilitychange", poll);
        };
    }, [enabled, accountKey, notification]);

    if (!enabled || !notification) return null;

    const finish = async open => {
        if (busy) return;

        setBusy(true);
        setError("");

        try {
            await knowledgeApi("questionNotificationAck", {
                id: notification.id
            });

            if (open) onOpen(notification.reportId);
            setNotification(null);
        } catch (problem) {
            setError(problem.message);
        } finally {
            setBusy(false);
        }
    };

    const zh = language === "zh";

    return createPortal(
        <section
            role="status"
            aria-live="polite"
            style={{
                position: "fixed",
                right: 16,
                top: 100,
                zIndex: 11000,
                width: "min(360px, calc(100vw - 32px))"
            }}
            className="rounded-xl border border-green-300 bg-white p-4 shadow-xl"
        >
            <h2 className="text-sm font-bold text-green-800">
                {zh ? "你的知識測驗報告已處理" : "Your Knowledge Test report was resolved"}
            </h2>

            <p className="mt-2 text-sm text-slate-700">
                {notification.title}
            </p>

            {notification.note && (
                <p className="mt-2 whitespace-pre-wrap text-sm">
                    {notification.note}
                </p>
            )}

            <div className="mt-3 flex flex-wrap gap-2">
                <button
                    type="button"
                    disabled={busy}
                    onClick={() => finish(true)}
                    className="rounded bg-green-700 px-3 py-2 text-sm text-white"
                >
                    {zh ? "查看目前題目" : "View current question"}
                </button>

                <button
                    type="button"
                    disabled={busy}
                    onClick={() => finish(false)}
                    className="rounded border px-3 py-2 text-sm"
                >
                    {zh ? "關閉" : "Dismiss"}
                </button>
            </div>

            {error && (
                <p className="mt-2 text-xs text-red-700">{error}</p>
            )}
        </section>,
        document.body
    );
}