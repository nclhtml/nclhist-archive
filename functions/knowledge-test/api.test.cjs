"use strict";

const assert = require("node:assert/strict");
const { beforeEach, test } = require("node:test");

const records = new Map();
const root = "kt_private/main";
const student = "student@example.test";
const attemptPath = `${root}/users/${student}/attempts/exercise`;
const catalogPath = `${root}/state/catalog`;
const holdsPath = `${root}/state/bankHolds`;

function document(path) {
    const ref = {
        path,
        id: path.split("/").at(-1),
        collection: name => collection(`${path}/${name}`),
        get: async () => {
            const value = structuredClone(records.get(path));
            return { ref, id: ref.id, exists: value !== undefined, data: () => value };
        }
    };
    return ref;
}

function collection(path) {
    return {
        doc: id => document(`${path}/${id}`),
        where(field, operator, value) {
            assert.equal(operator, "==");
            return {
                limit: count => ({
                    async get() {
                        const docs = await Promise.all([...records]
                            .filter(([key, record]) => key.startsWith(`${path}/`) &&
                                !key.slice(path.length + 1).includes("/") &&
                                record[field] === value)
                            .slice(0, count)
                            .map(([key]) => document(key).get()));
                        return { docs, size: docs.length };
                    }
                })
            };
        }
    };
}

const db = {
    collection,
    async runTransaction(work) {
        const writes = [];
        const result = await work({
            get: ref => ref.get(),
            getAll: (...refs) => Promise.all(refs.map(ref => ref.get())),
            set: (ref, value) => writes.push(() => records.set(ref.path, value)),
            update: (ref, value) => writes.push(() => records.set(ref.path, {
                ...records.get(ref.path), ...value
            })),
            delete: ref => writes.push(() => records.delete(ref.path))
        });
        writes.forEach(write => write());
        return result;
    }
};

const adminPath = require.resolve("firebase-admin");
const savedAdmin = require.cache[adminPath];
require.cache[adminPath] = { exports: { firestore: () => db } };
const { knowledgeApi } = require("./api.cjs");
if (savedAdmin) require.cache[adminPath] = savedAdmin;
else delete require.cache[adminPath];

function call(action, payload, email = student) {
    return knowledgeApi.run({ action, ...payload }, {
        auth: { uid: email === student ? "student-uid" : "superadmin-uid",
            token: { email, email_verified: true } }
    });
}

function asSuperadmin(action, payload) {
    return call(action, payload, "clng@ktls.edu.hk");
}

beforeEach(() => {
    records.clear();
    records.set(`user_roles/${student}`, { role: "student" });
});

test("checks and locks answers, including wrong answers, without exposing answer keys", async () => {
    records.set(attemptPath, {
        id: "exercise", email: student, uid: "student-uid", status: "active", preview: true,
        questions: [
            { id: "mc", type: "mc", choices: ["A", "B"], answer: 0 },
            { id: "blank", type: "blank", answer: ["Treaty"], zh: { answer: ["條約"] } }
        ]
    });
    const first = {
        id: "exercise", saveId: "first", expectedRevision: 0,
        answers: { mc: 1 }, gradeQuestionId: "mc"
    };
    const checked = await call("save", first);
    assert.deepEqual(checked.feedback, { mc: false });
    assert.deepEqual(checked.reveals, { mc: { answer: 0 } });
    assert.deepEqual(await call("save", first), checked);

    await assert.rejects(call("save", {
        ...first, saveId: "check-again", expectedRevision: 1, answers: { mc: 0 }
    }), { code: "failed-precondition" });

    const next = {
        ...first, saveId: "second", expectedRevision: 1, gradeQuestionId: "blank",
        answers: { mc: 0, blank: "條約" }
    };
    await assert.rejects(call("save", { ...next, answers: { blank: " " } }),
        { code: "invalid-argument" });
    assert.deepEqual((await call("save", next)).feedback, { mc: false, blank: true });

    const resumed = await call("attempt", { id: "exercise" });
    assert.deepEqual(resumed.answers, { mc: 1, blank: "條約" });
    assert.deepEqual(resumed.feedback, { mc: false, blank: true });
    assert.deepEqual(resumed.reveals.blank, { answer: ["Treaty"], zh: { answer: ["條約"] } });
    assert.ok(resumed.questions.every(question => !Object.hasOwn(question, "answer")));
    assert.equal(resumed.questions[1].zh.answer, undefined);
    assert.equal(resumed.status, "active");

    const submitted = await call("submit", { id: "exercise", expectedRevision: 2 });
    assert.equal(submitted.status, "submitted");
    assert.deepEqual(submitted.results.map(result => result.correct), [false, true]);
});

test("report deletion removes only the chosen event and leaves other open holds intact", async () => {
    const report = `${root}/questionReports/report`;
    const event = id => ({ id, type: "event", reportHold: true });
    const entries = ["first", "second", "third"].map(event);
    for (const entry of entries) records.set(`${root}/questions/${entry.id}`, entry);
    records.set(catalogPath, { items: entries });
    records.set(holdsPath, { counts: { first: 1, second: 2, third: 1 } });
    records.set(report, {
        status: "open", bankIds: ["first", "second", "third"],
        reporterUid: "student-uid", reporterEmail: student, title: "Chronology"
    });

    const resolve = { id: "report", note: "The event was invalid.", deleteBankId: "first" };
    await assert.rejects(asSuperadmin("questionReportResolve", { ...resolve, deleteBankId: "unrelated" }),
        { code: "invalid-argument" });
    await asSuperadmin("questionReportResolve", resolve);
    await asSuperadmin("questionReportResolve", resolve);
    assert.equal(records.has(`${root}/questions/first`), false);
    assert.deepEqual(records.get(catalogPath).items, [
        event("second"), { ...event("third"), reportHold: false }
    ]);
    assert.deepEqual(records.get(holdsPath).counts, { second: 1 });
    assert.equal(records.get(report).deletedBankId, "first");
    assert.equal(records.get(`${root}/questionReportOwners/student-uid/notifications/report`).note,
        resolve.note);
});

test("legacy cleanup is confirmed, batched and restricted to the retired topic", async () => {
    const old = Array.from({ length: 101 }, (_, index) => ({
        id: `old-${index}`, topic: "cooperation"
    }));
    const replacement = { id: "new", topic: "economic-cooperation" };
    for (const item of [...old, replacement]) records.set(`${root}/questions/${item.id}`, item);
    records.set(catalogPath, { items: [...old.slice(1), replacement] });
    records.set(attemptPath, { status: "submitted", topics: ["cooperation"] });
    const confirmed = { confirmation: "DELETE LEGACY COOPERATION" };

    await assert.rejects(call("deleteLegacyCooperation", confirmed), { code: "permission-denied" });
    await assert.rejects(asSuperadmin("deleteLegacyCooperation", {}), { code: "invalid-argument" });
    assert.deepEqual(await asSuperadmin("deleteLegacyCooperation", confirmed), { deleted: 100, done: false });
    assert.deepEqual(await asSuperadmin("deleteLegacyCooperation", confirmed), { deleted: 1, done: true });
    assert.deepEqual(records.get(catalogPath).items, [replacement]);
    assert.equal(records.has(`${root}/questions/${old[0].id}`), false);
    assert.equal(records.has(`${root}/questions/${replacement.id}`), true);
    assert.equal(records.get(attemptPath).status, "submitted");
});
