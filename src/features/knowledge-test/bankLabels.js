export const REPORT_REASONS = [
    ["wrong-question", "Wrong question / historical information", "題目／歷史資料錯誤"],
    ["wrong-answer", "Wrong answer", "答案錯誤"],
    ["english-wording", "English wording problem", "英文表述問題"],
    ["chinese-translation", "Chinese translation problem", "中文翻譯問題"],
    ["wrong-explanation", "Wrong explanation", "解釋錯誤"],
    ["other", "Other issue", "其他問題"]
];

export function reasonLabel(value) {
    return REPORT_REASONS.find(([key]) => key === value)?.[1] || value;
}

export const TYPE_LABELS = {
    mc: "Multiple choice",
    blank: "Fill in the blank",
    matching: "Matching",
    sequence: "Sequencing (legacy)",
    event: "Timeline event"
};

// Student-facing visibility of a bank record.
export function recordVisibility(record) {
    if (record.reportHold) {
        return {
            label: "Hidden — reported",
            tone: "held",
            help: "A student reported this record. It is hidden from new tests until every open report on it is resolved."
        };
    }

    if (!record.active) {
        return {
            label: "Inactive",
            tone: "inactive",
            help: "Turned off by an administrator. Students never receive it."
        };
    }

    return {
        label: "Visible to students",
        tone: "active",
        help: "Students can receive this record in new tests."
    };
}

export function blankRecord(topic, type) {
    const base = {
        topic,
        type,
        subtopic: "",
        prompt: "",
        explanation: "",
        active: true,
        demo: false
    };

    if (type === "mc") return { ...base, choices: ["", "", "", ""], answer: 0 };
    if (type === "blank") return { ...base, answer: [""] };
    if (type === "matching") {
        return { ...base, left: ["", ""], right: ["", ""], answer: [0, 1] };
    }
    if (type === "event") return { ...base, year: "" };

    return base;
}
