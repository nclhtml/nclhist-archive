import assert from 'node:assert/strict';
import test from 'node:test';

import { groupByFolder, resolveSaved } from './savedModel.js';

const archives = [
  { id: 'p1', title: '2019 Q1', subQuestions: [{ id: 'a', label: '2' }] },
  { id: 'p2', title: '2020 Q3' }
];

test('saved IDs resolve only against permitted archives, including sub-questions', () => {
  const items = resolveSaved(['p1_a', 'p2', 'locked', 'p2', 42], archives);
  assert.deepEqual(items.map(item => item.uniqueId), ['p1_a', 'p2']);
  assert.equal(items[0].specificChild.label, '2');
});

test('files are grouped into folders or left loose', () => {
  const items = resolveSaved(['p1', 'p2'], archives);
  const { groups, loose } = groupByFolder(items, [{ id: 'f', name: 'Revise', items: ['p2', 'gone'] }]);
  assert.deepEqual(groups[0].items.map(item => item.uniqueId), ['p2']);
  assert.deepEqual(loose.map(item => item.uniqueId), ['p1']);
});
