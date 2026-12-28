"use strict";

function hongKongNow() {
    const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Hong_Kong",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23"
    }).formatToParts(new Date());

    const values = Object.fromEntries(
        parts.map(part => [part.type, part.value])
    );

    return (
        `${values.year}-${values.month}-${values.day}` +
        `T${values.hour}:${values.minute}`
    );
}

function ruleUnlocked(rawRule, now) {
    const rule = typeof rawRule === "string"
        ? { date: rawRule, immediate: false }
        : rawRule;

    if (!rule || typeof rule !== "object") return false;
    if (rule.immediate === true) return true;

    return (
        typeof rule.date === "string" &&
        /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2})?$/.test(rule.date) &&
        rule.date <= now
    );
}

module.exports = { hongKongNow, ruleUnlocked };
