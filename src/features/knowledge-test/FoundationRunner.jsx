import React, { useState } from "react";
import { useLanguage } from "../../LanguageContext.jsx";
import useCloudAnswers from "./useCloudAnswers.js";
import { knowledgeApi } from "./api.js";
import { localizeQuestion, localizedTopic } from "./quizLanguage.js";
import { formatAnswer, localizeReveal } from "./answerDisplay.js";

function complete(q, value) {
    if (q.type === "mc") {
        return Number.isInteger(value) &&
            value >= 0 &&
            value < q.choices.length;
    }

    if (q.type === "blank") {
        return typeof value === "string" && value.trim().length > 0;
    }

    if (!Array.isArray(value)) return false;

    const length = q.type === "matching" ? q.left.length : q.items.length;
    const maximum = q.type === "matching" ? q.right.length : q.items.length;

    return value.length === length &&
        value.every(index =>
            Number.isInteger(index) && index >= 0 && index < maximum
        ) &&
        new Set(value).size === length;
}

export default function FoundationRunner({
    attempt,
    busy,
    run,
    onFinish,
    onExit
}) {
    const { language } = useLanguage();
    const tr = (en, zh) => language === "zh" ? zh : en;

    const {
        answers,
        feedback,
        reveals,
        pendingGradeId,
        updateAnswer,
        save,
        saveStatus,
        getRevision
    } = useCloudAnswers(attempt);

    const [position, setPosition] = useState(0);

    const rawQuestion = attempt.questions[position];
    const q = rawQuestion
        ? localizeQuestion(rawQuestion, language)
        : null;

    if (!q) {
        return (
            <section className="kt-card">
                {tr("No questions are available.", "沒有可用題目。")}
            </section>
        );
    }

    const value = answers[q.id];
    const checked = Object.hasOwn(feedback, q.id);
    const reveal = localizeReveal(reveals[q.id], language);

    const answered = attempt.questions.filter(question =>
        Object.hasOwn(feedback, question.id)
    ).length;

    const update = next => updateAnswer(q.id, next);
    const check = next => run(() => save({ questionId: q.id, value: next }));

    const move = next => run(async () => {
        await save();
        setPosition(next);
    });

    const sequence = q.type === "sequence"
        ? (
            Array.isArray(value) && value.length
                ? value
                : q.items.map((_, index) => index)
        )
        : [];

    const moveItem = (index, direction) => {
        const target = index + direction;
        if (target < 0 || target >= sequence.length) return;

        const next = [...sequence];
        [next[index], next[target]] = [next[target], next[index]];
        update(next);
    };

    const typeLabel = q.generatedKind === "yearMatching"
        ? tr("Year matching", "年份配對")
        : {
            mc: tr("Multiple choice", "選擇題"),
            blank: tr("Fill in the blank", "填充題"),
            matching: tr("Matching", "配對題"),
            sequence: tr("Chronological sequencing", "時序排列")
        }[q.type];

    return (
        <section className="kt-card kt-runner">
            <div className="kt-row kt-between">
                <div>
                    <p className="kt-eyebrow">
                        {attempt.preview
                            ? tr("Administrator preview", "管理員預覽")
                            : tr("Knowledge practice", "歷史基礎知識練習")}
                    </p>

                    <h2>{attempt.title}</h2>
                </div>

                <div className="kt-row">
                    <button
                        type="button"
                        className="kt-secondary"
                        disabled={busy}
                        onClick={() => run(async () => {
                            await save();
                            await onExit();
                        })}
                    >
                        {tr("Save and exit", "儲存並離開")}
                    </button>

                    <button
                        type="button"
                        className="kt-danger"
                        disabled={busy}
                        onClick={() => {
                            if (!window.confirm(tr(
                                "Abandon this unfinished exercise? It will not count towards completion. Submitted reports will not be deleted.",
                                "放棄這份未完成練習？它不會計入完成次數，已提交的報告不會被刪除。"
                            ))) return;

                            run(async () => {
                                // Do not save first: failed saving must
                                // never prevent abandonment.
                                await knowledgeApi("abandon", {
                                    id: attempt.id,
                                    expectedUid: attempt.uid
                                });

                                await onExit();
                            });
                        }}
                    >
                        {tr("Abandon and return", "放棄並返回")}
                    </button>
                </div>
            </div>

            <p className="kt-notice">
                {attempt.assignmentId
                    ? (
                        attempt.testAssignment
                            ? tr(
                                "TEST ASSIGNMENT: this exercise is linked to your administrator test assignment. No real student assignment is affected.",
                                "測試功課：此練習已連結至你的管理員測試功課，不會影響任何學生的正式功課。"
                            )
                            : tr(
                                "ASSIGNED PRACTICE: this exercise counts towards your assignment when submitted. Late work also counts, but is labelled late. An ended or completed assignment no longer accepts further answers or submissions.",
                                "指定練習：提交後會計入功課完成次數。遲交亦會計入，但會標示為遲交。已結束或已完成的功課不再接受新的答案或提交。"
                            )
                    )
                    : tr(
                        "SELF-PRACTICE: this exercise is not linked to an assignment and will not count towards compulsory assigned work.",
                        "自行練習：此練習未連結至任何功課，不會計入指定功課。"
                    )}
            </p>

            {attempt.topics?.includes("question-type") ? (
                <p className="kt-notice">
                    {tr(
                        "Essay question type recognition: choose the question type that best matches the decisive analytical task. Do not answer the historical essay itself. Each exercise has 20 multiple-choice questions, with all 11 options kept in a fixed order.",
                        "論述題題型辨識：選擇最符合題目關鍵分析要求的題型，毋須回答歷史論述題本身。每份練習有20道選擇題，11個選項的次序固定。"
                    )}
                </p>
            ) : (
                <p className="kt-muted">
                    {tr(
                        "New exercises: 14 foundation questions, 3 sequencing questions and 3 year-matching questions.",
                        "新練習：14題基礎知識、3題時序排列及3題年份配對。"
                    )}
                </p>
            )}

            {attempt.questions.length < 20 && (
                <p className="kt-notice">
                    {tr(
                        "This older short exercise does not count as a compulsory 20-question assignment.",
                        "這份舊版短練習不計作20題的指定功課。"
                    )}
                </p>
            )}

            <div className="kt-row kt-between">
                <span>
                    {tr(
                        `Question ${position + 1} of ${attempt.questions.length}`,
                        `第 ${position + 1} 題，共 ${attempt.questions.length} 題`
                    )}
                </span>

                <span>
                    {tr(`${answered} answered`, `已回答 ${answered} 題`)}
                </span>
            </div>

            <div className="kt-row kt-between">
                <p className="kt-muted" role="status">
                    {tr("Cloud save status", "雲端儲存狀態")}: {saveStatus}
                </p>

                <button
                    type="button"
                    className="kt-secondary"
                    disabled={busy}
                    onClick={() => run(save)}
                >
                    {tr("Save now / retry", "立即儲存／重試")}
                </button>
            </div>

            <progress value={answered} max={attempt.questions.length} />

            <p className="kt-notice">
                {tr(
                    "Selecting a multiple-choice answer submits it immediately. For other questions, press Check answer when ready. You’ll see whether you were right straight away and can’t change a checked answer. Submit the full exercise at the end.",
                    "選擇選擇題答案後會立即提交。其他題型請在準備好後按「核對答案」。你會立即知道答對與否，已核對的答案不能更改。完成後請提交整份練習。"
                )}
            </p>

            <div
                className="kt-question-nav"
                aria-label={tr("Question navigation", "題目導覽")}
            >
                {attempt.questions.map((question, index) => (
                    <button
                        key={question.id}
                        type="button"
                        disabled={busy}
                        className={[
                            index === position ? "current" : "",
                            Object.hasOwn(feedback, question.id) ? "answered" : ""
                        ].join(" ")}
                        aria-label={tr(
                            `Question ${index + 1}`,
                            `第 ${index + 1} 題`
                        )}
                        aria-current={index === position ? "step" : undefined}
                        onClick={() => move(index)}
                    >
                        {index + 1}
                    </button>
                ))}
            </div>

            <div className="kt-row">
                {(q.topicIds || [q.topic]).map(topic => (
                    <span className="kt-tag" key={topic}>
                        {localizedTopic(topic, language)}
                    </span>
                ))}

                <span className="kt-tag">{typeLabel}</span>

                {q.demo && (
                    <span className="kt-tag">
                        {tr("DEMONSTRATION ONLY", "僅供示範")}
                    </span>
                )}
            </div>

            {q.translationMissing && (
                <p className="kt-notice kt-spaced">
                    此題尚未有完整中文翻譯，暫時顯示英文版本。
                </p>
            )}

            {!!q.reviewEvents?.length && (
                <p className="kt-notice kt-spaced">
                    {tr("Previous event mistakes: ", "曾答錯的事件：")}
                    {q.reviewEvents.map(event =>
                        language === "zh"
                            ? event.nameZh || event.name
                            : event.name
                    ).join(" / ")}
                </p>
            )}

            <h3 className="kt-question-title">{q.prompt}</h3>

            <fieldset disabled={busy || checked || pendingGradeId === q.id} className="kt-answer-fieldset">
                <legend className="kt-sr-only">
                    {tr("Your answer", "你的答案")}
                </legend>

                {q.type === "mc" && (
                    <div className="kt-options">
                        {q.choices.map((choice, index) => (
                            <label
                                key={index}
                                className={value === index ? "selected" : ""}
                            >
                                <input
                                    type="radio"
                                    name={q.id}
                                    checked={value === index}
                                    onChange={() => check(index)}
                                />

                                <span className="kt-option-letter">
                                    {String.fromCharCode(65 + index)}
                                </span>

                                <span>{choice}</span>
                            </label>
                        ))}
                    </div>
                )}

                {q.type === "blank" && (
                    <label className="kt-field">
                        {tr("Type your answer", "輸入答案")}

                        <input
                            type="text"
                            maxLength={400}
                            autoComplete="off"
                            value={typeof value === "string" ? value : ""}
                            onChange={event => update(event.target.value)}
                        />
                    </label>
                )}

                {q.type === "matching" && (
                    <>
                        {q.right.length > q.left.length && (
                            <p className="kt-muted">
                                {tr(
                                    `${q.left.length} items and ${q.right.length} options. Some options are not used.`,
                                    `${q.left.length}個配對項目，${q.right.length}個選項。部分選項不會使用。`
                                )}
                            </p>
                        )}

                        <div className="kt-matching">
                            {q.left.map((left, index) => {
                                const matches = Array.isArray(value)
                                    ? value
                                    : q.left.map(() => null);

                                return (
                                    <label key={index}>
                                        <span>{left}</span>

                                        <select
                                            value={matches[index] ?? ""}
                                            onChange={event => {
                                                const next = [...matches];

                                                next[index] = event.target.value === ""
                                                    ? null
                                                    : Number(event.target.value);

                                                update(next);
                                            }}
                                        >
                                            <option value="">
                                                {tr("Choose a match", "選擇配對")}
                                            </option>

                                            {q.right.map((right, rightIndex) => (
                                                <option
                                                    key={rightIndex}
                                                    value={rightIndex}
                                                    disabled={matches.some((v, i) =>
                                                        i !== index && v === rightIndex
                                                    )}
                                                >
                                                    {right}
                                                </option>
                                            ))}
                                        </select>
                                    </label>
                                );
                            })}
                        </div>
                    </>
                )}

                {q.type === "sequence" && (
                    <>
                        <p className="kt-muted">
                            {tr(
                                "Use the arrows to arrange the events from earliest to latest.",
                                "使用箭嘴，將事件由最早至最遲排列。"
                            )}
                        </p>

                        <ol className="kt-sequence">
                            {sequence.map((item, index) => (
                                <li key={item}>
                                    <span>{index + 1}. {q.items[item]}</span>

                                    <div>
                                        <button
                                            type="button"
                                            className="kt-secondary"
                                            disabled={index === 0}
                                            aria-label={tr(
                                                `Move ${q.items[item]} up`,
                                                `將「${q.items[item]}」上移`
                                            )}
                                            onClick={() => moveItem(index, -1)}
                                        >
                                            ↑
                                        </button>

                                        <button
                                            type="button"
                                            className="kt-secondary"
                                            disabled={index === sequence.length - 1}
                                            aria-label={tr(
                                                `Move ${q.items[item]} down`,
                                                `將「${q.items[item]}」下移`
                                            )}
                                            onClick={() => moveItem(index, 1)}
                                        >
                                            ↓
                                        </button>
                                    </div>
                                </li>
                            ))}
                        </ol>

                    </>
                )}

                {!checked && (q.type !== "mc" || complete(q, value)) && (
                    <button
                        type="button"
                        disabled={!complete(q, q.type === "sequence" ? sequence : value)}
                        onClick={() => check(q.type === "sequence" ? sequence : value)}
                    >
                        {tr("Check answer", "核對答案")}
                    </button>
                )}
            </fieldset>

            <div role="status">
                {checked && (
                    <div className={`kt-review ${feedback[q.id] ? "is-correct" : "is-wrong"}`}>
                        <strong>{feedback[q.id] ? tr("Correct", "答對了") : tr("Incorrect", "答錯了")}</strong>

                        {reveal && (
                            <p>
                                <strong>{tr("Correct answer: ", "正確答案：")}</strong>
                                {formatAnswer(q, reveal.answer, language)}
                            </p>
                        )}

                        {reveal?.explanation && (
                            <p className="kt-explanation">{reveal.explanation}</p>
                        )}
                    </div>
                )}
            </div>

            <div className="kt-row kt-between kt-spaced">
                <button
                    className="kt-secondary"
                    disabled={busy || position === 0}
                    onClick={() => move(position - 1)}
                >
                    {tr("Previous", "上一題")}
                </button>

                {position < attempt.questions.length - 1 ? (
                    <button
                        disabled={busy}
                        onClick={() => move(position + 1)}
                    >
                        {tr("Next question", "下一題")}
                    </button>
                ) : (
                    <button
                        disabled={busy || answered !== attempt.questions.length}
                        onClick={() => run(async () => {
                            await save();

                            const result = await knowledgeApi("submit", {
                                id: attempt.id,
                                expectedRevision: getRevision()
                            });

                            onFinish(result);
                        })}
                    >
                        {tr("Submit exercise", "提交練習")}
                    </button>
                )}
            </div>

            {position === attempt.questions.length - 1 &&
                answered !== attempt.questions.length && (
                    <p className="kt-muted">
                        {tr(
                            "Check every answer before submitting.",
                            "請核對所有答案後再提交。"
                        )}
                    </p>
                )}
        </section>
    );
}