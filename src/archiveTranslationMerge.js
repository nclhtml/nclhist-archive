export const DBQ = 'Paper 1 (DBQ)';
const ESSAY = 'Paper 2 (Essay)';

const isObject = value =>
  value !== null &&
  typeof value === 'object' &&
  !Array.isArray(value);

const isBlank = value =>
  value === undefined ||
  value === null ||
  (typeof value === 'string' && value.trim() === '');

function readText(value, description) {
  if (value === undefined || value === null) return '';

  if (typeof value !== 'string') {
    throw new Error(`${description} must be text.`);
  }

  return value;
}

function readNumber(value, description) {
  if (
    typeof value !== 'string' &&
    typeof value !== 'number'
  ) {
    throw new Error(
      `${description} needs the original DBQ question number.`
    );
  }

  const text = String(value).trim();

  if (!/^[1-9]\d*$/.test(text)) {
    throw new Error(
      `${description} must be an original question number such as "1" or "3".`
    );
  }

  return String(Number(text));
}

function labelKey(value, description) {
  if (
    typeof value !== 'string' &&
    typeof value !== 'number'
  ) {
    throw new Error(`${description} needs a sub-question label.`);
  }

  const key = String(value)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '');

  if (!key) {
    throw new Error(`${description} has an empty sub-question label.`);
  }

  // Do not remove parentheses:
  // "b(i)" must not silently become a different label such as "bi".
  return key;
}

function questionKey(question, description) {
  if (!isObject(question)) {
    throw new Error(`${description} must be an object.`);
  }

  if (question.paperType === DBQ) {
    return `dbq:${readNumber(
      question.questionNumber,
      `${description}.questionNumber`
    )}`;
  }

  if (question.paperType === ESSAY) {
    return 'essay';
  }

  throw new Error(
    `${description}: paperType must be "${DBQ}" or "${ESSAY}".`
  );
}

function indexQuestions(questions, description) {
  if (!Array.isArray(questions) || questions.length === 0) {
    throw new Error(`${description} contains no question sets.`);
  }

  const result = new Map();

  questions.forEach((question, index) => {
    const prefix = `${description}, question set ${index + 1}`;
    const key = questionKey(question, prefix);

    if (result.has(key)) {
      throw new Error(
        `${description} contains duplicate ${key} question sets. ` +
        'The importer will not guess which record to use.'
      );
    }

    if (
      !Array.isArray(question.subQuestions) ||
      question.subQuestions.length === 0
    ) {
      throw new Error(`${prefix} needs a non-empty subQuestions array.`);
    }

    result.set(key, question);
  });

  return result;
}

function indexSubQuestions(subQuestions, description) {
  const result = new Map();

  subQuestions.forEach((sub, index) => {
    if (!isObject(sub)) {
      throw new Error(
        `${description}, sub-question ${index + 1} must be an object.`
      );
    }

    const key = labelKey(
      sub.label,
      `${description}, sub-question ${index + 1}`
    );

    if (result.has(key)) {
      throw new Error(
        `${description} contains duplicate label "${key}".`
      );
    }

    result.set(key, sub);
  });

  return result;
}

function readPages(value, source, description) {
  const text = readText(value, description)
    .trim()
    .replace(/[–—]/g, '-')
    .replace(/，/g, ',');

  if (!text) return '';

  if (!source?.file || !source?.pdf) {
    throw new Error(
      `${description}: upload its matching source PDF first.`
    );
  }

  const pattern =
    /^[1-9]\d*(?:\s*-\s*[1-9]\d*)?(?:\s*,\s*[1-9]\d*(?:\s*-\s*[1-9]\d*)?)*$/;

  if (!pattern.test(text)) {
    throw new Error(
      `${description}: use pages such as "2", "2-3", or "2, 4-6".`
    );
  }

  const pageCount = source.pdf.getPageCount();

  for (const part of text.split(',')) {
    const bounds = part.trim().split('-').map(Number);
    const start = bounds[0];
    const end = bounds.length === 2 ? bounds[1] : start;

    if (
      !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(end) ||
      start < 1 ||
      end < start ||
      end > pageCount
    ) {
      throw new Error(
        `${description}: "${part.trim()}" is invalid. ` +
        `Its source PDF has ${pageCount} pages.`
      );
    }
  }

  return text;
}

export function parseTranslationJson(text) {
  let clean = text.trim();

  const fence = clean.match(
    /^```(?:json)?\s*([\s\S]*?)\s*```$/i
  );

  if (fence) clean = fence[1].trim();

  let parsed;

  try {
    parsed = JSON.parse(clean);
  } catch {
    throw new Error(
      'Paste the complete valid JSON response, including its opening ' +
      'and closing brackets or braces.'
    );
  }

  if (Array.isArray(parsed)) return parsed;

  if (isObject(parsed) && Array.isArray(parsed.questions)) {
    return parsed.questions;
  }

  if (isObject(parsed) && Array.isArray(parsed.subQuestions)) {
    return [parsed];
  }

  throw new Error(
    'Expected an object containing "questions": [...], ' +
    'a question-set array, or one question-set object.'
  );
}

