"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { scheduledUnlock, extraPracticeExams, buildTierUnlockEmail } = require("./tier-unlock-email.cjs");

const today = "2026-12-29T00:05";
const earlier = "2026-12-28T15:00";

test("coalesces due cumulative tiers and excludes access already held or not yet unlocked", () => {
    const rules = {
        1: { date: earlier, emailSent: true },
        2: { immediate: true },
        3: { date: today },
        5: { date: today },
        6: { date: "2026-12-29T00:06" }
    };
    assert.deepEqual(scheduledUnlock("student", rules, today), {
        previousTier: 2,
        currentTier: 5,
        tierIds: ["3", "5"],
        shouldNotify: true
    });
});

test("does not re-notify for a lower tier or grant internal exams to DSE-only accounts", () => {
    const covered = scheduledUnlock("student", {
        3: { date: today },
        5: { date: earlier, emailSent: true }
    }, today);
    assert.deepEqual(covered.tierIds, ["3"]);
    assert.equal(covered.shouldNotify, false);

    const restricted = scheduledUnlock("dse_only", {
        3: { date: today },
        dse_view: { date: today }
    }, today);
    assert.equal(restricted.previousTier, restricted.currentTier);
    assert.deepEqual(restricted.tierIds, ["3", "dse_view"]);
    assert.equal(restricted.shouldNotify, true);
});

test("lists only newly accessible internal school exams that are not linked to assessments", () => {
    const exam = { origin: "Internal School Exam", tier: "4", title: "S4 History Exam" };
    const archives = [
        { ...exam, id: "s4_paper_1" },
        { ...exam, id: "s3_paper", tier: "2" },
        { ...exam, id: "future", tier: 6 },
        { ...exam, id: "quiz", origin: "Quiz" },
        { ...exam, id: "linked_full" },
        { ...exam, id: "linked_question", subQuestions: [{ id: "part_1" }] },
        { ...exam, id: "invalid_tier", tier: "4x" },
        { ...exam, id: "versioned", versionFamilyId: "exam-family" },
        { ...exam, id: "the_other_new_paper", tier: 3, year: 2026 }
    ];
    const assessments = [
        { linkedDocId: "linked_full" },
        { sectionsConfig: [{ linkedDocId: "linked_question_part_1" }] }
    ];
    const unlock = scheduledUnlock("student", {
        2: { date: earlier, emailSent: true },
        4: { date: today }
    }, today);

    assert.deepEqual(
        extraPracticeExams(archives, assessments, unlock).map(exam => exam.id),
        ["the_other_new_paper", "s4_paper_1"]
    );
});

test("builds Traditional Chinese and fallback English emails with safe, exact archive preview links", () => {
    const exam = { id: "s4_試卷&1", title: "<S4> & 試卷", year: 2026, paperType: "Paper 1 (DBQ)" };
    const message = buildTierUnlockEmail("zh", [exam]);
    assert.match(message.subject, /溫習資料已更新/);
    assert.match(message.html, /lang="zh-Hant"/);
    assert.match(message.html, /額外練習/);
    const paperLink = /<li><a href="([^"]+)">([^<]+)<\/a>/;
    const [, link, title] = message.html.match(paperLink);
    const english = buildTierUnlockEmail("en", [exam]);
    assert.equal(title, "&lt;S4&gt; &amp; 試卷");
    assert.deepEqual(english.html.match(paperLink).slice(1), [link, title]);
    assert.match(message.text, /- <S4> & 試卷 \(2026 · 卷一（資料題）\): /);
    assert.match(english.text, /- <S4> & 試卷 \(2026 · Paper 1 \(DBQ\)\): /);
    const href = new URL(link);
    assert.equal(href.origin, "https://nclhist.netlify.app");
    assert.equal(href.pathname, "/");
    assert.deepEqual([...href.searchParams], [["viewId", exam.id]]);
    assert.ok(message.text.includes(href.href));

    const fallback = buildTierUnlockEmail(undefined, []);
    assert.match(fallback.html, /lang="en"/);
    assert.match(fallback.text, /No new internal school exam papers/);
    assert.doesNotMatch(fallback.html, /viewId/);
});
