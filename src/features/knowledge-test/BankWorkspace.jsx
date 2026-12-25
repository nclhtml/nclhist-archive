import React, { useEffect, useRef, useState } from "react";
import { knowledgeApi, TOPICS, topicName } from "./api.js";
import { readWorkbook, downloadWorkbook } from "./workbook.js";
import QuestionPrompt from "./QuestionPrompt.jsx";
import BankEditorPanel, { RecordEditor } from "./BankEditorPanel.jsx";
import { blankRecord, TYPE_LABELS } from "./bankLabels.js";
import {
    QuestionReportQueue,
    BankProofreadingEditor
} from "./KnowledgeQuestionReports.jsx";

const CREATABLE_TYPES = ["mc", "blank", "matching", "event"];

function NewRecordForm({ readOnly, refreshHome, onOpenRecord }) {
    const [topic, setTopic] = useState(TOPICS[0].id);
    const [type, setType] = useState("mc");
    const [round, setRound] = useState(0);
    const [added, setAdded] = useState("");

    return (
        <>
            <section className="kt-card">
                <h2>Add a single question</h2>

                <ol className="kt-steps">
                    <li>Choose the topic and the kind of question.</li>
                    <li>Fill in the English version (Chinese is optional).</li>
                    <li>
                        Press <strong>Add to question bank</strong>. If Active
                        is ticked, students can receive it straight away.
                    </li>
                </ol>

                <p className="kt-muted">
                    Adding many questions at once? Use the Excel import
                    section instead.
                </p>

                <div className="kt-form-grid">
                    <label className="kt-field">
                        Topic
                        <select
                            value={topic}
                            onChange={event => {
                                setTopic(event.target.value);
                                setAdded("");
                            }}
                        >
                            {TOPICS
                                .filter(item => item.id !== "question-type")
                                .map(item => (
                                    <option key={item.id} value={item.id}>
                                        {item.label}
                                    </option>
                                ))}
                        </select>
                    </label>

                    <label className="kt-field">
                        Kind of question
                        <select
                            value={type}
                            onChange={event => {
                                setType(event.target.value);
                                setAdded("");
                            }}
                        >
                            {CREATABLE_TYPES.map(value => (
                                <option key={value} value={value}>
                                    {TYPE_LABELS[value]}
                                </option>
                            ))}
                        </select>
                    </label>
                </div>

                {type === "event" && (
                    <p className="kt-muted">
                        Timeline events are not shown on their own: the
                        system combines several events into chronology
                        questions automatically.
                    </p>
                )}

                {added && (
                    <div className="kt-notice">
                        Added <strong>{added}</strong> to the question bank.
                        <div className="kt-row kt-spaced">
                            <button
                                type="button"
                                className="kt-secondary"
                                onClick={() => onOpenRecord(added)}
                            >
                                Open it in Find &amp; edit
                            </button>
                        </div>
                    </div>
                )}
            </section>

            <RecordEditor
                key={`${topic}:${type}:${round}`}
                mode="create"
                readOnly={readOnly}
                loaded={{ record: blankRecord(topic, type) }}
                onSaved={async id => {
                    setAdded(id);
                    setRound(value => value + 1);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                    await refreshHome();
                }}
            />
        </>
    );
}

