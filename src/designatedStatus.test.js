import assert from 'node:assert/strict';
import test from 'node:test';

import {
  classStatus,
  previewRecordTitles,
  promotableItems,
  suggestArchiveTitle
} from './designatedStatus.js';

const englishOnly = {
  id: 'doc1',
  paperType: 'Paper 1 (DBQ)',
  fileUrl: '/en.pdf',
  fileUrlChi: '',
  subQuestions: [{ id: 's1', label: 'a', content: 'Explain', contentChi: '' }]
};

const bilingual = {
  ...englishOnly,
  fileUrlChi: '/zh.pdf',
  subQuestions: [{ id: 's1', label: 'a', content: 'Explain', contentChi: '解釋' }]
};

test('a common item without a document needs one', () => {
  assert.equal(
    classStatus({ common: { linkedDocId: '' }, copy: { linkedDocId: '' }, archives: [], language: 'zh' }),
    'needs-document'
  );
});

test('a common document missing the class language needs a translation', () => {
  const common = { linkedDocId: 'doc1' };

  assert.equal(
    classStatus({ common, copy: { linkedDocId: '' }, archives: [englishOnly], language: 'zh' }),
    'needs-translation'
  );

  assert.equal(
    classStatus({ common, copy: { linkedDocId: 'doc1' }, archives: [englishOnly], language: 'en' }),
    'linked'
  );
});

test('a translated document only needs syncing for an unlinked copy', () => {
  assert.equal(
    classStatus({
      common: { linkedDocId: 'doc1_s1' },
      copy: { linkedDocId: '' },
      archives: [bilingual],
      language: 'zh'
    }),
    'ready-to-link'
  );
});

test('a linked copy whose document lacks the class language is flagged', () => {
  assert.equal(
    classStatus({ copy: { linkedDocId: 'doc1' }, archives: [englishOnly], language: 'zh' }),
    'needs-translation'
  );
});

test('common items linked only through class copies are promotable', () => {
  const common = [
    { id: 'a', linkedDocId: '' },
    { id: 'b', linkedDocId: 'doc1' },
    { id: 'c', linkedDocId: '' }
  ];

  const copies = [
    { commonId: 'a', linkedDocId: 'doc1' },
    { commonId: 'a', linkedDocId: '' },
    { commonId: 'b', linkedDocId: 'doc1' },
    { commonId: 'c', linkedDocId: '' }
  ];

  assert.deepEqual(promotableItems(common, copies).map(item => item.id), ['a']);
});

test('names follow the origin, year and tier format', () => {
  assert.equal(
    suggestArchiveTitle({ origin: 'Internal School Exam', year: '2025', tierName: 'S4 1st UT' }),
    'KTLS 2025-26 S4 UT1'
  );
  assert.equal(suggestArchiveTitle({ origin: 'Mock Examination', year: '2024' }), '[school name] 2024-25 Mock');
  assert.equal(suggestArchiveTitle({ origin: 'DSE Pastpaper', year: '2019' }), '2019');
});

test('record titles add DBQ numbers and the essay suffix', () => {
  assert.deepEqual(
    previewRecordTitles('2019', [
      { paperType: 'Paper 1 (DBQ)', questionNumber: '2' },
      { paperType: 'Paper 1 (DBQ)', questionNumber: '' },
      { paperType: 'Paper 2 (Essay)' }
    ]),
    ['2019D Q2', '2019D Q3', '2019E']
  );
});
