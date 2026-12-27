"use strict";

const functions = require("firebase-functions/v1");
const admin = require("firebase-admin");
const { createHash } = require("node:crypto");
const { classLanguage, linkReady } = require("./designated-language.cjs");

const db = admin.firestore();
const OWNER = "clng@ktls.edu.hk";

const LEVELS = ["S4", "S5", "S6"];
const BUCKETS = {
    S4: ["ut1", "exam1", "ut2", "exam2"],
    S5: ["ut1", "exam1", "ut2", "exam2"],
    S6: ["all"]
};

const MAX_ITEMS = 80;

// Actions that class administrators of the level may also run.
// linkCommon: link a document to a common item that has none yet.
// syncLinks: give class copies the common document once their language exists.
// promoteLinks: move a document linked only on class copies to the common item.
const SHARED_ACTIONS = ["linkCommon", "syncLinks", "promoteLinks"];

function fail(code, message) {
    throw new functions.https.HttpsError(code, message);
}

function emailOf(context) {
    const token = context.auth?.token;

    if (
        !context.auth ||
        token?.email_verified !== true ||
        typeof token.email !== "string"
    ) {
        fail("unauthenticated", "Sign in with your verified Google account.");
    }

    return token.email.toLowerCase().trim();
}

function text(value, maximum = 200) {
    return typeof value === "string" && value.length <= maximum
        ? value
        : "";
}

function validId(value) {
    return typeof value === "string" &&
        /^[a-f0-9-]{36}$/.test(value);
}

function classKey(name) {
    return createHash("sha256").update(name).digest("hex");
}

function defaultTerms(className) {
    return className.includes("HIST EMI") ||
        className.includes("HIST CMI")
        ? ["S4 Term 1", "S4 Term 2", "S5 Term 1", "S5 Term 2", "S6"]
        : ["Term 1", "Term 2"];
}

function termsFor(map, className) {
    return Array.isArray(map[className])
        ? map[className]
        : defaultTerms(className);
}

function groupRef(level) {
    return db.collection("designated_private").doc(level);
}

function emptyConfig() {
    return {
        classes: [],
        terms: {}
    };
}

function canEdit(email, owner, config, classObjects) {
    return owner || (config.classes || []).some(name =>
        classObjects.some(info =>
            info.name === name && info.owner === email
        )
    );
}

// Conservative deletion protection:
// any non-empty saved student value, including zero, grades or comments,
// prevents automatic deletion.
function hasStudentData(value) {
    if (value === null || value === undefined || value === "") {
        return false;
    }

    if (typeof value === "string") return value.trim() !== "";
    if (typeof value === "number") return true;
    if (typeof value === "boolean") return value;

    if (typeof value === "object") {
        return Object.values(value).some(hasStudentData);
    }

    return false;
}