function ExcelImport({ busy, run, refreshHome }) {
    const [upload, setUpload] = useState(null);
    const [errors, setErrors] = useState([]);
    const [message, setMessage] = useState("");

    // Every batch in one prepared workbook shares this ID.
    // Retain it after a network interruption.
    const importAuditId = useRef("");

    const validate = async rows => {
        const found = [];
        for (let i = 0; i < rows.length; i += 75) {
            setMessage(`Validating ${Math.min(i + 75, rows.length)} / ${rows.length}…`);
            const result = await knowledgeApi("validate", { rows: rows.slice(i, i + 75) });
            found.push(...result.errors);
        }
        return found;
    };

    const importRows = async () => {
        if (!upload?.length) return;

        const rows = upload;

        if (!importAuditId.current) {
            importAuditId.current = crypto.randomUUID();
        }

        let imported = 0;

        try {
            for (let i = 0; i < rows.length; i += 75) {
                const batch = rows.slice(i, i + 75);
                setMessage(`Importing ${imported} / ${rows.length}…`);
                await knowledgeApi("import", {
                    rows: batch,
                    auditBatchId: importAuditId.current
                });
                imported += batch.length;
            }

            setUpload(null);
            const eventCount = rows.filter(row => row.type === "event").length;

            setMessage(
                `Imported ${imported} records: ` +
                `${imported - eventCount} questions and ${eventCount} Timeline events.`
            );
            await refreshHome();
        } catch (error) {
            setMessage(
                `${imported} questions were confirmed saved before the interruption. ` +
                "You may retry the same import; stable IDs prevent duplicate questions."
            );
            throw error;
        }
    };

    const exportBank = async () => {
        let rows = [];
        let nextOffset = 0;

        while (true) {
            const result = await knowledgeApi("bank", { offset: nextOffset, size: 75 });
            rows.push(...result.rows);
            nextOffset += result.rows.length;

            if (nextOffset >= result.total || !result.rows.length) break;
        }

        await downloadWorkbook(rows, "knowledge-test-bank.xlsx");
    };

    return (
        <>
            <section className="kt-card">
                <h2>Add or update many questions with Excel</h2>

                <ol className="kt-steps">
                    <li>
                        <strong>Get a workbook.</strong> Download the empty
                        template for new questions, or export the current
                        bank to edit existing ones.
                        <div className="kt-row kt-spaced">
                            <button
                                type="button"
                                className="kt-secondary"
                                disabled={busy}
                                onClick={() => run(() => downloadWorkbook([], "knowledge-test-template.xlsx"))}
                            >
                                Download empty template
                            </button>

                            <button
                                type="button"
                                className="kt-secondary"
                                disabled={busy}
                                onClick={() => run(exportBank)}
                            >
                                Export current bank
                            </button>
                        </div>
                    </li>
                    <li>
                        <strong>Fill it in</strong> — by hand, or with the AI
                        prompt builder below.
                        <ul>
                            <li>A row with an existing ID <em>updates</em> that record; a new ID <em>adds</em> one.</li>
                            <li>Set Active to FALSE to hide a record. Deleting a row from the workbook does not delete it from the bank.</li>
                            <li>MC, Blank and Matching sheets are normal questions; the Timeline sheet holds events used for chronology questions.</li>
                        </ul>
                    </li>
                    <li>
                        <strong>Upload and check.</strong> Nothing is saved
                        until you confirm.
                        <label className="kt-field">
                            Upload Excel workbook (.xlsx)
                            <input
                                type="file"
                                accept=".xlsx"
                                disabled={busy}
                                onChange={event => {
                                    const file = event.target.files?.[0];
                                    event.target.value = "";
                                    if (!file) return;

                                    run(async () => {
                                        setUpload(null);
                                        setErrors([]);
                                        const parsed = await readWorkbook(file);

                                        if (parsed.errors.length) {
                                            setErrors(parsed.errors);
                                            setMessage("Please fix the workbook errors.");
                                            return;
                                        }

                                        const found = await validate(parsed.questions);
                                        setErrors(found);
                                        importAuditId.current = crypto.randomUUID();
                                        setUpload(found.length ? null : parsed.questions);
                                        setMessage(found.length
                                            ? "Please fix the workbook errors."
                                            : `${parsed.questions.length} valid question/event records ready for import.`);
                                    });
                                }}
                            />
                        </label>
                    </li>
                    <li><strong>Confirm the import</strong> in the preview that appears.</li>
                </ol>

                {message && <p className="kt-notice">{message}</p>}

                {!!errors.length && (
                    <div className="kt-error">
                        <strong>{errors.length} validation error(s)</strong>
                        <ul>{errors.slice(0, 100).map((error, i) => <li key={i}>{error}</li>)}</ul>
                    </div>
                )}

                {upload && (
                    <div className="kt-import-preview">
                        <h3>
                            Import preview — {upload.length} records:
                            {" "}{upload.filter(row => row.type !== "event").length} questions
                            {" · "}{upload.filter(row => row.type === "event").length} Timeline events
                        </h3>
                        <p className="kt-muted">
                            Showing the first 20. Imports are saved in batches, not as one workbook-wide transaction.
                        </p>
                        <div className="kt-table-wrap">
                            <table>
                                <thead><tr><th>ID</th><th>Topic</th><th>Type</th><th>Question</th></tr></thead>
                                <tbody>
                                    {upload.slice(0, 20).map(q => (
                                        <tr key={q.id}><td>{q.id}</td><td>{topicName(q.topic)}</td><td>{q.type}</td><td>{q.prompt}</td></tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <button disabled={busy} onClick={() => run(importRows)}>Confirm import</button>
                    </div>
                )}
            </section>

            <details className="kt-card kt-prompt-panel">
                <summary>
                    AI prompt builder — generate a workbook of new questions
                </summary>

                <QuestionPrompt />
            </details>
        </>
    );
}

function Maintenance({ busy, run, refreshHome, superadmin }) {
    const [message, setMessage] = useState("");

    const deleteAllDemos = async () => {
        const confirmation = window.prompt(
            "Permanently delete ALL demo questions from the question bank?\n\n" +
            "This deletes records marked Demo = TRUE, including inactive demos.\n" +
            "Real questions and previous exercise reports will not be deleted.\n\n" +
            "Export the bank first if you want a backup.\n\n" +
            "Type DELETE DEMOS to continue."
        );

        if (confirmation !== "DELETE DEMOS") {
            setMessage("Demo deletion cancelled.");
            return;
        }

        let deleted = 0;

        try {
            while (true) {
                setMessage(
                    `Deleting demonstration questions… ${deleted} deletion(s) confirmed.`
                );

                const result = await knowledgeApi("deleteDemos", {
                    confirmation
                });

                deleted += result.deleted || 0;

                if (result.done) break;
            }

            setMessage(
                `Demo cleanup complete. ${deleted} question-bank record(s) deleted. ` +
                "Previous exercise reports and mistake-history snapshots were retained."
            );

            await refreshHome();
        } catch (error) {
            setMessage(
                `${deleted} deletion(s) were confirmed before the interruption. ` +
                "You can safely press Delete all demo questions again to finish. " +
                "Some additional deletions may already have completed."
            );

            throw error;
        }
    };

    const deletePreviousBatch = async () => {
        const entered = window.prompt(
            "Enter the exact batch prefix to delete.\n\n" +
            "Example: WW1-B01\n\n" +
            "This removes questions AND Timeline events whose IDs use " +
            "that batch prefix, including inactive records.\n\n" +
            "Other batches and saved exercise history will not be deleted."
        );

        if (entered === null) return;

        const prefix = entered.trim();

        if (!prefix) {
            setMessage("Batch deletion cancelled: no prefix entered.");
            return;
        }

        const confirmation = window.prompt(
            `Permanently delete question and event batch ${prefix}?\n\n` +
            "Export the bank first if you need a backup.\n" +
            "Deletion happens in batches and cannot be undone here.\n\n" +
            `Type DELETE ${prefix} to continue.`
        );

        if (confirmation !== `DELETE ${prefix}`) {
            setMessage("Batch deletion cancelled.");
            return;
        }

        let deleted = 0;

        try {
            while (true) {
                setMessage(
                    `Deleting ${prefix}… ${deleted} record removal(s) confirmed.`
                );

                const result = await knowledgeApi("deleteBatch", {
                    prefix,
                    confirmation
                });

                deleted += result.deleted || 0;

                if (result.done) break;
            }

            setMessage(
                deleted
                    ? `Deleted ${deleted} question/event records from ${prefix}. ` +
                    "Saved exercise reports and mistake history were retained."
                    : `No indexed records matched ${prefix}. ` +
                    "Check the IDs in the bank. If necessary, rebuild the bank index first."
            );

            await refreshHome();
        } catch (error) {
            setMessage(
                `${deleted} record removal(s) were confirmed before the interruption. ` +
                "Some additional deletions may already have completed. " +
                `You can retry the same ${prefix} deletion to finish.`
            );

            throw error;
        }
    };

    const deleteLegacyCooperation = async () => {
        const confirmation = window.prompt(
            "Permanently delete all questions and timeline events under the retired International Cooperation topic?\n\n" +
            "The two replacement topics and saved exercise history will not be deleted. Export the bank first if you need a backup.\n\n" +
            "Type DELETE LEGACY COOPERATION to continue."
        );
        if (confirmation !== "DELETE LEGACY COOPERATION") return;

        let deleted = 0;
        try {
            while (true) {
                setMessage(`Deleting retired-topic records… ${deleted} removals confirmed.`);
                const result = await knowledgeApi("deleteLegacyCooperation", { confirmation });
                deleted += result.deleted;
                if (result.done) break;
            }
        } catch (error) {
            setMessage(`${deleted} removals confirmed before the interruption. Retry to delete any remaining records.`);
            throw error;
        }

        setMessage(`Deleted ${deleted} retired International Cooperation records. Saved exercises were retained.`);
        await refreshHome();
    };

    return (
        <section className="kt-card">
            <h2>Maintenance</h2>

            <p className="kt-muted">
                Rarely needed. To hide a single question, deactivate it in
                Find &amp; edit instead of deleting it.
            </p>

            {message && <p className="kt-notice">{message}</p>}

            <div className="kt-maintenance">
                <div>
                    <h3>Rebuild bank index</h3>
                    <p className="kt-muted">
                        Use if question counts look wrong or new records do
                        not appear in tests. Safe to run at any time.
                    </p>
                    <button
                        type="button"
                        className="kt-secondary"
                        disabled={busy}
                        onClick={() => run(async () => {
                            const result = await knowledgeApi("reindexBank");

                            setMessage(
                                `Indexed ${result.indexed} question/event records. ` +
                                `${result.legacySequences} legacy sequencing records ` +
                                "were retained but will not be selected for new exercises."
                            );

                            await refreshHome();
                        })}
                    >
                        Rebuild bank index
                    </button>
                </div>

                <div>
                    <h3>Delete an imported batch</h3>
                    <p className="kt-muted">
                        Permanently removes every record whose ID starts
                        with a batch prefix such as WW1-B01. Cannot be undone.
                    </p>
                    <button
                        type="button"
                        className="kt-danger"
                        disabled={busy}
                        onClick={() => run(deletePreviousBatch)}
                    >
                        Delete a batch…
                    </button>
                </div>

                <div>
                    <h3>Delete demo questions</h3>
                    <p className="kt-muted">
                        Permanently removes all records marked Demo = TRUE.
                    </p>
                    <button
                        type="button"
                        className="kt-danger"
                        disabled={busy}
                        onClick={() => run(deleteAllDemos)}
                    >
                        Delete all demo questions…
                    </button>
                </div>

                {superadmin && (
                    <div>
                        <h3>Remove retired International Cooperation records</h3>
                        <p className="kt-muted">
                            Deletes questions and events from the old topic only.
                            Replace old assignments, schedules and presets using the new topics.
                        </p>
                        <button
                            type="button"
                            className="kt-danger"
                            disabled={busy}
                            onClick={() => run(deleteLegacyCooperation)}
                        >
                            Delete retired-topic records…
                        </button>
                    </div>
                )}
            </div>
        </section>
    );
}

export default function BankWorkspace({
    busy,
    run,
    refreshHome,
    readOnly = false,
    superadmin = false,
    reportId = "",
    initialEditId = "",
    auditId = "",
    onClearLink
}) {
    const [section, setSection] = useState(
        reportId
            ? "reports"
            : initialEditId || auditId || !superadmin
                ? "browse"
                : "reports"
    );
    const [reportCount, setReportCount] = useState(null);
    const [reportBankId, setReportBankId] = useState("");
    const [editId, setEditId] = useState(initialEditId);
    const [browseRound, setBrowseRound] = useState(0);
    const [showAudit, setShowAudit] = useState(Boolean(auditId));
    const [seenLinks, setSeenLinks] = useState({
        reportId,
        initialEditId,
        auditId
    });

    // Follow new deep links (e.g. clicked in the superadmin log).
    if (
        seenLinks.reportId !== reportId ||
        seenLinks.initialEditId !== initialEditId ||
        seenLinks.auditId !== auditId
    ) {
        setSeenLinks({ reportId, initialEditId, auditId });

        if (reportId) {
            setSection("reports");
        } else if (initialEditId) {
            setEditId(initialEditId);
            setSection("browse");
        }

        setShowAudit(Boolean(auditId));
        if (auditId) setSection("browse");
    }

    useEffect(() => {
        if (!superadmin) return undefined;

        let active = true;

        knowledgeApi("questionReportList", {})
            .then(result => {
                if (!active) return;

                const count = result.records.length;
                setReportCount({ count, more: Boolean(result.next) });

                // With nothing to review, start on the search page instead.
                if (!count && !reportId) {
                    setSection(previous => previous === "reports" ? "browse" : previous);
                }
            })
            .catch(problem => {
                console.warn("Knowledge report count:", problem.message);
            });

        return () => {
            active = false;
        };
    }, [superadmin, reportId]);

    const sections = [
        superadmin && {
            id: "reports",
            label: reportCount
                ? `Student reports (${reportCount.count}${reportCount.more ? "+" : ""})`
                : "Student reports",
            alert: Boolean(reportCount?.count)
        },
        { id: "browse", label: "Find & edit" },
        !readOnly && { id: "add", label: "Add a question" },
        !readOnly && { id: "import", label: "Excel import / export" },
        !readOnly && { id: "maintenance", label: "Maintenance" }
    ].filter(Boolean);

    const go = id => {
        setSection(id);
        setShowAudit(false);
        setEditId("");
        if (id !== "reports") setReportBankId("");
        if (reportId || auditId || initialEditId) onClearLink?.();
    };

    const openRecord = id => {
        go("browse");
        setEditId(id);
        setBrowseRound(value => value + 1);
    };

    return (
        <>
            <nav className="kt-subnav" aria-label="Question bank sections">
                {sections.map(item => (
                    <button
                        key={item.id}
                        type="button"
                        className={[
                            section === item.id ? "active" : "",
                            item.alert ? "alert" : ""
                        ].join(" ")}
                        aria-current={section === item.id ? "page" : undefined}
                        onClick={() => go(item.id)}
                    >
                        {item.label}
                    </button>
                ))}
            </nav>

            {section === "reports" && superadmin && (
                <QuestionReportQueue
                    key={reportBankId || "all"}
                    busy={busy}
                    run={run}
                    refreshHome={refreshHome}
                    initialReportId={reportId}
                    bankId={reportBankId}
                    onClearBankFilter={() => setReportBankId("")}
                    onLeaveReport={() => {
                        if (reportId) onClearLink?.();
                    }}
                    onCountChange={(count, more) =>
                        setReportCount({ count, more })
                    }
                />
            )}

            {section === "browse" && showAudit && auditId && (
                <>
                    <button
                        type="button"
                        className="kt-link"
                        onClick={() => go("browse")}
                    >
                        ← Back to Find &amp; edit
                    </button>
                    <BankProofreadingEditor
                        key={auditId}
                        auditId={auditId}
                        busy={busy}
                        run={run}
                        refreshHome={refreshHome}
                    />
                </>
            )}

            {section === "browse" && !showAudit && (
                <BankEditorPanel
                    key={`${editId}:${browseRound}`}
                    busy={busy}
                    run={run}
                    refreshHome={refreshHome}
                    readOnly={readOnly}
                    initialId={editId}
                    onReviewReports={superadmin
                        ? id => {
                            setReportBankId(id);
                            setSection("reports");
                        }
                        : null}
                />
            )}

            {section === "add" && !readOnly && (
                <NewRecordForm
                    readOnly={readOnly}
                    refreshHome={refreshHome}
                    onOpenRecord={openRecord}
                />
            )}

            {section === "import" && !readOnly && (
                <ExcelImport busy={busy} run={run} refreshHome={refreshHome} />
            )}

            {section === "maintenance" && !readOnly && (
                <Maintenance busy={busy} run={run} refreshHome={refreshHome} superadmin={superadmin} />
            )}
        </>
    );
}
