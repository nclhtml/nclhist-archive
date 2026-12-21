const functions = require("firebase-functions/v1");
const admin = require("firebase-admin");
admin.initializeApp();

const { PDFDocument, rgb, degrees, StandardFonts } = require("pdf-lib");
const fetch = require("node-fetch");

const db = admin.firestore();

// This runs every 5 minutes automatically
exports.checkTierUnlocksAndEmail = functions.pubsub.schedule("every 5 minutes").onRun(async () => {
    try {
        // --- NEW: RETRY MECHANISM WITH 3-ATTEMPT LIMIT & GROUPED LOGGING ---
        const failedEmailsSnap = await db.collection("mail").where("delivery.state", "==", "ERROR").get();
        if (!failedEmailsSnap.empty) {
            let errorDetails = [];
            for (const mailDoc of failedEmailsSnap.docs) {
                const mailData = mailDoc.data();
                const errorMessage = mailData.delivery?.error || "";

                if (errorMessage.includes("421") || errorMessage) {
                    const currentRetries = mailData.retryCount || 0;

                    if (currentRetries < 3) {
                        errorDetails.push(`${mailData.to} (Attempt ${currentRetries + 1}/3)`);
                        await mailDoc.ref.update({
                            "delivery.state": "RETRY",
                            "retryCount": currentRetries + 1
                        });
                    } else if (!mailData.adminNotified) {
                        errorDetails.push(`${mailData.to} (FAILED completely)`);
                        await mailDoc.ref.update({ adminNotified: true });
                    }
                }
            }

            if (errorDetails.length > 0) {
                await db.collection("admin_logs").add({
                    type: "SMTP_ERROR",
                    message: `Delivery errors encountered. Retrying next cycle. Affected emails: <span style="color: #dc2626; font-weight: bold;">${errorDetails.join(", ")}</span>`,
                    timestamp: new Date().toISOString(),
                    viewed: false
                });
            }
        }
        // --- END NEW ---

        // 1. Get current time in Hong Kong timezone (YYYY-MM-DDTHH:mm)
        const hkTime = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Hong_Kong' }));
        const nowStr = new Date(hkTime.getTime() - (hkTime.getTimezoneOffset() * 60000)).toISOString().substring(0, 16);

        // 2. Fetch the system settings
        const configRef = db.collection("system_settings").doc("config");
        const configSnap = await configRef.get();

        if (!configSnap.exists) return null;
        const configData = configSnap.data();
        const tierAccess = configData.tierAccess || {};

        let updatesToSave = {}; // To track which tiers we mark as 'emailSent: true'
        let emailsSentSummary = {}; // To track how many emails sent per role

        // 3. Loop through roles and tiers
        for (const role in tierAccess) {
            for (const tierId in tierAccess[role]) {
                const rule = tierAccess[role][tierId];

                // Check if date is set, date has passed, and email hasn't been sent yet
                if (rule.date && rule.date <= nowStr && !rule.emailSent && !rule.immediate) {

                    // --- NEW: Fetch ALL assessments to find linked documents ---
                    const assessmentsSnap = await db.collection("assessments").get();
                    const linkedDocIds = new Set();
                    assessmentsSnap.forEach(doc => {
                        const data = doc.data();
                        // Split by '_' to ensure we block the parent document even if only a sub-question is linked
                        if (data.linkedDocId) linkedDocIds.add(data.linkedDocId.split('_')[0]);
                        if (data.sectionsConfig) {
                            data.sectionsConfig.forEach(sec => {
                                if (sec.linkedDocId) linkedDocIds.add(sec.linkedDocId.split('_')[0]);
                            });
                        }
                    });

                    // Fetch ALL archives, filter for unlocked cumulative tiers, and exclude linked docs
                    const archivesSnap = await db.collection("archives").get();
                    let extraPracticesHtml = "<ul>";
                    let addedCount = 0;
                    const unlockedTierNum = parseInt(tierId, 10);

                    archivesSnap.forEach(archiveDoc => {
                        const archiveData = archiveDoc.data();
                        const archiveTierNum = parseInt(archiveData.tier || '10', 10);

                        // Extra Practice = Tier < 10, unlocked by current tier, and NOT linked to any dashboard assessment
                        if (archiveTierNum <= unlockedTierNum && archiveTierNum < 10) {
                            if (!linkedDocIds.has(archiveDoc.id)) {
                                extraPracticesHtml += `<li>${archiveData.year} ${archiveData.origin} - <strong>${archiveData.title}</strong></li>`;
                                addedCount++;
                            }
                        }
                    });
                    extraPracticesHtml += "</ul>";

                    if (addedCount === 0) {
                        extraPracticesHtml = "<p><em>There are no new updates on extra practices at this moment.</em></p>";
                    }
                    // --- END NEW ---

                    // 4. Fetch all users belonging to this role
                    const usersSnap = await db.collection("user_roles").where("role", "==", role).get();

                    if (!usersSnap.empty) {
                        const batch = db.batch(); // Process database writes in bulk

                        // 5. Queue an email for each user
                        usersSnap.forEach((userDoc) => {
                            const userEmail = userDoc.data().email;

                            // Create a new document in the 'mail' collection
                            const mailRef = db.collection("mail").doc();
                            batch.set(mailRef, {
                                to: userEmail,
                                message: {
                                    subject: `Notification: Revision Materials Updated`,
                                    html: `
                                        <div style="font-family: Arial, sans-serif; color: #333; line-height: 1.6;">
                                            <p>Dear Student,</p>
                                            <p>Please be advised that your <strong>student dashboard and revision materials</strong> in the History Archive have been updated.</p>
                                            
                                            <p><strong>Newly Added Extra Practices:</strong></p>
                                            ${extraPracticesHtml}
                                            <p><em>(Note: You can find these in the search engine labelled as [Extra Practice]).</em></p>

                                            <p>Please log in to the platform using your current email account at your earliest convenience to review the latest past papers and practice questions to aid in your studies:</p>
                                            <p><a href="https://nclhist.netlify.app" style="color: #2563eb; font-weight: bold;">https://nclhist.netlify.app</a></p>
                                            
                                            <p>We wish you the absolute best of luck with your upcoming Uniform Tests/Examinations.</p>
                                            <br>
                                            <p>Best regards,</p>
                                            <p><strong>The History Archive Team</strong></p>
                                        </div>
                                    `
                                }
                            });
                        });

                        await batch.commit(); // Execute all email drops
                        emailsSentSummary[role] = (emailsSentSummary[role] || 0) + usersSnap.size;
                    }

                    // 6. Queue the update to mark this tier's email as sent
                    updatesToSave[`tierAccess.${role}.${tierId}.emailSent`] = true;
                }
            }
        }

        // 7. Update the config document so we don't send these emails again
        if (Object.keys(updatesToSave).length > 0) {
            await configRef.update(updatesToSave);
            console.log("Successfully sent emails and updated config:", updatesToSave);
        }

        // 8. Log the total successful emails sent to the super admin
        if (Object.keys(emailsSentSummary).length > 0) {
            let summaryText = Object.entries(emailsSentSummary)
                .map(([r, count]) => `${count} emails to [${r.replace('_', ' ')}]`)
                .join(", ");

            await db.collection("admin_logs").add({
                type: "EMAILS_SENT",
                message: `Successfully queued new revision material updates: ${summaryText}.`,
                timestamp: new Date().toISOString(),
                viewed: false
            });
        }

        return null;
    } catch (error) {
        console.error("Error in checkTierUnlocksAndEmail:", error);
        return null;
    }
});

