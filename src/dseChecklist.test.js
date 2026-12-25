import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildClassChecklist,
  buildStudentChecklist,
  getCell,
  getDseYears,
  UNKNOWN_ESSAY
} from './dseChecklist.js';

const DBQ = 'Paper 1 (DBQ)';
const ESSAY = 'Paper 2 (Essay)';
const origin = 'DSE Pastpaper';
const full = { full: true };

const parts = ['a', 'b', 'c'].map(label => ({ id: label, label }));

const archives = [
  { id: 'd1', origin, year: 2015, title: '2015D Q1', paperType: DBQ, subQuestions: parts, archiveAccess: full },
  { id: 'd2', origin, year: '2015', title: 'renamed', questionNumber: '2', paperType: DBQ, subQuestions: parts, archiveAccess: full },
  {
    id: 'e',
    origin,
    year: 2015,
    title: '2015E',
    paperType: ESSAY,
    subQuestions: [1, 2, 3].map(number => ({ id: `n${number}`, label: String(number) })),
    archiveAccess: full
  },
  { id: 'sp', origin, year: 'SP', title: 'SPD Q1', paperType: DBQ, subQuestions: parts },
  { id: 'mock', origin: 'Mock Examination', year: 2015, title: 'MockD Q3', paperType: DBQ, subQuestions: parts }
];

const student = (items, extra = {}) =>
  buildStudentChecklist({
    items,
    archives,
    studentId: 'me',
    classStudentIds: ['me', 'mate'],
    ...extra
  });

test('years run from 2012 to the newest paper', () => {
  const years = getDseYears(2026);
  assert.equal(years[0], '2012');
  assert.equal(years.at(-1), '2026');
  assert.equal(years.length, 15);
});

test('attempted, missing, pending and unassigned are told apart', () => {
  const work = marks => [{ name: 'W', linkedDocId: 'd1', fullMark: 10, marks }];
  const status = marks => getCell(student(work(marks)), '2015', 'dbq', '1')?.status;

  assert.equal(status({ me: 0, mate: 4 }), 'attempted');
  assert.equal(status({ me: '', mate: 4 }), 'missing');
  assert.equal(status({ mate: 4 }), 'missing');
  assert.equal(status({}), 'pending');
  assert.equal(status({ otherClass: 4 }), 'pending');
  assert.equal(getCell(student(work({ me: 1 })), '2015', 'dbq', '2'), null);
});

test('only dated DSE papers count, and corrections do not', () => {
  const cells = student([
    { name: 'SP', linkedDocId: 'sp', marks: { me: 1 } },
    { name: 'Mock', linkedDocId: 'mock', marks: { me: 1 } },
    { name: 'DBQ Corr', linkedDocId: 'd1', marks: { me: 1 } }
  ]);

  assert.equal(cells.size, 0);
});

test('parts are listed until the whole DBQ is done', () => {
  const partWork = label => ({ name: label, linkedDocId: `d2_${label}`, marks: { me: 1 } });
  const cell = items => getCell(student(items), '2015', 'dbq', '2');

  assert.deepEqual(cell([partWork('b'), partWork('a')]).parts, ['(a)', '(b)']);
  assert.equal(cell(['a', 'b', 'c'].map(partWork)).parts, null);
  assert.equal(
    cell([partWork('a'), { name: 'All', linkedDocId: 'd2', marks: { me: 5 } }]).parts,
    null
  );
});

test('a DBQ section with blank parts shows the parts that have marks', () => {
  const item = {
    name: 'Exam',
    sectionsConfig: [{
      id: 's',
      name: 'DBQ',
      linkedDocId: 'd1',
      hasSubSections: true,
      subSections: [{ id: 'p', name: 'Q1(a)' }, { id: 'q', name: 'b(i)' }]
    }]
  };
  const partsFor = marks => getCell(
    student([{ ...item, marks }]), '2015', 'dbq', '1'
  ).parts;

  assert.deepEqual(partsFor({ me: { q: 2 } }), ['(b)(i)']);
  assert.equal(partsFor({ me: { p: 1, q: 2 } }), null);
  assert.equal(partsFor({ me: 40 }), null);
});

test('any attempt wins over a missing one', () => {
  const missing = { name: 'A', linkedDocId: 'd1', marks: { mate: 1 } };
  const done = { name: 'B', linkedDocId: 'd1', marks: { me: 1 } };

  [[missing, done], [done, missing]].forEach(items => {
    const cell = getCell(student(items), '2015', 'dbq', '1');
    assert.equal(cell.status, 'attempted');
    assert.deepEqual(cell.works, ['B']);
  });
});

