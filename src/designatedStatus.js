// Pure helpers for the designated-assessment workspace and document wizard.

export function linkedParts(archive, linkedDocId) {
  if (!archive || !linkedDocId) return [];

  return archive.id === linkedDocId
    ? archive.subQuestions || []
    : (archive.subQuestions || []).filter(child =>
      `${archive.id}_${child.id}` === linkedDocId
    );
}

// Mirrors functions/designated-language.cjs linkReady: every linked part has
// wording in the language, and a DBQ also has that language's question PDF.
export function languageReady(archive, linkedDocId, language) {
  if (!['en', 'zh'].includes(language)) return false;

  const parts = linkedParts(archive, linkedDocId);
  const field = language === 'zh' ? 'contentChi' : 'content';

  const wordingReady = parts.length > 0 &&
    parts.every(child => String(child[field] || '').trim());

  const pdf = language === 'zh' ? archive?.fileUrlChi : archive?.fileUrl;

  return wordingReady &&
    (archive.paperType !== 'Paper 1 (DBQ)' || Boolean(pdf));
}

export function findLinkArchive(archives, linkedDocId) {
  if (!linkedDocId) return null;

  return archives.find(archive =>
    archive.id === linkedDocId ||
    (archive.subQuestions || []).some(child =>
      `${archive.id}_${child.id}` === linkedDocId
    )
  ) || null;
}

// What one class still needs for one list entry.
//   linked            the class copy shows its document
//   needs-document    nothing is linked yet
//   needs-translation the common document lacks this class's language
//   ready-to-link     the translation exists; the copy only needs syncing
//   no-copy           the common item has no Marks copy for this class
//   unknown           the linked document is not in the loaded catalogue
export function classStatus({
  common = null,
  copy = null,
  archives = [],
  language = ''
}) {
  const known = ['en', 'zh'].includes(language);

  if (copy?.linkedDocId) {
    const archive = findLinkArchive(archives, copy.linkedDocId);

    return known && archive && !languageReady(archive, copy.linkedDocId, language)
      ? 'needs-translation'
      : 'linked';
  }

  if (!common?.linkedDocId) return 'needs-document';

  const archive = findLinkArchive(archives, common.linkedDocId);

  if (!archive || !known) return 'unknown';

  if (!languageReady(archive, common.linkedDocId, language)) {
    return 'needs-translation';
  }

  return copy ? 'ready-to-link' : 'no-copy';
}

// The document a class's translation must be added to.
export function translationLink(common = null, copy = null) {
  return copy?.linkedDocId || common?.linkedDocId || '';
}

export const STATUS_TEXT = {
  linked: 'Ready',
  'needs-document': 'Needs a document',
  'needs-translation': 'Needs translation',
  'ready-to-link': 'Finish linking',
  'no-copy': 'No Marks copy',
  unknown: 'Check document'
};

export function needsAction(status) {
  return [
    'needs-document',
    'needs-translation',
    'ready-to-link',
    'unknown'
  ].includes(status);
}

// Common items whose document is linked only on class copies.
export function promotableItems(common = [], boundCopies = []) {
  return common.filter(item =>
    !item.linkedDocId &&
    boundCopies.some(copy =>
      copy.commonId === item.id && copy.linkedDocId
    )
  );
}

export function schoolYear(year) {
  const number = parseInt(year, 10);

  return number
    ? `${number}-${String(number + 1).slice(-2)}`
    : String(year || '');
}

// Same naming rules as the archive batch uploader in App.jsx.
export function suggestArchiveTitle({ origin, year, tierName = '' }) {
  const number = parseInt(year, 10);

  if (origin === 'Internal School Exam') {
    let tier = String(tierName)
      .replace(/1st UT/i, 'UT1')
      .replace(/2nd UT/i, 'UT2')
      .replace(/1st Exam/i, 'EXAM1')
      .replace(/2nd Exam/i, 'EXAM2');

    if (String(tierName).includes('S6 DSE')) tier = 'S6 Post-mock';

    return `KTLS ${schoolYear(year)} ${tier}`.trim();
  }

  if (origin === 'Mock Examination') {
    return `[school name] ${schoolYear(year)} Mock`;
  }

  if (origin === 'Quiz' || origin === 'Exercise') {
    return '[Topic] - [Question type/any remarks]';
  }

  if (origin === 'DSE Pastpaper') return String(number || year || '');

  return '';
}

export const TITLE_HINTS = {
  'DSE Pastpaper': 'The year only, e.g. 2019.',
  'CE/AL': 'The examination and year, e.g. 1998 CE.',
  'Internal School Exam': 'KTLS, school year and assessment, e.g. KTLS 2025-26 S4 UT1.',
  'Mock Examination': 'School, school year and "Mock", e.g. ABC College 2025-26 Mock.',
  Quiz: 'Topic - question type or remarks, e.g. Japan 1900-45 - Explain.',
  Exercise: 'Topic - question type or remarks, e.g. Cold War - Compare.'
};

// Titles of the records a new batch creates: DBQs get "D Q<n>", essays "E".
export function previewRecordTitles(title, questions = []) {
  let highest = 0;

  questions.forEach(question => {
    const number = String(question.questionNumber || '');
    if (/^[1-9]\d*$/.test(number)) highest = Math.max(highest, Number(number));
  });

  const base = String(title || '').trim();

  return questions.map(question => {
    if (question.paperType === 'Paper 2 (Essay)') return `${base}E`;

    let number = String(question.questionNumber || '');

    if (!number) {
      highest += 1;
      number = String(highest);
    }

    return `${base}D Q${number}`;
  });
}
