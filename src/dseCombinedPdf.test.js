import assert from 'node:assert/strict';
import test from 'node:test';

import { getDsePaperFormat, parsePaper2Question, readResponseWithProgress } from './dseCombinedPdf.js';

test('reports download progress and returns the complete file', async () => {
  const bytes = new Uint8Array(300_000).map((_, index) => index % 251);
  const response = new Response(new Blob([bytes]).stream(), {
    headers: { 'content-length': String(bytes.length) }
  });
  const reported = [];

  const buffer = await readResponseWithProgress(response, fraction => reported.push(fraction));

  assert.deepEqual(new Uint8Array(buffer), bytes);
  assert.equal(reported.at(-1), 1);
  assert.ok(reported.every((value, index) => index === 0 || value >= reported[index - 1]));
});

test('uses the exam durations printed on each era of papers', () => {
  assert.deepEqual(
    [2013, 2017, 2018, 2024, 2025].map(year => {
      const format = getDsePaperFormat(year);
      return [format.paper1Minutes, format.paper2Minutes, format.chooseThree];
    }),
    [[105, 75, false], [105, 90, false], [120, 90, false], [105, 90, true], [120, 90, false]]
  );
});

test('splits inline essay options into sub-items and strips saved mark allocations', () => {
  const parsed = parsePaper2Question(
    '\u2018Statement.\u2019 Select one of the following. (25 marks) (i) ASEAN \u2013 political problems (ii) The United Nations \u2013 population problems',
    false
  );

  assert.deepEqual(parsed, {
    main: ['\u2018Statement.\u2019 Select one of the following.'],
    subItems: [
      { label: '(i)', text: 'ASEAN \u2013 political problems' },
      { label: '(ii)', text: 'The United Nations \u2013 population problems' }
    ]
  });
});

test('removes stray spaces between Chinese characters without joining Latin words', () => {
  const parsed = parsePaper2Question('直 至 1941 年 ， 華人 領袖 有多重要？（25 分）\n（i） 東南亞 國家聯盟', true);

  assert.deepEqual(parsed, {
    main: ['直至 1941 年，華人領袖有多重要？'],
    subItems: [{ label: '(i)', text: '東南亞國家聯盟' }]
  });
});
