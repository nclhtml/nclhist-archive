import test from 'node:test';
import assert from 'node:assert/strict';
import { gateTopics, openTopics, unlockedTier } from './progressionModel.js';

test('a tier opens immediately or once its Hong Kong date is reached', () => {
  const access = { s4: { 1: { immediate: true }, 2: '2026-01-10T08:00', 3: { date: '2026-09-01T08:00' } } };
  assert.equal(unlockedTier(access, 's4', '2026-01-09T23:59'), 1);
  assert.equal(unlockedTier(access, 's4', '2026-01-10T08:00'), 2);
  assert.equal(unlockedTier(access, 's5', '2030-01-01T00:00'), 0);
});

test('locked topics are closed, labelled, and left out of open topics', () => {
  const topicTier = { ww1: 1, ww2: 2, china: 6 };
  const gated = gateTopics([{ id: 'ww1', ready: true }, { id: 'ww2', ready: true }, { id: 'china', ready: true }], topicTier, 1, tier => `T${tier}`);
  assert.deepEqual(gated.map(topic => [topic.ready, topic.sealed]), [[true, undefined], [false, 'T2'], [false, 'T6']]);
  assert.deepEqual(openTopics(topicTier, Infinity, ['ww1', 'china']), ['ww1', 'china']);
});
