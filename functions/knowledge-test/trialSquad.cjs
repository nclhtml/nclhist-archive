// Trial game actions (superadmin-only, removable).
// Squad skills and the field hospital never apply to assignments or tests,
// and nobody but the superadmin can call them.

const SUPER_ADMIN = "clng@ktls.edu.hk";
const MAX_FORGIVES = 1;
const MAX_TREAT = 20;

module.exports = function trialSquad(deps) {
    const {
        db, attemptsRef, userRef, questions, idOf, requireValue,
        publicAttempt, emptySummary, prepareRegular
    } = deps;

    function requireTrial(actor, actualActor) {
        requireValue(
            actualActor.email === SUPER_ADMIN && actor.email === SUPER_ADMIN,
            "This trial feature is not available.",
            "permission-denied"
        );
    }

    async function practiceQuestion(actor, data) {
        const snap = await attemptsRef(actor.email).doc(idOf(data.id)).get();
        requireValue(snap.exists, "Exercise not found.", "not-found");
        const attempt = snap.data();
        requireValue(
            attempt.status === "active" && !attempt.assignmentId,
            "Squad skills only work in self-practice missions.",
            "failed-precondition"
        );
        const question = (attempt.questions || []).find(q => q.id === data.questionId);
        requireValue(question, "Question not found.", "not-found");
        return { snap, attempt, question };
    }

    // Cross out one or two wrong options on an unanswered MC question.
    async function strike(actor, actualActor, data) {
        requireTrial(actor, actualActor);
        const { attempt, question } = await practiceQuestion(actor, data);
        requireValue(question.type === "mc", "Only multiple-choice questions can be narrowed.", "failed-precondition");
        requireValue(!Object.hasOwn(attempt.feedback || {}, question.id), "This question has already been answered.", "failed-precondition");

        const count = data.count === 2 ? 2 : 1;
        const wrong = question.choices.map((_, i) => i).filter(i => i !== question.answer);
        requireValue(wrong.length > count, "Nothing to cross out.", "failed-precondition");
        const picked = [];
        while (picked.length < count) {
            const i = wrong.splice(Math.floor(Math.random() * wrong.length), 1)[0];
            picked.push(i);
        }
        return { strike: picked[0], strikes: picked };
    }

    // Masks the answer: first letter of each word kept, e.g. "T______ o_ N______".
    function mask(textValue) {
        return String(textValue || "")
            .split(/(\s+)/)
            .map(part => (/^\s+$/.test(part) ? part : [...part].map((ch, i) => (i === 0 ? ch : "_")).join("")))
            .join("");
    }

    async function hint(actor, actualActor, data) {
        requireTrial(actor, actualActor);
        const { attempt, question } = await practiceQuestion(actor, data);
        requireValue(!Object.hasOwn(attempt.feedback || {}, question.id), "This question has already been answered.", "failed-precondition");
        if (question.type === "mc") {
            return {
                hint: mask(question.choices[question.answer]),
                hintZh: question.zh?.choices ? mask(question.zh.choices[question.answer]) : null
            };
        }
        requireValue(question.type === "blank", "Hints work on multiple-choice and fill-in questions.", "failed-precondition");
        return {
            hint: mask(question.answer?.[0]),
            hintZh: question.zh?.answer?.[0] ? mask(question.zh.answer[0]) : null
        };
    }

    // Un-check one wrong answer so it can be tried again (once per mission).
    async function forgive(actor, actualActor, data) {
        requireTrial(actor, actualActor);
        const ref = attemptsRef(actor.email).doc(idOf(data.id));
        return db.runTransaction(async tx => {
            const snap = await tx.get(ref);
            requireValue(snap.exists, "Exercise not found.", "not-found");
            const attempt = snap.data();
            requireValue(attempt.status === "active" && !attempt.assignmentId, "Only self-practice missions can use this skill.", "failed-precondition");
            const questionId = idOf(data.questionId);
            const feedback = { ...(attempt.feedback || {}) };
            requireValue(feedback[questionId] === false, "Only a wrong answer can be forgiven.", "failed-precondition");
            const used = attempt.trialForgiven || 0;
            requireValue(used < MAX_FORGIVES, "This skill has already been used in this mission.", "failed-precondition");

            delete feedback[questionId];
            const answers = { ...(attempt.answers || {}) };
            delete answers[questionId];
            const next = {
                ...attempt,
                id: snap.id,
                feedback,
                answers,
                answerRevision: (attempt.answerRevision || 0) + 1,
                trialForgiven: used + 1,
                lastSaveId: null
            };
            tx.update(ref, {
                feedback,
                answers,
                answerRevision: next.answerRevision,
                trialForgiven: next.trialForgiven,
                lastSaveId: null
            });
            return publicAttempt(next);
        });
    }

    // Field hospital: a mission built from specific questions answered wrongly before.
    async function treat(actor, actualActor, data) {
        requireTrial(actor, actualActor);
        const ids = [...new Set((Array.isArray(data.questionIds) ? data.questionIds : [])
            .filter(id => typeof id === "string")
            .map(idOf))].slice(0, MAX_TREAT);
        requireValue(ids.length > 0, "There are no casualties to treat.", "invalid-argument");

        const ref = attemptsRef(actor.email).doc();
        return db.runTransaction(async tx => {
            const [userSnap, ...snaps] = await Promise.all([
                tx.get(userRef(actor.email)),
                ...ids.map(id => tx.get(questions.doc(id)))
            ]);
            const summary = userSnap.exists ? userSnap.data() : emptySummary(actor.email);

            let toAbandon = null;
            if (summary.activeAttemptId) {
                const active = await tx.get(attemptsRef(actor.email).doc(idOf(summary.activeAttemptId)));
                if (active.exists && active.data().status === "active") {
                    requireValue(!active.data().assignmentId, "Finish or leave your assigned work before treating casualties.", "failed-precondition");
                    toAbandon = active.ref;
                }
            }

            const records = snaps
                .filter(snap => snap.exists && snap.data().active && !snap.data().demo)
                .map(snap => ({ ...snap.data(), id: snap.id }))
                .filter(q => ["mc", "blank", "matching", "sequence"].includes(q.type));
            requireValue(records.length > 0, "These questions are no longer in the bank.", "failed-precondition");

            const now = Date.now();
            const attempt = {
                id: ref.id,
                email: actor.email,
                uid: actor.uid,
                title: "Field Hospital",
                topics: [...new Set(records.map(q => q.topic))],
                assignmentId: null,
                testAssignment: false,
                preview: true,
                trialHospital: true,
                formatVersion: 2,
                createdAt: now,
                status: "active",
                questions: records.map(prepareRegular),
                answers: {},
                answerRevision: 0
            };

            if (toAbandon) tx.update(toAbandon, { status: "abandoned", abandonedAt: now, abandonReason: "trial-hospital" });
            tx.create(ref, attempt);
            tx.set(userRef(actor.email), { ...summary, activeAttemptId: ref.id });
            return publicAttempt(attempt);
        });
    }

    return { strike, hint, forgive, treat };
};