export function mergeMissingTranslation({
  form,
  rows,
  language,
  sources
}) {
  if (!['en', 'zh'].includes(language)) {
    throw new Error('Choose the English or Chinese tab first.');
  }

  // Preserve existing source-file bindings.
  // Never silently rebind previously imported ranges to another PDF.
  const bindings = { ...(form.aiSourceFiles || {}) };

  for (const [role, originalFile] of Object.entries(bindings)) {
    if (sources[role]?.file !== originalFile) {
      throw new Error(
        'A PDF used by an earlier AI import has changed.\n\n' +
        'Close and reopen the editor, then upload the correct PDFs ' +
        'and import again. Existing page ranges must not be assigned ' +
        'to a different source file.'
      );
    }
  }

  const existing = indexQuestions(
    form.questions,
    'The current editor'
  );

  const imported = indexQuestions(
    rows,
    'The AI JSON'
  );

  // Require the same complete set of question records.
  // No positional matching, record creation, or record removal.
  if (
    existing.size !== imported.size ||
    [...existing.keys()].some(key => !imported.has(key))
  ) {
    throw new Error(
      'The AI JSON does not match the question sets in this editor.\n\n' +
      `Editor: ${[...existing.keys()].join(', ')}\n` +
      `AI JSON: ${[...imported.keys()].join(', ')}\n\n` +
      'Ask the AI to extract this same complete examination, preserving ' +
      'the original DBQ questionNumber values and grouping all essays ' +
      'in one Paper 2 (Essay) object.\n\n' +
      'Nothing has been changed.'
    );
  }

  const chinese = language === 'zh';

  const contentField = chinese ? 'contentChi' : 'content';
  const performanceField = chinese
    ? 'candidatePerformanceChi'
    : 'candidatePerformance';

  const pagesField = chinese ? 'pagesStrChi' : 'pagesStr';
  const answerPagesField = chinese
    ? 'ansPagesStrChi'
    : 'ansPagesStr';

  const answerSourceField = chinese
    ? 'ansSourceChi'
    : 'ansSource';

  const fileField = chinese ? 'fileUrlChi' : 'fileUrl';
  const answerFileField = chinese
    ? 'answerFileUrlChi'
    : 'answerFileUrl';

  const mainRole = `question_${language}`;
  const answerRole = `answer_${language}`;

  let filledFields = 0;
  const changes = [];

  const bindSource = role => {
    const file = sources[role]?.file;

    if (!file) {
      throw new Error(`The ${role} source PDF is missing.`);
    }

    bindings[role] = file;
  };

  const questions = form.questions.map(question => {
    const key = questionKey(question, 'Current question');
    const incoming = imported.get(key);

    const currentSubs = indexSubQuestions(
      question.subQuestions,
      `Editor ${key}`
    );

    const incomingSubs = indexSubQuestions(
      incoming.subQuestions,
      `AI ${key}`
    );

    if (
      currentSubs.size !== incomingSubs.size ||
      [...currentSubs.keys()].some(label => !incomingSubs.has(label))
    ) {
      throw new Error(
        `${key}: the sub-question labels do not match.\n\n` +
        `Editor: ${[...currentSubs.keys()].join(', ')}\n` +
        `AI JSON: ${[...incomingSubs.keys()].join(', ')}\n\n` +
        'No sub-questions will be added, deleted, or matched by position.'
      );
    }

    // Only explicitly permitted fields are copied from AI output.
    // IDs, URLs, tags, marks, samples, and all other fields are retained.
    const next = {
      ...question,
      subQuestions: question.subQuestions.map(sub => {
        const label = labelKey(sub.label, 'Current sub-question');
        const incomingSub = incomingSubs.get(label);
        const nextSub = { ...sub };

        for (const field of [contentField, performanceField]) {
          const value = readText(
            incomingSub[field],
            `${key}, ${label}.${field}`
          );

          if (isBlank(sub[field]) && value.trim()) {
            nextSub[field] = value;
            filledFields++;
            changes.push(`${key} / ${sub.label}: ${field}`);
          }
        }

        return nextSub;
      })
    };

    const questionPages = readPages(
      incoming[pagesField],
      sources[mainRole],
      `${key}.${pagesField}`
    );

    const rawAnswerPages = readText(
      incoming[answerPagesField],
      `${key}.${answerPagesField}`
    );

    let answerSource = incoming[answerSourceField];

    if (isBlank(answerSource)) {
      if (rawAnswerPages.trim()) {
        throw new Error(
          `${key}: specify ${answerSourceField} as "main" or "answer" ` +
          'when providing answer pages.'
        );
      }

      answerSource = 'main';
    }

    if (!['main', 'answer'].includes(answerSource)) {
      throw new Error(
        `${key}.${answerSourceField} must be "main" or "answer".`
      );
    }

    const answerSourceRole =
      answerSource === 'main' ? mainRole : answerRole;

    const answerPages = readPages(
      rawAnswerPages,
      sources[answerSourceRole],
      `${key}.${answerPagesField}`
    );

    // A saved attachment is never detached or replaced by this importer.
    // Existing manually entered page ranges are also retained.
    if (
      !question[fileField] &&
      isBlank(question[pagesField]) &&
      questionPages
    ) {
      next[pagesField] = questionPages;
      bindSource(mainRole);
      filledFields++;
      changes.push(`${key}: ${pagesField} = ${questionPages}`);
    }

    if (
      !question[answerFileField] &&
      isBlank(question[answerPagesField]) &&
      answerPages
    ) {
      next[answerPagesField] = answerPages;
      next[answerSourceField] = answerSource;
      bindSource(answerSourceRole);
      filledFields++;
      changes.push(
        `${key}: ${answerPagesField} = ${answerPages} (${answerSource})`
      );
    }

    return next;
  });

  return {
    form: {
      ...form,
      questions,
      aiSourceFiles: bindings
    },
    filledFields,
    changes
  };
}
