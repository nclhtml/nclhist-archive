import assert from 'node:assert/strict';
import test from 'node:test';

import { buildTrendGrids, categoryMatrix, countTopics } from './dseTrendModel.js';

const archives = [
  { origin: 'DSE Pastpaper', year: 2019, paperType: 'Paper 1 (DBQ)', title: '2019 Q2', topic: ['Japan', 'Hong Kong'] },
  { origin: 'DSE Pastpaper', year: 'SP', paperType: 'Paper 1 (DBQ)', title: 'SP Q1', topic: 'Cold War' },
  {
    origin: 'DSE Pastpaper', year: 2019, paperType: 'Paper 2 (Essay)',
    subQuestions: [{ label: 'Q3', topic: ['Japan'] }, { label: 'Q9', topic: ['Japan'] }]
  },
  { origin: 'Mock', year: 2020, paperType: 'Paper 1 (DBQ)', title: 'Q1', topic: 'Japan' }
];

test('grids include only accessible DSE records, with SP sorted first', () => {
  const { years, dbq, essay } = buildTrendGrids(archives);
  assert.deepEqual(years, ['SP', '2019']);
  assert.deepEqual(dbq['2019'].Q2, ['Japan', 'Hong Kong']);
  assert.deepEqual(essay['2019'], { Q3: ['Japan'] });
});

test('category matrix marks the questions where a category appeared each year', () => {
  const { years, dbq } = buildTrendGrids(archives);
  assert.deepEqual(categoryMatrix(dbq, years, ['Q1', 'Q2'], 'Japan'), [
    { year: 'SP', cells: [false, false] },
    { year: '2019', cells: [false, true] }
  ]);
  assert.equal(countTopics(dbq).Japan, 1);
});