// --- ADD THIS NEW FUNCTION AT THE BOTTOM ---
exports.getWatermarkedPdf = functions.https.onRequest(async (req, res) => {
    // Enable CORS for your React app
    res.set('Access-Control-Allow-Origin', '*');

    // Handle preflight OPTIONS request
    if (req.method === 'OPTIONS') {
        res.set('Access-Control-Allow-Methods', 'GET');
        res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
        res.set('Access-Control-Max-Age', '3600');
        return res.status(204).send('');
    }

    try {
        const { fileUrl, email } = req.query;

        if (typeof fileUrl !== 'string' || !fileUrl) {
            return res.status(400).send('Missing fileUrl');
        }

        let parsedUrl;

        try {
            parsedUrl = new URL(fileUrl);
        } catch {
            return res.status(400).send('Invalid fileUrl');
        }

        if (
            parsedUrl.protocol !== 'https:' ||
            parsedUrl.hostname !== 'firebasestorage.googleapis.com' ||
            parsedUrl.username ||
            parsedUrl.password ||
            parsedUrl.port
        ) {
            return res.status(403).send('Only archive Firebase PDFs are supported.');
        }

        const match = parsedUrl.pathname.match(
            /^\/v0\/b\/([^/]+)\/o\/([^/]+)$/
        );

        if (!match) {
            return res.status(403).send('Unsupported archive URL.');
        }

        let bucketName;
        let objectName;

        try {
            bucketName = decodeURIComponent(match[1]);
            objectName = decodeURIComponent(match[2]);
        } catch {
            return res.status(400).send('Invalid archive URL encoding.');
        }

        const allowedBuckets = [
            'nclhist.firebasestorage.app',
            'nclhist.appspot.com'
        ];

        if (
            !allowedBuckets.includes(bucketName) ||
            !objectName.startsWith('pdfs/') ||
            objectName.split('/').some(part => part === '.' || part === '..') ||
            objectName.includes('\\')
        ) {
            return res.status(403).send('This file is not an ordinary archive PDF.');
        }

        // No arbitrary network fetch and no access to skillbook private paths.
        const archiveFile = admin.storage()
            .bucket(bucketName)
            .file(objectName);

        const [archiveMetadata] = await archiveFile.getMetadata();

        if (Number(archiveMetadata.size) > 150 * 1024 * 1024) {
            return res.status(413).send('Archive PDF is too large.');
        }

        const [pdfBuffer] = await archiveFile.download();
        // 2. Load into pdf-lib
        const pdfDoc = await PDFDocument.load(pdfBuffer);
        const pages = pdfDoc.getPages();

        // --- NEW: Embed font to measure text width ---
        const helveticaFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
        const watermarkText = `Downloaded by: ${email || 'Viewer'}`;
        const textSize = 35;

        // Measure the exact width and height of the text
        const textWidth = helveticaFont.widthOfTextAtSize(watermarkText, textSize);
        const textHeight = helveticaFont.heightAtSize(textSize);

        // 3. Draw Watermark perfectly centered on every page
        pages.forEach(page => {
            const { width, height } = page.getSize();

            // Math to perfectly center rotated text
            const angleInRadians = 45 * (Math.PI / 180);
            const startX = (width / 2) - ((textWidth / 2) * Math.cos(angleInRadians)) + ((textHeight / 2) * Math.sin(angleInRadians));
            const startY = (height / 2) - ((textWidth / 2) * Math.sin(angleInRadians)) - ((textHeight / 2) * Math.cos(angleInRadians));

            page.drawText(watermarkText, {
                x: startX,
                y: startY,
                size: textSize,
                font: helveticaFont,
                color: rgb(0.7, 0.7, 0.7),
                opacity: 0.4,
                rotate: degrees(45),
            });
        });

        // 4. Send the watermarked PDF back to the client
        const watermarkedBytes = await pdfDoc.save();
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', 'inline; filename="watermarked_document.pdf"');
        res.send(Buffer.from(watermarkedBytes));

    } catch (error) {
        console.error("Watermarking error:", error);
        res.status(500).send('Error generating watermarked PDF');
    }
});

