"use strict";

const { ruleUnlocked } = require("./archive-tier-rules.cjs");

const ARCHIVE_URL = "https://nclhist.netlify.app/";

function scheduledUnlock(role, rules, now) {
    const pending = rule => (
        rule?.date && !rule.immediate && !rule.emailSent && ruleUnlocked(rule, now)
    );
    const tierIds = [];
    let previousTier = 0;
    let currentTier = 0;

    for (let tier = 1; tier <= 10; tier++) {
        const rule = rules[tier];
        if (!ruleUnlocked(rule, now)) continue;

        currentTier = tier;
        if (pending(rule)) {
            tierIds.push(String(tier));
        } else {
            previousTier = tier;
        }
    }

    if (pending(rules.dse_view)) tierIds.push("dse_view");

    // These roles do not gain access to internal exams through numbered tiers.
    if (role === "dse_only" || role === "admin") previousTier = currentTier;

    return {
        tierIds,
        previousTier,
        currentTier,
        shouldNotify: currentTier > previousTier || tierIds.includes("dse_view")
    };
}

function extraPracticeExams(archives, assessments, { previousTier, currentTier }) {
    const linkedIds = new Set(assessments.flatMap(assessment => [
        assessment.linkedDocId,
        ...(Array.isArray(assessment.sectionsConfig)
            ? assessment.sectionsConfig.map(section => section?.linkedDocId)
            : [])
    ]));

    return archives.filter(archive => {
        const tier = Number(archive.tier);
        return archive.origin === "Internal School Exam" &&
            Number.isInteger(tier) && tier > previousTier && tier <= currentTier && tier < 10 &&
            // Internal school exams do not support version management.
            !Object.hasOwn(archive, "versionFamilyId") &&
            !linkedIds.has(archive.id) &&
            !(archive.subQuestions || []).some(child => linkedIds.has(`${archive.id}_${child.id}`));
    }).sort((a, b) =>
        (Number(b.year) || 0) - (Number(a.year) || 0) ||
        String(a.title || "").localeCompare(String(b.title || ""))
    );
}

const copy = {
    en: {
        subject: "History Archive: Your revision materials have been updated",
        greeting: "Dear Student,",
        update: "Your access to revision materials in the History Archive has been updated.",
        practiceHeading: "Newly unlocked internal school exam papers",
        recommendation: "Try these papers as extra practice before your next test or exam.",
        empty: "No new internal school exam papers are available as extra practice in this update.",
        instructions: "Sign in with your usual account. Each paper link opens its preview in Archive Search.",
        archive: "Open Archive Search",
        closing: "Best regards,",
        team: "The History Archive Team",
        untitled: "Internal school exam paper"
    },
    zh: {
        subject: "歷史資料庫：你的溫習資料已更新",
        greeting: "同學你好：",
        update: "你在歷史資料庫可查閱的溫習資料已更新。",
        practiceHeading: "新開放的校內試題",
        recommendation: "建議你在下次測驗或考試前，選做以下試題作額外練習。",
        empty: "本次更新沒有新增可作額外練習的校內試題。",
        instructions: "請使用你平時登入的帳戶。點擊試題名稱，即可在資料庫搜尋頁預覽試題。",
        archive: "開啟資料庫搜尋",
        closing: "祝學習順利！",
        team: "歷史資料庫團隊",
        untitled: "校內試題"
    }
};

const chinesePaperTypes = new Map([
    ["Paper 1 (DBQ)", "卷一（資料題）"],
    ["Paper 2 (Essay)", "卷二（論述題）"]
]);

function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
}

function buildTierUnlockEmail(language, exams) {
    const lang = language === "zh" ? "zh-Hant" : "en";
    const words = lang === "en" ? copy.en : copy.zh;
    const papers = exams.map(exam => {
        const url = new URL(ARCHIVE_URL);
        url.searchParams.set("viewId", exam.id);
        const paperType = lang === "en" ? exam.paperType : chinesePaperTypes.get(exam.paperType);
        return {
            url: url.href,
            title: exam.title || words.untitled,
            details: [exam.year, paperType].filter(Boolean).join(" · ")
        };
    });

    const practiceHtml = papers.length
        ? `<p><strong>${words.practiceHeading}</strong></p>
        <p>${words.recommendation}</p>
        <ul>${papers.map(paper =>
            `<li><a href="${escapeHtml(paper.url)}">${escapeHtml(paper.title)}</a>${
                paper.details ? ` (${escapeHtml(paper.details)})` : ""
            }</li>`
        ).join("")}</ul>`
        : `<p>${words.empty}</p>`;
    const practiceText = papers.length
        ? [words.practiceHeading, words.recommendation,
            ...papers.map(paper =>
                `- ${paper.title}${paper.details ? ` (${paper.details})` : ""}: ${paper.url}`
            )].join("\n")
        : words.empty;

    return {
        subject: words.subject,
        text: [words.greeting, words.update, practiceText, words.instructions,
            `${words.archive}: ${ARCHIVE_URL}`, words.closing, words.team].join("\n\n"),
        html: `<div lang="${lang}" style="font-family: Arial, sans-serif; color: #333; line-height: 1.6;">
        <p>${words.greeting}</p>
        <p>${words.update}</p>
        ${practiceHtml}
        <p>${words.instructions}</p>
        <p><a href="${ARCHIVE_URL}">${words.archive}</a></p>
        <p>${words.closing}<br><strong>${words.team}</strong></p>
        </div>`
    };
}

module.exports = { scheduledUnlock, extraPracticeExams, buildTierUnlockEmail };
