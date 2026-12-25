// Turns a stored answer into readable text for a localized question.
export function formatAnswer(q, answer, language) {
    const none = language === "zh" ? "未作答" : "Not answered";
    if (answer === null || answer === undefined) return none;

    if (q.type === "mc") return q.choices[answer] ?? none;

    if (q.type === "blank") {
        return Array.isArray(answer) ? answer.join(" / ") : String(answer);
    }

    if (q.type === "sequence") {
        return Array.isArray(answer)
            ? answer.map(index => q.items[index]).join(" → ")
            : none;
    }

    return q.left.map((left, index) =>
        `${left} → ${q.right[answer?.[index]] ?? none}`
    ).join("; ");
}

// Correct answer and explanation released by the server after checking.
export function localizeReveal(reveal, language) {
    if (!reveal) return null;
    if (language !== "zh" || !reveal.zh) return reveal;
    return {
        answer: reveal.zh.answer ?? reveal.answer,
        explanation: reveal.zh.explanation ?? reveal.explanation
    };
}