// --- NEW: WELCOME EMAIL ON ROLE CREATION ---
exports.sendWelcomeEmailOnRoleAdd = functions.firestore
    .document("user_roles/{docId}")
    .onCreate(async (snap, context) => {
        const data = snap.data();
        const email = data.email;
        const role = data.role;

        if (!email) return null;

        // Determine the greeting based on the role
        let greeting = "Dear Student,";
        if (role === "admin" || role === "dse_only") {
            greeting = "Dear Teaching Staff,";
        }

        // Create a new document in the 'mail' collection to trigger the email
        const mailRef = db.collection("mail").doc();
        await mailRef.set({
            to: email,
            message: {
                subject: "Account Access Granted: History Archive",
                html: `
                    <div style="font-family: Arial, sans-serif; color: #333; line-height: 1.6;">
                        <p>${greeting}</p>
                        <p>Your account has been successfully registered and granted access to the History Archive platform.</p>
                        <p>You can now log in to the website directly using your <strong>school Google account</strong> by visiting the link below:</p>
                        <p><a href="https://nclhist.netlify.app" style="color: #2563eb; font-weight: bold;">https://nclhist.netlify.app</a></p>
                        <br>
                        <p>Best regards,</p>
                        <p><strong>The History Archive Team</strong></p>
                    </div>
                `
            }
        });

        return null;
    });

