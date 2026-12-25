import {
  assessmentHasSections,
  calculateAssessmentTotal,
  getAssessmentFullMark,
  getAssessmentStudentTotal,
  getSectionRawFullMark,
  getSectionRawTotal
} from './assessmentScoring.js';
import {
  getMarkedStudentIds,
  isCorrection,
  PAPER_1,
  PAPER_2,
  resolveLinkedArchive
} from './topicPercentile.js';

export const FIRST_DSE_YEAR = 2012;
export const DBQ_NUMBERS = ['1', '2', '3', '4'];
export const ESSAY_NUMBERS = ['1', '2', '3', '4', '5', '6', '7'];

// Used when a whole essay paper is linked without naming the question.
export const UNKNOWN_ESSAY = '?';

export const STATUS = {
  attempted: 'attempted',
  missing: 'missing',
  pending: 'pending'
};

const STATUS_RANK = { attempted: 3, missing: 2, pending: 1 };

export function getDseYears(newestYear) {
  const last = Math.max(
    FIRST_DSE_YEAR,
    newestYear || new Date().getFullYear()
  );

  return Array.from(
    { length: last - FIRST_DSE_YEAR + 1 },
    (_, index) => String(FIRST_DSE_YEAR + index)
  );
}

function getDbqNumber(archive) {
  const saved = String(archive.questionNumber || '').trim();
  if (DBQ_NUMBERS.includes(saved)) return saved;

  return String(archive.title || '').match(/\bQ\s*([1-4])\b/i)?.[1] || '';
}

function getEssayNumber(label) {
  const number = String(label || '').trim().replace(/^Q\s*/i, '');
  return ESSAY_NUMBERS.includes(number) ? number : '';
}

function readEssayNumbers(text) {
  const pattern = /(?:\bQ(?:uestion)?\s*\.?\s*|第\s*)([1-7])(?!\d)/gi;
  return [...new Set(
    [...String(text || '').matchAll(pattern)].map(match => match[1])
  )];
}

// "a", "2a", "Q2(a)" -> "(a)"; "b(i)" -> "(b)(i)"; other names stay as typed.
const readPart = name => {
  const text = String(name || '').trim();
  const match = text.match(
    /^(?:part|q)?\s*\d*\s*\(?([a-z])\)?\s*(\([ivx]+\))?$/i
  );

  return match
    ? `(${match[1].toLowerCase()})${(match[2] || '').toLowerCase()}`
    : text;
};

const hasNumber = value =>
  value !== null &&
  value !== undefined &&
  typeof value !== 'object' &&
  String(value).trim() !== '' &&
  Number.isFinite(Number(value));

// Old records may hold one total even though sections were added later.
const hasTotalOnly = (item, id) =>
  assessmentHasSections(item) && hasNumber(item.marks?.[id]);

export const hasAnyMark = (item, id) =>
  hasTotalOnly(item, id) ||
  calculateAssessmentTotal(item.marks?.[id], item) !== null;

const toScore = (mark, fullMark) =>
  hasNumber(mark) && Number(fullMark) > 0
    ? { mark: Number(mark), fullMark: Number(fullMark) }
    : null;

function sectionTarget(item, section) {
  const subSections = section.hasSubSections ? section.subSections || [] : [];

  return {
    link: section.linkedDocId,
    label: section.name,
    subSections,
    hasMark: id => getSectionRawTotal(item.marks?.[id], section) !== null,
    getScore: id => toScore(
      getSectionRawTotal(item.marks?.[id], section),
      getSectionRawFullMark(section)
    )
  };
}

function getTargets(item) {
  const targets = assessmentHasSections(item)
    ? item.sectionsConfig
        .filter(section => section.linkedDocId)
        .map(section => sectionTarget(item, section))
    : [];

  if (item.linkedDocId) {
    targets.push({
      link: item.linkedDocId,
      label: item.name,
      subSections: [],
      hasMark: id => hasAnyMark(item, id),
      getScore: id => toScore(
        getAssessmentStudentTotal(item, id),
        getAssessmentFullMark(item)
      )
    });
  }

  return targets;
}

const hasSubMark = (item, sub) => id => hasNumber(item.marks?.[id]?.[sub.id]);

/**
 * One entry per DSE question covered by an assessment:
 * { item, year, paper, number, hasMark(id), getScore(id) }, plus allParts
 * and getParts(id) for DBQs. getParts returns null when nothing was left out.
 * scoredPart is set when the score covers one linked part only.
 */