test('an essay the student chose not to answer is not missing', () => {
  const exam = marks => [{
    name: 'Exam',
    scaleTotalTo100: false,
    sectionsConfig: [
      { id: 's1', name: 'Essay 1', linkedDocId: 'e_n1', fullMark: 25 },
      { id: 's2', name: 'Essay 2', linkedDocId: 'e_n2', fullMark: 25 }
    ],
    marks
  }];
  const mate = { s1: 5, s2: 5 };

  const sat = student(exam({ me: { s1: 9 }, mate }));
  assert.equal(getCell(sat, '2015', 'essay', '1').status, 'attempted');
  assert.equal(getCell(sat, '2015', 'essay', '2'), null);

  const absent = student(exam({ mate }));
  assert.equal(getCell(absent, '2015', 'essay', '2').status, 'missing');
});

test('a whole essay paper uses a clear question number, else "?"', () => {
  const work = name => [{ name, linkedDocId: 'e', marks: { me: 1 } }];

  assert.ok(getCell(student(work('2015 DSE Q3')), '2015', 'essay', '3'));
  assert.ok(getCell(student(work('2015 第3題')), '2015', 'essay', '3'));
  assert.ok(getCell(student(work('2015 Essay')), '2015', 'essay', UNKNOWN_ESSAY));
  assert.ok(getCell(student(work('Q1 or Q2')), '2015', 'essay', UNKNOWN_ESSAY));
});

test('class counts include each class student once', () => {
  const cells = buildClassChecklist({
    items: [
      { name: 'A', linkedDocId: 'd1', marks: { me: 1, otherClass: 3 } },
      { name: 'B', linkedDocId: 'd1', marks: { me: 2, mate: 3 } },
      { name: 'C', linkedDocId: 'e_n1', marks: {} }
    ],
    archives,
    classStudentIds: ['me', 'mate']
  });

  assert.equal(getCell(cells, '2015', 'dbq', '1').count, 2);
  assert.equal(getCell(cells, '2015', 'essay', '1').count, 0);
});

test('results below half marks are flagged, using the best attempt', () => {
  const work = (mark, name = 'W') => ({
    name, linkedDocId: 'd1', fullMark: 10, marks: { me: mark, mate: 9 }
  });
  const low = (items, extra) =>
    getCell(student(items, extra), '2015', 'dbq', '1').lowScore;

  assert.deepEqual(low([work(4)]), { mark: 4, fullMark: 10 });
  assert.deepEqual(low([work(0)]), { mark: 0, fullMark: 10 });
  assert.equal(low([work(5)]), null);
  assert.equal(low([work(''), work(8)]), null);
  assert.equal(low([work(''), work('')]), null);
  assert.equal(low([work(2), work(7)]), null);
  assert.equal(low([work(7), work(2)]), null);
});

test('an undisclosed low mark is never flagged', () => {
  const items = [
    { name: 'Hidden', linkedDocId: 'd1', fullMark: 10, marks: { me: 1 } }
  ];
  const cell = getCell(
    student(items, { canShowScore: item => item.name !== 'Hidden' }),
    '2015', 'dbq', '1'
  );

  assert.equal(cell.status, 'attempted');
  assert.equal(cell.lowScore, null);
});

test('low marks use the question itself, not the whole paper', () => {
  const cells = student([{
    name: 'Exam',
    sectionsConfig: [
      {
        id: 's1', name: 'DBQ', linkedDocId: 'd1', hasSubSections: true, fullMark: 99,
        subSections: [{ id: 'p', name: 'a', fullMark: 4 }, { id: 'q', name: 'b', fullMark: 6 }]
      },
      { id: 's2', name: 'Essay', linkedDocId: 'e_n1', fullMark: 25 }
    ],
    marks: { me: { p: 1, q: 2, s2: 20 } }
  }]);

  assert.deepEqual(
    getCell(cells, '2015', 'dbq', '1').lowScore,
    { mark: 3, fullMark: 10 }
  );
  assert.equal(getCell(cells, '2015', 'essay', '1').lowScore, null);
});

test('separately marked parts are added together', () => {
  const part = (label, mark, fullMark) => ({
    name: label, linkedDocId: `d2_${label}`, fullMark, marks: { me: mark }
  });
  const low = items => getCell(student(items), '2015', 'dbq', '2').lowScore;

  assert.equal(low([part('a', 1, 4), part('b', 7, 8)]), null);
  assert.deepEqual(
    low([part('a', 1, 4), part('b', 3, 8)]),
    { mark: 4, fullMark: 12 }
  );
});