// Records website-reported PDF open/download button clicks.
//
// This is activity monitoring, not proof of a completed file save.
// Identity and timestamps come from Firebase/the server, not the browser.
exports.recordArchiveDownloadClick = functions
    .region("us-central1")
    .https.onCall(async (data, context) => {
        if (!context.auth) {
            throw new functions.https.HttpsError(
                "unauthenticated",
                "Sign in before recording PDF activity."
            );
        }

        const email = String(context.auth.token.email || "")
            .trim()
            .toLowerCase();

        if (
            !email ||
            email.includes("/") ||
            context.auth.token.email_verified !== true
        ) {
            throw new functions.https.HttpsError(
                "permission-denied",
                "A verified account is required."
            );
        }

        if (email === "clng@ktls.edu.hk") {
            return { recorded: false, administrator: true };
        }

        const roleSnapshot = await db
            .collection("user_roles")
            .doc(email)
            .get();

        if (
            !roleSnapshot.exists ||
            typeof roleSnapshot.data().role !== "string" ||
            !roleSnapshot.data().role.trim()
        ) {
            throw new functions.https.HttpsError(
                "permission-denied",
                "This account does not have website access."
            );
        }

        if (
            ["admin", "superadmin", "super_admin"].includes(
                roleSnapshot.data().role.toLowerCase()
            )
        ) {
            return { recorded: false, administrator: true };
        }

        if (
            !data ||
            typeof data !== "object" ||
            Array.isArray(data) ||
            typeof data.eventId !== "string" ||
            !/^[a-f0-9-]{36}$/i.test(data.eventId) ||
            typeof data.fileName !== "string" ||
            data.fileName.length > 200
        ) {
            throw new functions.https.HttpsError(
                "invalid-argument",
                "Invalid PDF activity event."
            );
        }

        const escapeHtml = value => String(value).replace(
            /[&<>"']/g,
            character => ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            }[character])
        );

        const fileName = data.fileName
            .replace(/[\u0000-\u001f\u007f]/g, " ")
            .trim() || "Archive PDF";

        const windowMs = 10 * 60 * 1000;
        const threshold = 10;

        // Keep counters beneath the existing private skillbook namespace.
        // This collection is server-only and is not returned by skillsApi.
        const counterRef = db
            .doc("skillbook_private/config")
            .collection("downloadActivity")
            .doc(context.auth.uid);

        const alertRef = db.collection("admin_logs").doc();

        return db.runTransaction(async transaction => {
            const snapshot = await transaction.get(counterRef);
            const previous = snapshot.data() || {};
            const now = Date.now();

            const events = (
                Array.isArray(previous.events) ? previous.events : []
            ).filter(event =>
                event &&
                Number.isFinite(event.time) &&
                event.time > now - windowMs &&
                event.time <= now
            );

            // Avoid counting the same event twice.
            if (events.some(event => event.id === data.eventId)) {
                return {
                    recorded: false,
                    duplicate: true,
                    count: events.length
                };
            }

            events.push({
                id: data.eventId,
                time: now,
                fileName
            });

            // Bound document size even if somebody repeatedly clicks.
            const recentEvents = events.slice(-200);
            const lastAlertAt = Number(previous.lastAlertAt) || 0;

            const shouldAlert =
                recentEvents.length >= threshold &&
                now - lastAlertAt >= windowMs;

            transaction.set(counterRef, {
                email,
                events: recentEvents,
                lastAlertAt: shouldAlert ? now : lastAlertAt,
                updatedAt: new Date(now).toISOString()
            });

            if (shouldAlert) {
                transaction.set(alertRef, {
                    type: "SUSPICIOUS_DOWNLOAD",
                    message:
                        `User <b>${escapeHtml(email)}</b> generated ` +
                        `<b>${recentEvents.length}</b> website-reported ` +
                        `PDF open/download button clicks within 10 minutes.` +
                        `<br/>These are clicks, not verified completed downloads ` +
                        `or necessarily different documents.` +
                        `<br/><b>Recent labels:</b> ` +
                        recentEvents.slice(-20)
                            .map(event => escapeHtml(event.fileName))
                            .join(", "),
                    timestamp: new Date(now).toISOString(),
                    viewed: false
                });
            }

            return {
                recorded: true,
                count: recentEvents.length,
                alerted: shouldAlert
            };
        });
    });

exports.historyGame = require("./history-game/api.cjs");

const poeImport = require("./poe-import.cjs");
exports.poeExtract = poeImport.poeExtract;
exports.cleanupPoeUploads = poeImport.cleanupPoeUploads;
exports.essaySchemeApi = poeImport.essaySchemeApi;

const skillbooks = require("./skillbooks.cjs");
exports.skillsApi = skillbooks.skillsApi;
exports.cleanupSkillSessions = skillbooks.cleanupSkillSessions;

const knowledgeTest = require("./knowledge-test/api.cjs");
exports.knowledgeApi = knowledgeTest.knowledgeApi;
exports.knowledgeNotifications = knowledgeTest.knowledgeNotifications;

const archiveAccess = require("./archive-access.cjs");
exports.archiveCatalogue = archiveAccess.archiveCatalogue;
exports.archiveVersionPdf = archiveAccess.archiveVersionPdf;
exports.archiveClassAssessments = archiveAccess.archiveClassAssessments;
exports.archiveTools = archiveAccess.archiveTools;

const designatedAssessments = require("./designated-assessments.cjs");
exports.designatedAssessments =
    designatedAssessments.designatedAssessments;

const designatedIncoming = require("./designated-incoming.cjs");
exports.designatedIncoming = designatedIncoming.designatedIncoming;

const markingScheme = require("./marking-scheme/api.cjs");
exports.markingSchemeApi = markingScheme.markingSchemeApi;