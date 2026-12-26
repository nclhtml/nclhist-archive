export const DBQ_QUESTIONS = ['Q1', 'Q2', 'Q3', 'Q4'];
export const ESSAY_QUESTIONS = ['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7'];

export const CATEGORY_NAMES = [
  'First World War',
  'Second World War',
  'Cold War',
  'China',
  'Hong Kong',
  'Japan',
  'Intl. Cooperation'
];

export function ensureArray(value) {
  const values = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? [value]
      : [];

  return values
    .filter(item => typeof item === 'string')
    .map(item => item.trim())
    .filter(Boolean);
}

export function getCategory(topic) {
  const text = String(topic || '').toLowerCase();

  if (text.includes('first world war') || text.includes('ww1')) return 'First World War';
  if (text.includes('second world war') || text.includes('ww2')) return 'Second World War';
  if (text.includes('cold war')) return 'Cold War';
  if (text.includes('hong kong') || text.includes('hk')) return 'Hong Kong';
  if (text.includes('china') || text.includes('communist revolution')) return 'China';
  if (text.includes('japan')) return 'Japan';
  if (text.includes('international') || text.includes('cooperation')) return 'Intl. Cooperation';

  return '';
}

export function sortYears(a, b) {
  if (a === b) return 0;
  if (a === 'SP') return -1;
  if (b === 'SP') return 1;
  if (a === 'PP') return -1;
  if (b === 'PP') return 1;

  return a.localeCompare(b, undefined, { numeric: true });
}

// Each question counts once per category, however many topic labels it has.
export function countTopics(grid) {
  const counts = Object.fromEntries(CATEGORY_NAMES.map(category => [category, 0]));

  Object.values(grid).forEach(yearData => {
    Object.values(yearData).forEach(topics => {
      new Set(topics.map(getCategory).filter(Boolean)).forEach(category => {
        counts[category] += 1;
      });
    });
  });

  return counts;
}

// year → question → topic labels, built from the archives this account can see.
export function buildTrendGrids(archives) {
  const dbq = {};
  const essay = {};
  const years = new Set();

  archives
    .filter(item => item.origin === 'DSE Pastpaper')
    .forEach(item => {
      if (item.year === undefined || item.year === null || String(item.year).trim() === '') return;

      const year = String(item.year).trim();
      years.add(year);
      dbq[year] ||= {};
      essay[year] ||= {};

      if (item.paperType === 'Paper 1 (DBQ)') {
        const match = String(item.title || '').match(/\bQ\s*([1-4])\b/i);
        if (match) {
          const question = `Q${match[1]}`;
          dbq[year][question] = [...new Set([...(dbq[year][question] || []), ...ensureArray(item.topic)])];
        }
      }

      if (item.paperType === 'Paper 2 (Essay)') {
        (item.subQuestions || []).forEach(subQuestion => {
          const number = String(subQuestion.label || '').trim().replace(/^Q\s*/i, '');
          const question = `Q${number}`;
          if (!ESSAY_QUESTIONS.includes(question)) return;
          essay[year][question] = [...new Set([...(essay[year][question] || []), ...ensureArray(subQuestion.topic)])];
        });
      }
    });

  return { years: [...years].sort(sortYears), dbq, essay };
}

// Years (rows) × question numbers (columns) for one category: the trend
// table turned on its side so it fits a portrait phone screen.
export function categoryMatrix(grid, years, questions, category) {
  return years.map(year => ({
    year,
    cells: questions.map(question =>
      (grid[year]?.[question] || []).some(topic => getCategory(topic) === category)
    )
  }));
}