function getDseQuestions(item, archives) {
  if (isCorrection(item)) return [];

  return getTargets(item).flatMap(target => {
    const resolved = resolveLinkedArchive(archives, target.link);
    if (!resolved) return [];

    const { parent, child } = resolved;
    const year = String(parent.year ?? '').trim();

    if (parent.origin !== 'DSE Pastpaper' || !/^\d{4}$/.test(year)) return [];

    if (parent.paperType === PAPER_1) {
      const number = getDbqNumber(parent);
      if (!number) return [];

      const base = {
        item,
        year,
        paper: 'dbq',
        number,
        getScore: target.getScore
      };

      if (child) {
        return [{
          ...base,
          // The full list of parts is known only with full document access.
          allParts: parent.archiveAccess?.full === true
            ? (parent.subQuestions || []).map(part => readPart(part.label))
            : null,
          scoredPart: readPart(child.label),
          getParts: () => [readPart(child.label)],
          hasMark: id => target.hasMark(id) || hasTotalOnly(item, id)
        }];
      }

      return [{
        ...base,
        allParts: target.subSections.map(sub => readPart(sub.name)),
        getParts: id => {
          if (hasTotalOnly(item, id)) return null;

          const done = target.subSections.filter(
            sub => hasSubMark(item, sub)(id)
          );

          return done.length < target.subSections.length
            ? done.map(sub => readPart(sub.name))
            : null;
        },
        hasMark: id => target.hasMark(id) || hasTotalOnly(item, id)
      }];
    }

    if (parent.paperType !== PAPER_2) return [];

    const essay = (number, { hasMark, getScore }) => ({
      item,
      year,
      paper: 'essay',
      number,
      hasMark,
      getScore
    });

    if (child) {
      const number = getEssayNumber(child.label);
      return number ? [essay(number, target)] : [];
    }

    const numberedSubs = target.subSections.flatMap(sub =>
      readEssayNumbers(sub.name).map(number =>
        essay(number, {
          hasMark: hasSubMark(item, sub),
          getScore: id => toScore(item.marks?.[id]?.[sub.id], sub.fullMark)
        })
      )
    );

    if (numberedSubs.length) return numberedSubs;

    const numbers = readEssayNumbers(target.label);

    // Several numbers in one name do not show which one was answered.
    return [essay(
      numbers.length === 1 ? numbers[0] : UNKNOWN_ESSAY,
      target
    )];
  });
}

// Also saved in user_progress.dseSelfChecks, so the format must not change.
export const getQuestionKey = (year, paper, number) =>
  `${year}|${paper}|${number}`;

const cellKey = ({ year, paper, number }) =>
  getQuestionKey(year, paper, number);

export const getCell = (cells, year, paper, number) =>
  cells.get(getQuestionKey(year, paper, number)) || null;

const WHOLE = 'whole';

const ratio = ({ mark, fullMark }) => mark / fullMark;

// The best attempt counts, so a good second try clears the reminder.
// Parts done in separate works are added together.
function getLowScore(scores) {
  const counted = scores.has(WHOLE)
    ? [scores.get(WHOLE)]
    : [...scores.values()];

  if (!counted.length) return null;

  const total = counted.reduce((sum, score) => ({
    mark: sum.mark + score.mark,
    fullMark: sum.fullMark + score.fullMark
  }));

  return ratio(total) < 0.5 ? total : null;
}

function getStatus(question, studentId, classStudentIds) {
  if (question.hasMark(studentId)) return STATUS.attempted;

  // Students choose their essays, so a blank essay in a paper they sat
  // is not missing work.
  if (question.paper === 'essay' && hasAnyMark(question.item, studentId)) {
    return null;
  }

  return getMarkedStudentIds(question.item, classStudentIds)
    .some(question.hasMark)
    ? STATUS.missing
    : STATUS.pending;
}

/**
 * Map of cells for one student.
 * parts is null when the whole question was done.
 * lowScore is { mark, fullMark } when the best result is below half marks.
 * canShowScore must reject works whose marks are not disclosed yet.
 */
export function buildStudentChecklist({
  items,
  archives,
  studentId,
  classStudentIds = null,
  treatAsAttempted = false,
  canShowScore = () => true
}) {
  const cells = new Map();

  items.flatMap(item => getDseQuestions(item, archives)).forEach(question => {
    const status = treatAsAttempted
      ? STATUS.attempted
      : getStatus(question, studentId, classStudentIds);

    if (!status) return;

    const key = cellKey(question);
    const work = question.item.name || '';
    const current = cells.get(key);

    if (current && STATUS_RANK[current.status] > STATUS_RANK[status]) return;

    const isBetter =
      !current || STATUS_RANK[status] > STATUS_RANK[current.status];
    const cell = isBetter
      ? { status, works: [], parts: [], whole: false, scores: new Map() }
      : current;

    cell.works.push(work);

    if (
      status === STATUS.attempted &&
      !treatAsAttempted &&
      canShowScore(question.item)
    ) {
      const score = question.getScore(studentId);
      const part = question.scoredPart || WHOLE;
      const best = cell.scores.get(part);

      if (score && (!best || ratio(score) > ratio(best))) {
        cell.scores.set(part, score);
      }
    }

    if (status === STATUS.attempted && question.paper === 'dbq') {
      const parts = treatAsAttempted
        ? null
        : question.getParts(studentId);

      if (!parts) {
        cell.whole = true;
      } else {
        cell.parts = [...new Set([...cell.parts, ...parts])].sort();

        if (
          question.allParts?.length &&
          question.allParts.every(part => cell.parts.includes(part))
        ) {
          cell.whole = true;
        }
      }
    }

    cells.set(key, cell);
  });

  cells.forEach(cell => {
    if (cell.whole || !cell.parts.length) cell.parts = null;
    cell.lowScore = getLowScore(cell.scores);
    delete cell.whole;
    delete cell.scores;
  });

  return cells;
}

/** Map of { count, works } per question for the whole class. */
export function buildClassChecklist({ items, archives, classStudentIds }) {
  const cells = new Map();

  items.flatMap(item => getDseQuestions(item, archives)).forEach(question => {
    const key = cellKey(question);
    const cell = cells.get(key) || { students: new Set(), works: [] };

    getMarkedStudentIds(question.item, classStudentIds)
      .filter(question.hasMark)
      .forEach(id => cell.students.add(id));

    cell.works.push(question.item.name || '');
    cells.set(key, cell);
  });

  return new Map([...cells].map(([key, cell]) => [key, {
    count: cell.students.size,
    works: cell.works
  }]));
}
