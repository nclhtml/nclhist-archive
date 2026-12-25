import assert from 'node:assert/strict';
import test from 'node:test';

import { MIXES, assignedOrders, drillFromAttempt, mixTopics } from './knowledgeLink.js';

test('open assignments become orders, compulsory first then by deadline', () => {
  const now = 1000;
  const orders = assignedOrders([
    { id: 'optional', compulsory: false, startsAt: 0, dueAt: 50, target: 2, completed: 0 },
    { id: 'later', compulsory: true, startsAt: 0, dueAt: 900, target: 2, completed: 1 },
    { id: 'overdue', compulsory: true, startsAt: 0, dueAt: 500, target: 1, completed: 0 },
    { id: 'done', compulsory: true, startsAt: 0, dueAt: 2000, target: 1, completed: 1 },
    { id: 'future', compulsory: true, startsAt: 5000, dueAt: 9000, target: 1 },
    { id: 'cancelled', compulsory: true, cancelled: true, startsAt: 0, dueAt: 2000, target: 1 }
  ], now);

  assert.deepEqual(orders.map(order => order.id), ['overdue', 'later', 'optional']);
  assert.equal(orders[0].urgent, true);
  assert.equal(orders[0].overdue, true);
  assert.equal(orders[1].done, 1);
  assert.equal(orders[2].urgent, false);
});

test('mixes only include topics that are ready in the bank', () => {
  const mixB = MIXES.find(mix => mix.id === 'mix-b');
  const topics = mixTopics(mixB, [
    { id: 'ww1', ready: true },
    { id: 'ww2', ready: false },
    { id: 'japan', ready: true }
  ]);
  assert.deepEqual(topics, ['ww1']);
});

test('submitted attempts map to single-topic or mixed drills', () => {
  const questions = Array.from({ length: 20 });
  assert.deepEqual(drillFromAttempt({ topics: ['ww2'], correct: 17, questions }), { topic: 'ww2', accuracy: 85 });
  assert.deepEqual(drillFromAttempt({ topics: ['ww1', 'ww2'], correct: 20, questions }), { mixed: true, accuracy: 100 });
});
