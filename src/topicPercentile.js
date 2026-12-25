import {
  assessmentHasSections,
  getAssessmentFullMark,
  getAssessmentStudentTotal,
  getSectionRawFullMark,
  getSectionRawTotal
} from './assessmentScoring.js';

export const TOPIC_GROUPS = {
  China: [
    'China Diplomacy',
    'China Modernisation (First half)',
    'China Modernisation (Second half)',
    'Communist Revolution'
  ],
  'Hong Kong': [
    'HK Economic Development',
    'HK Political Development',
    'HK Relationship with China',
    'HK Roles in Asia-Pacific Rim',
    'HK Social and Cultural Development'
  ],
  Japan: [
    'Japan Diplomacy',
    'Japan Economy',
    'Japan Militarism',
    'Japan Modernisation'
  ],
  'First World War': ['First World War'],
  'Second World War': ['Second World War'],
  'Cold War': ['Cold War Development', 'End of Cold War'],
  'International Cooperation': [
    'International Political and Social Cooperation',
    'International Economic Cooperation'
  ],
  Others: ['Elective', 'General']
};

export const PAPER_1 = 'Paper 1 (DBQ)';
export const PAPER_2 = 'Paper 2 (Essay)';

export const isPaperGroup = topic => topic === PAPER_1 || topic === PAPER_2;

export const isCorrection = item => {
  const name = String(item?.name || '').toLowerCase();
  return name.includes('corr') || name.includes('改正');
};

// Resolves a saved link by exact ID. IDs may themselves contain "_".
export function resolveLinkedArchive(archives, link) {
  if (!link) return null;

  const parent = archives.find(archive => archive.id === link);
  if (parent) return { parent, child: null };

  for (const archive of archives) {
    const child = (archive.subQuestions || []).find(
      question => `${archive.id}_${question.id}` === link
    );

    if (child) return { parent: archive, child };
  }

  return null;
}

// Student IDs that have an entry in this assessment.
// classStudentIds === null means the class list is unavailable.
export function getMarkedStudentIds(item, classStudentIds = null) {
  const allowed = classStudentIds ? new Set(classStudentIds) : null;

  return Object.keys(item?.marks || {}).filter(id =>
    !id.endsWith('_deduction') &&
    !id.endsWith('_comment') &&
    (!allowed || allowed.has(id))
  );
}

// Mid-rank percentile. One mark alone cannot be compared with anyone.
export function percentileRank(values, own) {
  if (values.length < 2) return null;

  const below = values.filter(value => value < own).length;
  const equal = values.filter(value => value === own).length;

  return ((below + 0.5 * equal) / values.length) * 100;
}

const isMark = value => value !== null && Number.isFinite(value);

// Ranks one student for one scoring function.
export function rankStudent({ item, studentId, classStudentIds, getTotal }) {
  const own = getTotal(studentId);
  if (!isMark(own)) return null;

  const ids = new Set(getMarkedStudentIds(item, classStudentIds));
  ids.add(studentId);

  return percentileRank([...ids].map(getTotal).filter(isMark), own);
}

const toList = value =>
  (Array.isArray(value) ? value : [value])
    .filter(entry => typeof entry === 'string' && entry.trim())
    .map(entry => entry.trim().toLowerCase());

export function getTopicGroups(archives, link) {
  const resolved = resolveLinkedArchive(archives, link);
  if (!resolved) return [];

  const { parent, child } = resolved;
  const sources = [parent, ...(child ? [child] : parent.subQuestions || [])];
  const labels = sources.flatMap(source => [
    ...toList(source.topic),
    ...toList(source.tags)
  ]);

  const groups = Object.entries(TOPIC_GROUPS)
    .filter(([, topics]) =>
      topics.some(topic => labels.includes(topic.toLowerCase()))
    )
    .map(([group]) => group);

  const paper = String(parent.paperType || '').toLowerCase();
  const title = String(parent.title || '').toLowerCase();
  const mentions = (...words) =>
    words.some(word =>
      title.includes(word) || labels.some(label => label.includes(word))
    );

  if (paper.includes('1') || mentions('paper 1', 'dbq')) groups.push(PAPER_1);
  if (paper.includes('2') || mentions('paper 2', 'essay')) groups.push(PAPER_2);

  return groups;
}

// A section's own link is more specific than the whole assessment's link.
function getScoredParts(item) {
  const linkedSections = assessmentHasSections(item)
    ? item.sectionsConfig.filter(section => section.linkedDocId)
    : [];

  if (linkedSections.length) {
    return linkedSections.map(section => ({
      link: section.linkedDocId,
      fullMark: getSectionRawFullMark(section),
      getTotal: id => getSectionRawTotal(item.marks?.[id], section)
    }));
  }

  return item.linkedDocId
    ? [{
        link: item.linkedDocId,
        fullMark: getAssessmentFullMark(item),
        getTotal: id => getAssessmentStudentTotal(item, id)
      }]
    : [];
}

/**
 * Average result per topic, highest first, with the two papers pinned on top.
 *
 * Student (studentId set): value is the average class percentile.
 * Class (studentId null): value is the class average score in percent.
 *
 * Callers must pass only disclosed assessments for students.
 */
export function buildTopicPerformance({
  items,
  archives,
  studentId = null,
  classStudentIds = null,
  getGeneratedValue = null
}) {
  const totals = new Map();

  items.forEach(item => {
    if (isCorrection(item)) return;

    getScoredParts(item).forEach(({ link, fullMark, getTotal }) => {
      const groups = getTopicGroups(archives, link);
      if (!groups.length) return;

      let value = null;

      if (getGeneratedValue) {
        value = getGeneratedValue(item);
      } else if (studentId) {
        value = rankStudent({ item, studentId, classStudentIds, getTotal });
      } else {
        const marks = getMarkedStudentIds(item, classStudentIds)
          .map(getTotal)
          .filter(isMark);

        if (marks.length && fullMark > 0) {
          const sum = marks.reduce((total, mark) => total + mark, 0);
          value = (sum / marks.length / fullMark) * 100;
        }
      }

      if (!isMark(value)) return;

      groups.forEach(group => {
        const entry = totals.get(group) || { sum: 0, count: 0 };
        entry.sum += value;
        entry.count += 1;
        totals.set(group, entry);
      });
    });
  });

  return [...totals.entries()]
    .map(([topic, { sum, count }]) => ({ topic, value: sum / count, count }))
    .sort((a, b) =>
      Number(isPaperGroup(b.topic)) - Number(isPaperGroup(a.topic)) ||
      b.value - a.value
    );
}
