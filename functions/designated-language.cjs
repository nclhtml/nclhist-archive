"use strict";

// Class language shown on the designated pages; mirrors designated-incoming.
function classLanguage(languages, className) {
    const saved = languages?.[className];

    if (saved === "zh" || saved === "en") return saved;
    if (/CMI/i.test(className)) return "zh";
    if (/EMI/i.test(className)) return "en";
    return "";
}

// Same rule as the document linker: every linked part has wording in the
// class language, and a DBQ also has that language's question PDF.
function linkReady(archive, linkedDocId, language) {
    if (!archive || !linkedDocId || !["zh", "en"].includes(language)) {
        return false;
    }

    const children = archive.id === linkedDocId
        ? archive.subQuestions || []
        : (archive.subQuestions || []).filter(child =>
            `${archive.id}_${child.id}` === linkedDocId
        );

    const field = language === "zh" ? "contentChi" : "content";

    const wordingReady = children.length > 0 &&
        children.every(child => String(child[field] || "").trim());

    const pdf = language === "zh" ? archive.fileUrlChi : archive.fileUrl;

    return wordingReady &&
        (archive.paperType !== "Paper 1 (DBQ)" || Boolean(pdf));
}

module.exports = { classLanguage, linkReady };
