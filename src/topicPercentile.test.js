import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildTopicPerformance,
  getTopicGroups,
  PAPER_1,
  percentileRank
} from './topicPercentile.js';

const archives = [
  {
    id: 'japan_1',
    title: '2015D Q2',
    paperType: PAPER_1,
    topic: ['Japan Economy'],
    subQuestions: [
      { id: 'x', label: 'a', topic: ['China Diplomacy'] },
      { id: 'y', label: 'b', topic: [] }
    ]
  },
  {
    id: 'cold',
    title: 'Cold War exercise',
    paperType: PAPER_1,
    topic: 'End of Cold War',
    subQuestions: []
  }
];

const valueOf = (stats, topic) =>
  stats.find(entry => entry.topic === topic)?.value;

test('ties share the middle rank and a lone mark has no percentile', () => {
  assert.equal(percentileRank([5, 5, 5, 9], 5), 37.5);
  assert.equal(percentileRank([5], 5), null);
});

test('links with underscores resolve to the right document and part', () => {
  assert.deepEqual(
    getTopicGroups(archives, 'japan_1_y').sort(),
    ['Japan', PAPER_1].sort()
  );
  assert.deepEqual(
    getTopicGroups(archives, 'japan_1_x').sort(),
    ['China', 'Japan', PAPER_1].sort()
  );
});

test('a shared assessment ranks students within their own class', () => {
  const items = [{
    name: 'Shared',
    linkedDocId: 'cold',
    fullMark: 10,
    marks: { me: 6, mate: 4, other1: 9, other2: 10 }
  }];
  const options = { items, archives, studentId: 'me' };

  assert.equal(
    valueOf(
      buildTopicPerformance({ ...options, classStudentIds: ['me', 'mate'] }),
      'Cold War'
    ),
    75
  );
  assert.equal(valueOf(buildTopicPerformance(options), 'Cold War'), 37.5);
});

test('all subsections count, and each section uses its own marks', () => {
  const items = [{
    name: 'UT',
    paperFullMark: 100,
    sectionsConfig: [
      {
        id: 's1',
        name: 'DBQ',
        linkedDocId: 'cold',
        hasSubSections: true,
        fullMark: 10,
        weight: 1,
        subSections: [
          { id: 'p1', name: 'a', fullMark: 5 },
          { id: 'p2', name: 'b', fullMark: 5 }
        ]
      },
      { id: 's2', name: 'Other', linkedDocId: 'japan_1', fullMark: 10, weight: 1 }
    ],
    marks: {
      me: { p1: 1, p2: 5, s2: 1 },
      mate: { p1: 3, p2: 0, s2: 9 }
    }
  }];

  const student = buildTopicPerformance({ items, archives, studentId: 'me' });
  assert.equal(valueOf(student, 'Cold War'), 75);
  assert.equal(valueOf(student, 'Japan'), 25);

  const wholeClass = buildTopicPerformance({ items, archives });
  assert.equal(valueOf(wholeClass, 'Cold War'), 45);
});

test('corrections, missing marks and companion fields are left out', () => {
  const marks = { me: 0, mate: 4, me_deduction: 1, me_comment: 'x' };
  const stats = buildTopicPerformance({
    items: [
      { name: 'Quiz', linkedDocId: 'cold', fullMark: 10, marks },
      { name: 'Quiz corr', linkedDocId: 'cold', fullMark: 10, marks: { me: 9, mate: 1 } },
      { name: 'Absent', linkedDocId: 'cold', fullMark: 10, marks: { me: '', mate: 1, b: 2 } }
    ],
    archives,
    studentId: 'me'
  });

  assert.deepEqual(
    stats.find(entry => entry.topic === 'Cold War'),
    { topic: 'Cold War', value: 25, count: 1 }
  );
});