function escapeHtml(value) {
    return String(value || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function publicItem(item) {
    const { bindings, ...output } = item;

    return {
        ...output,
        generatedCount: Object.keys(bindings || {}).length
    };
}

function validateConfig(input, level, classObjects, termMap) {
    const classes = input?.classes;

    if (
        !Array.isArray(classes) ||
        classes.length > 2 ||
        new Set(classes).size !== classes.length ||
        classes.some(name =>
            typeof name !== "string" ||
            !classObjects.some(info =>
                info.name === name && !info.isArchived
            )
        )
    ) {
        fail(
            "invalid-argument",
            "Assign at most two different active classes."
        );
    }

    const terms = {};

    for (const bucket of BUCKETS[level]) {
        terms[bucket] = {};

        for (const name of classes) {
            const term = input?.terms?.[bucket]?.[name];

            if (!termsFor(termMap, name).includes(term)) {
                fail(
                    "invalid-argument",
                    `Select a valid term for ${name} in every category.`
                );
            }

            terms[bucket][name] = term;
        }
    }

    return { classes: [...classes], terms };
}

exports.designatedAssessments = functions
    .region("us-central1")
    .runWith({
        timeoutSeconds: 120,
        memory: "512MB"
    })
    .https.onCall(async (data, context) => {
        try {
            const email = emailOf(context);
            const owner = email === OWNER;

            if (!owner) {
                const role = await db.collection("user_roles")
                    .doc(email).get();

                if (role.data()?.role !== "admin") {
                    fail("permission-denied", "Administrator access is required.");
                }
            }

            const action = data?.action || "load";

            if (![
                "load",
                "saveConfig",
                "saveItem",
                "deleteItem",
                ...SHARED_ACTIONS
            ].includes(action)) {
                fail("invalid-argument", "Unknown designated-assessment action.");
            }

            return await db.runTransaction(async transaction => {
                const classSettingsRef = db.collection("settings").doc("classes");
                const termSettingsRef = db.collection("settings").doc("terms");

                const [classSnapshot, termSnapshot, ...groupSnapshots] =
                    await Promise.all([
                        transaction.get(classSettingsRef),
                        transaction.get(termSettingsRef),
                        ...LEVELS.map(level =>
                            transaction.get(groupRef(level))
                        )
                    ]);

                const classObjects = (classSnapshot.data()?.list || [])
                    .map(value =>
                        typeof value === "string"
                            ? {
                                name: value,
                                owner: OWNER,
                                isArchived: false
                            }
                            : value
                    )
                    .filter(value =>
                        value && typeof value.name === "string"
                    );

                const savedTermData = termSnapshot.data() || {};
                const termMap = { ...(savedTermData.map || {}) };

                if (!savedTermData.map && Array.isArray(savedTermData.list)) {
                    classObjects.forEach(info => {
                        termMap[info.name] = savedTermData.list;
                    });
                }

                const groups = Object.fromEntries(
                    LEVELS.map((level, index) => [
                        level,
                        {
                            revision: 0,
                            config: emptyConfig(),
                            ...(groupSnapshots[index].data() || {})
                        }
                    ])
                );

                const permittedLevels = LEVELS.filter(level =>
                    canEdit(
                        email,
                        owner,
                        groups[level].config,
                        classObjects
                    )
                );

                if (!permittedLevels.length) {
                    return {
                        owner,
                        levels: [],
                        classes: [],
                        termMap: {},
                        level: "",
                        config: emptyConfig(),
                        revision: 0,
                        items: []
                    };
                }

                const level = permittedLevels.includes(data?.level)
                    ? data.level
                    : action === "load"
                        ? permittedLevels[0]
                        : "";

                if (!level) {
                    fail("permission-denied", "This assessment list is unavailable.");
                }

                const reference = groupRef(level);
                const group = groups[level];

                const itemSnapshot = await transaction.get(
                    reference.collection("items").limit(MAX_ITEMS + 1)
                );

                if (itemSnapshot.size > MAX_ITEMS) {
                    fail(
                        "failed-precondition",
                        `This level exceeds the supported ${MAX_ITEMS} items.`
                    );
                }

                let items = itemSnapshot.docs.map(snapshot => ({
                    ...snapshot.data(),
                    id: snapshot.id
                }));

                const output = (extra = {}) => ({
                    owner,
                    levels: permittedLevels,
                    classes: classObjects.filter(info => !info.isArchived),
                    termMap,
                    level,
                    config: group.config,
                    revision: group.revision,
                    items: items.map(publicItem),
                    ...extra
                });

if (action === "load") return output();

                if (!owner && !SHARED_ACTIONS.includes(action)) {
                    fail(
                        "permission-denied",
                        "Only the superadmin can edit designated lists. Class administrators can link documents and add translations."
                    );
                }

                // A shared revision protects configuration changes,
                // list edits and deletion from stale browser drafts.
                // Synchronising links is idempotent and needs no revision.
                if (
                    action !== "syncLinks" &&
                    data.groupRevision !== group.revision
                ) {
                    fail(
                        "failed-precondition",
                        "This list changed in another window. Reload it before saving."
                    );
                }

                const now = new Date().toISOString();
                let config = group.config;
                let affected = [];
                let deleting = null;
                let promotion = null;

                // Finds the archive owning a whole-record or part link.
                const resolveLinkArchive = async linkedDocId => {
                    const direct = await transaction.get(
                        db.collection("archives").doc(linkedDocId)
                    );

                    if (direct.exists) {
                        return { archiveId: direct.id, archive: direct.data() };
                    }

                    for (let index = linkedDocId.indexOf("_"); index > 0;
                        index = linkedDocId.indexOf("_", index + 1)) {
                        const archiveId = linkedDocId.slice(0, index);
                        const snapshot = await transaction.get(
                            db.collection("archives").doc(archiveId)
                        );

                        if (
                            snapshot.exists &&
                            (snapshot.data().subQuestions || []).some(child =>
                                `${archiveId}_${child.id}` === linkedDocId
                            )
                        ) {
                            return { archiveId, archive: snapshot.data() };
                        }
                    }

                    return null;
                };

                if (action === "syncLinks") {
                    if (data.id !== undefined && !validId(data.id)) {
                        fail("invalid-argument", "Invalid list item ID.");
                    }

                    affected = items.filter(item =>
                        item.linkedDocId && (!data.id || item.id === data.id)
                    );

                    if (data.id && !affected.length) {
                        fail(
                            "failed-precondition",
                            "This common item has no linked document yet."
                        );
                    }
                } else if (action === "linkCommon") {
                    if (!validId(data.id)) {
                        fail("invalid-argument", "Invalid list item ID.");
                    }

                    const existing = items.find(item => item.id === data.id);

                    if (!existing) {
                        fail("not-found", "This common item was deleted. Reload the list.");
                    }

                    const archiveId = text(data.archiveId, 1500);
                    const linkedDocId = text(data.linkedDocId, 3000);

                    if (
                        !archiveId ||
                        !linkedDocId ||
                        archiveId.includes("/") ||
                        linkedDocId.includes("/")
                    ) {
                        fail("invalid-argument", "Select a document to link.");
                    }

                    if ((existing.linkedDocId || "") !== text(data.expectedLink, 3000)) {
                        fail(
                            "failed-precondition",
                            "Someone else linked a document to this item. Reload the list."
                        );
                    }

                    if (!owner && existing.linkedDocId) {
                        fail(
                            "permission-denied",
                            "This common item already has a document. Add your language as a translation instead, or ask the superadmin to change it."
                        );
                    }

                    const archiveSnapshot = await transaction.get(
                        db.collection("archives").doc(archiveId)
                    );

                    if (
                        !archiveSnapshot.exists ||
                        !(
                            linkedDocId === archiveId ||
                            (archiveSnapshot.data().subQuestions || []).some(child =>
                                `${archiveId}_${child.id}` === linkedDocId
                            )
                        )
                    ) {
                        fail(
                            "failed-precondition",
                            "The selected document or question part no longer exists."
                        );
                    }

                    const item = {
                        ...existing,
                        archiveId,
                        linkedDocId,
                        updatedAt: now,
                        updatedBy: email
                    };

                    items = items.map(value => value.id === item.id ? item : value);
                    affected = [item];
                } else if (action === "promoteLinks") {
                    const stateSnapshot = await transaction.get(
                        db.collection("designated_incoming_private").doc(level)
                    );

                    const classLanguages = stateSnapshot.data()?.languages || {};

                    const candidates = items.filter(item =>
                        !item.linkedDocId &&
                        Object.keys(item.bindings || {}).length
                    );

                    const copyRefs = new Map();

                    candidates.forEach(item => {
                        Object.values(item.bindings || {}).forEach(binding => {
                            if (
                                typeof binding.assessmentId === "string" &&
                                binding.assessmentId &&
                                !binding.assessmentId.includes("/")
                            ) {
                                copyRefs.set(
                                    binding.assessmentId,
                                    db.collection("assessments").doc(binding.assessmentId)
                                );
                            }
                        });
                    });

                    if (copyRefs.size > 300) {
                        fail("failed-precondition", "Too many class copies to inspect at once.");
                    }

                    const copySnapshots = new Map(
                        (await Promise.all(
                            [...copyRefs.values()].map(ref => transaction.get(ref))
                        )).map(snapshot => [snapshot.id, snapshot])
                    );

                    promotion = { promoted: [], conflicts: [], review: [] };

                    for (const item of candidates) {
                        const copies = Object.values(item.bindings || {})
                            .map(binding => {
                                const snapshot = copySnapshots.get(binding.assessmentId);
                                const copy = snapshot?.exists ? snapshot.data() : null;

                                return copy &&
                                    copy.designatedSource?.level === level &&
                                    copy.designatedSource?.itemId === item.id &&
                                    copy.linkedDocId
                                    ? {
                                        className: binding.className,
                                        linkedDocId: copy.linkedDocId
                                    }
                                    : null;
                            })
                            .filter(Boolean);

                        const links = [...new Set(copies.map(copy => copy.linkedDocId))];

                        if (!links.length) continue;

                        if (links.length > 1) {
                            promotion.conflicts.push({
                                name: item.name,
                                classes: copies.map(copy => copy.className)
                            });
                            continue;
                        }

                        const resolved = await resolveLinkArchive(links[0]);

                        // Promote only links that already show their class
                        // the correct language, so no class loses a document.
                        const ready = resolved && copies.every(copy =>
                            linkReady(
                                { ...resolved.archive, id: resolved.archiveId },
                                links[0],
                                classLanguage(classLanguages, copy.className)
                            )
                        );

                        if (!ready) {
                            promotion.review.push({ name: item.name });
                            continue;
                        }

                        const promoted = {
                            ...item,
                            archiveId: resolved.archiveId,
                            linkedDocId: links[0],
                            updatedAt: now,
                            updatedBy: email
                        };

                        items = items.map(value =>
                            value.id === promoted.id ? promoted : value
                        );

                        affected.push(promoted);
                        promotion.promoted.push({ name: item.name });
                    }

                    if (!affected.length) {
                        return output({
                            result: {
                                created: 0,
                                updated: 0,
                                removed: [],
                                retained: [],
                                skipped: [],
                                ...promotion
                            }
                        });
                    }
                } else if (action === "saveConfig") {
                    if (!owner) {
                        fail(
                            "permission-denied",
                            "Only the superadmin can change classes or terms."
                        );
                    }

                    config = validateConfig(
                        data.config,
                        level,
                        classObjects,
                        termMap
                    );

                    affected = items;
                } else {
                    const id = data.id;

                    if (!validId(id)) {
                        fail("invalid-argument", "Invalid list item ID.");
                    }

                    const existing = items.find(item => item.id === id);

                    if (action === "deleteItem") {
                        if (!existing) {
                            fail("not-found", "This list item was already deleted.");
                        }

                        deleting = existing;
                        affected = [existing];
                    } else {
                        if (!existing && items.length >= MAX_ITEMS) {
                            fail(
                                "failed-precondition",
                                `At most ${MAX_ITEMS} items are supported per level.`
                            );
                        }

                        const draft = data.item || {};

                        if (
                            !BUCKETS[level].includes(draft.bucket) ||
                            !["Assignments", "Quizzes"].includes(draft.category)
                        ) {
                            fail("invalid-argument", "Select a valid category.");
                        }

                        const name = text(draft.name, 160).trim();
                        const archiveId = text(draft.archiveId, 1500);
                        const linkedDocId = text(draft.linkedDocId, 3000);

                        if (
                            !name ||
                            archiveId.includes("/") ||
                            linkedDocId.includes("/") ||
                            Boolean(archiveId) !== Boolean(linkedDocId)
                        ) {
                            fail(
                                "invalid-argument",
                                "Enter an item name. A document is optional, but its archive and link identities must agree."
                            );
                        }

                        // Name-only items are valid.
                        // Validate document identity only when a link is supplied.
                        if (archiveId) {
                            const archiveSnapshot = await transaction.get(
                                db.collection("archives").doc(archiveId)
                            );

                            const archive = archiveSnapshot.data();

                            if (
                                !archive ||
                                !(
                                    linkedDocId === archiveId ||
                                    (archive.subQuestions || []).some(child =>
                                        `${archiveId}_${child.id}` === linkedDocId
                                    )
                                )
                            ) {
                                fail(
                                    "failed-precondition",
                                    "The selected document or question part no longer exists."
                                );
                            }
                        }

                        let addToMarks = existing?.addToMarks ?? true;

                        if (owner) {
                            if (typeof draft.addToMarks !== "boolean") {
                                fail(
                                    "invalid-argument",
                                    "Choose whether to add this item to Marks."
                                );
                            }

                            addToMarks = draft.addToMarks;
                        } else if (
                            draft.addToMarks !== undefined &&
                            draft.addToMarks !== addToMarks
                        ) {
                            fail(
                                "permission-denied",
                                "Only the superadmin can change Add to Marks."
                            );
                        }

                        const item = {
                            id,
                            name,
                            archiveId,
                            linkedDocId,
                            bucket: draft.bucket,
                            category: draft.category,
                            addToMarks,
                            order: Number.isFinite(Number(draft.order))
                                ? Number(draft.order)
                                : Date.now(),
bindings: existing?.bindings || {},
                            excludedClasses: existing?.excludedClasses || {},
                            createdAt: existing?.createdAt || now,
                            updatedAt: now,
                            updatedBy: email
                        };

                        items = [
                            ...items.filter(value => value.id !== id),
                            item
                        ];

                        affected = [item];
                    }
                }

                // Read every potentially affected assessment before writing.
                // Existing bindings are retained even when a class is unassigned.
                const targetRefs = new Map();

                affected.forEach(item => {
                    Object.values(item.bindings || {}).forEach(binding => {
                        targetRefs.set(
                            binding.assessmentId,
                            db.collection("assessments").doc(binding.assessmentId)
                        );
                    });

                    if (!deleting && item.addToMarks) {
                        config.classes.forEach(className => {
                            const key = classKey(className);
                            const id = item.bindings?.[key]?.assessmentId ||
                                `designated_${level}_${item.id}_${key}`;

                            targetRefs.set(
                                id,
                                db.collection("assessments").doc(id)
                            );
                        });
                    }
                });

                if (targetRefs.size > 300) {
                    fail(
                        "failed-precondition",
                        "This change affects too many historical class copies. No changes were saved."
                    );
                }

                const targetSnapshots = await Promise.all(
                    [...targetRefs.values()].map(ref =>
                        transaction.get(ref)
                    )
                );

                const targetMap = new Map(
                    targetSnapshots.map(snapshot => [
                        snapshot.id,
                        snapshot
                    ])
                );

                // Class languages and linked documents decide whether each
                // class copy can use the common document yet.
                const archiveIds = deleting
                    ? []
                    : [...new Set(
                        affected.map(item => item.archiveId).filter(Boolean)
                    )];

                const [stateSnapshot, ...archiveSnapshots] = await Promise.all([
                    transaction.get(
                        db.collection("designated_incoming_private").doc(level)
                    ),
                    ...archiveIds.map(archiveId =>
                        transaction.get(db.collection("archives").doc(archiveId))
                    )
                ]);

                const languages = stateSnapshot.data()?.languages || {};

                const archiveMap = new Map(
                    archiveSnapshots
                        .filter(snapshot => snapshot.exists)
                        .map(snapshot => [
                            snapshot.id,
                            { ...snapshot.data(), id: snapshot.id }
                        ])
                );

                // A copy takes the common document only once that document has
                // its class's language version. Returns undefined for no change.
                const nextLink = (item, className, current, last) => {
                    if (item.linkedDocId) {
                        const ready = linkReady(
                            archiveMap.get(item.archiveId),
                            item.linkedDocId,
                            classLanguage(languages, className)
                        );

                        if (ready) {
                            return current === item.linkedDocId
                                ? undefined
                                : item.linkedDocId;
                        }

                        // Remove a premature link to the untranslated document.
                        return current === item.linkedDocId ? "" : undefined;
                    }

                    // The common link was removed.
                    return last && current === last ? "" : undefined;
                };

                const retained = [];
                const removed = [];
                const skipped = [];
                let created = 0;
                let updated = 0;
                let linksChanged = false;

                if (deleting) {
                    for (const binding of Object.values(deleting.bindings || {})) {
                        const snapshot = targetMap.get(binding.assessmentId);

                        if (!snapshot?.exists) continue;

                        const assessment = snapshot.data();

                        if (hasStudentData(assessment.marks || {})) {
                            retained.push({
                                id: snapshot.id,
                                name: assessment.name || deleting.name,
                                className: binding.className
                            });

                            transaction.update(snapshot.ref, {
                                designatedSourceDeletedAt: now
                            });
                        } else {
                            transaction.delete(snapshot.ref);
                            removed.push(snapshot.id);
                        }
                    }

                    transaction.delete(
                        reference.collection("items").doc(deleting.id)
                    );

                    items = items.filter(item => item.id !== deleting.id);

                    if (retained.length) {
                        const log = db.collection("admin_logs").doc();

                        transaction.set(log, {
                            type: "DESIGNATED_RETAINED",
                            timestamp: now,
                            viewed: false,
                            message:
                                `<b>Designated item deleted:</b> ` +
                                escapeHtml(deleting.name) +
                                `<br/>Requested by: ${escapeHtml(email)}` +
                                `<br/><b>${retained.length} marked/student-data item(s) retained.</b>` +
                                retained.map(item =>
                                    `<br/>${escapeHtml(item.className)} — ` +
                                    `${escapeHtml(item.name)} [${escapeHtml(item.id)}]`
                                ).join("")
                        });
                    }
                } else {
                    for (const item of affected) {
                        const bindings = { ...(item.bindings || {}) };

                        if (item.addToMarks) {
for (const className of config.classes) {
                                const key = classKey(className);

                                if (item.excludedClasses?.[key] === true) {
                                    continue;
                                }

                                const previous = bindings[key];

                                const assessmentId = previous?.assessmentId ||
                                    `designated_${level}_${item.id}_${key}`;

                                const snapshot = targetMap.get(assessmentId);
                                const term = config.terms?.[item.bucket]?.[className];

                                if (!termsFor(termMap, className).includes(term)) {
                                    fail(
                                        "failed-precondition",
                                        "A saved class term no longer exists. Ask the superadmin to update class settings."
                                    );
                                }

                                // The common name is only an initial name.
                                // Existing class assessment names belong to Marks.
                                const desired = {
                                    category: item.category,
                                    term,
                                    linkedDocId: item.linkedDocId
                                };

                                // Never recreate a previously bound assessment
                                // merely because someone removed it elsewhere.
                                if (previous && !snapshot?.exists) {
                                    skipped.push(assessmentId);
                                    continue;
                                }

                                if (!previous && snapshot?.exists) {
                                    fail(
                                        "already-exists",
                                        "A generated assessment ID is already in use."
                                    );
                                }

                                if (!previous) {
                                    const link = nextLink(item, className, "", "") || "";

                                    transaction.set(
                                        targetRefs.get(assessmentId),
                                        {
                                            ...desired,
                                            linkedDocId: link,

                                            // Initial default only.
                                            // Subsequent source saves never update this name.
                                            name: item.name,

                                            classes: [className],
                                            marks: {},
                                            date: "",
                                            fullMark: null,
                                            paperFullMark: null,
                                            sectionsConfig: null,
                                            isDisclosed: false,
                                            designatedPending: true,
                                            designatedSource: {
                                                level,
                                                itemId: item.id
                                            },
                                            order: item.order,
                                            createdAt: now
                                        }
                                    );

                                    created++;
                                } else {
                                    const patch = {};

                                    // Only changed SOURCE fields propagate.
                                    // Unrelated saves must not overwrite edits
                                    // that were made independently in Marks.
                                    Object.entries(desired).forEach(([field, value]) => {
                                        if (
                                            field !== "linkedDocId" &&
                                            previous.last?.[field] !== value
                                        ) {
                                            patch[field] = value;
                                        }
                                    });

                                    // The common document is every class
                                    // copy's document once its language
                                    // version exists for that class.
                                    const link = nextLink(
                                        item,
                                        className,
                                        snapshot.data()?.linkedDocId || "",
                                        previous.last?.linkedDocId || ""
                                    );

                                    if (link !== undefined) {
                                        patch.linkedDocId = link;
                                    }

                                    if ("linkedDocId" in patch) {
                                        linksChanged = true;
                                    }

                                    if (Object.keys(patch).length) {
                                        transaction.update(
                                            targetRefs.get(assessmentId),
                                            patch
                                        );

                                        updated++;
                                    }
                                }

                                bindings[key] = {
                                    className,
                                    assessmentId,
                                    last: desired
                                };
                            }
                        } else {
                            // Sync stopped: no copies are created and other
                            // fields stay as edited in Marks, but existing
                            // class copies still use the common document.
                            for (const [key, binding] of Object.entries(bindings)) {
                                const snapshot = targetMap.get(binding.assessmentId);

                                if (!snapshot?.exists) continue;

                                const link = nextLink(
                                    item,
                                    binding.className,
                                    snapshot.data()?.linkedDocId || "",
                                    binding.last?.linkedDocId || ""
                                );

                                if (link === undefined) continue;

                                transaction.update(
                                    targetRefs.get(binding.assessmentId),
                                    { linkedDocId: link }
                                );

                                bindings[key] = {
                                    ...binding,
                                    last: {
                                        ...(binding.last || {}),
                                        linkedDocId: item.linkedDocId
                                    }
                                };

                                linksChanged = true;
                                updated++;
                            }
                        }

                        const savedItem = {
                            ...item,
                            bindings
                        };

                        const { id, ...savedData } = savedItem;

                        transaction.set(
                            reference.collection("items").doc(id),
                            savedData
                        );

                        items = items.map(value =>
                            value.id === id ? savedItem : value
                        );
                    }
                }

                // Lets open student dashboards pick up changed links.
                if (linksChanged) {
                    transaction.set(
                        db.collection("settings").doc("designated_link_updates"),
                        {
                            revision: db.collection("_ids").doc().id,
                            updatedAt: now
                        }
                    );
                }

                const revision = group.revision + 1;

                transaction.set(reference, {
                    config,
                    revision,
                    updatedAt: now,
                    updatedBy: email
                });

                return output({
                    config,
                    revision,
                    result: {
                        created,
                        updated,
                        removed,
                        retained,
                        skipped,
                        ...(promotion || {})
                    }
                });
            });
        } catch (error) {
            if (error instanceof functions.https.HttpsError) throw error;

            console.error("Designated assessment operation failed:", error);

            throw new functions.https.HttpsError(
                "internal",
                "The designated-assessment operation failed. Check the function logs before retrying."
            );
        }
    });