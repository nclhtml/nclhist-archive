import assert from 'node:assert/strict';
import test from 'node:test';

import { generateWeeklyOrders, hkWeek, questBoard } from './weeklyOrders.js';
import { advanceWeek, createInitialProfile, openCrate, simulateDrill, weekState } from './mockProfile.js';

test('weeks roll over at Monday 00:00 Hong Kong time', () => {
  const sundayNight = Date.UTC(2026, 11, 27, 15, 59); // Sun 23:59 HKT
  const mondayMidnight = Date.UTC(2026, 11, 27, 16, 0); // Mon 00:00 HKT

  const before = hkWeek(sundayNight);
  const after = hkWeek(mondayMidnight);

  assert.equal(before.key, '2026-W52');
  assert.equal(after.key, '2026-W53');
  assert.equal(after.start, mondayMidnight);
  assert.equal(before.end, mondayMidnight);
});

test('ISO week year is taken from the Thursday of the week', () => {
  assert.equal(hkWeek(Date.UTC(2027, 0, 1, 4)).key, '2026-W53');
  assert.equal(hkWeek(Date.UTC(2027, 0, 4, 4)).key, '2027-W01');
});

const drillFor = order => (order.kind === 'mixed' ? { mixed: true, accuracy: 100 } : { topic: order.topic, accuracy: 95 });

function finishQuest(profile, pool, weekKey, now) {
  const [order] = questBoard(pool, profile.weeks[weekKey]?.progress).active;
  let next = profile;
  for (let i = 0; i < order.target; i += 1) next = simulateDrill(next, pool, weekKey, drillFor(order), now).profile;
  return next;
}

test('weekly quests are stable per week: three on the board, three refills', () => {
  const pool = generateWeeklyOrders('2026-W52');
  assert.deepEqual(pool, generateWeeklyOrders('2026-W52'));
  assert.equal(pool.length, 6);
  assert.equal(new Set(pool.map(order => order.id)).size, 6);
  assert.equal(pool[0].target, 5);
  assert.notEqual(pool[0].topic, pool[1].topic);
  const board = questBoard(pool, {});
  assert.equal(board.active.length, 3);
  assert.equal(board.refillsLeft, 3);
});

test('quests only use unlocked topics', () => {
  const pool = generateWeeklyOrders('2026-W52', ['ww1', 'question-type']);
  assert.ok(pool.length > 0);
  assert.ok(pool.every(order => !order.topic || ['ww1', 'question-type'].includes(order.topic)));
  assert.ok(pool.every(order => order.kind !== 'mixed'));
  assert.deepEqual(generateWeeklyOrders('2026-W52', []), []);
});

test('finishing a quest refills the board until six are done; three earn the crate', () => {
  const now = Date.UTC(2026, 11, 24);
  const weekKey = '2026-W52';
  const pool = generateWeeklyOrders(weekKey);
  let profile = createInitialProfile(now);
  const startOrders = profile.stats.ordersCompleted;

  assert.equal(openCrate(profile, weekKey, () => 0, now).reward, null);

  profile = finishQuest(profile, pool, weekKey, now);
  let board = questBoard(pool, weekState(profile, weekKey).progress);
  assert.equal(board.active.length, 3);
  assert.equal(board.refillsLeft, 2);

  profile = finishQuest(profile, pool, weekKey, now);
  profile = finishQuest(profile, pool, weekKey, now);
  assert.equal(weekState(profile, weekKey).completed, true);
  assert.equal(profile.stats.ordersCompleted, startOrders + 3);

  const opened = openCrate(profile, weekKey, () => 0.99, now);
  assert.equal(opened.reward.rarity, 'legendary');
  assert.ok(opened.events.some(event => event.id === 'legend-jackpot'));
  assert.equal(openCrate(opened.profile, weekKey, () => 0, now).reward, null);

  profile = opened.profile;
  for (let i = 0; i < 3; i += 1) profile = finishQuest(profile, pool, weekKey, now);
  board = questBoard(pool, weekState(profile, weekKey).progress);
  assert.equal(board.exhausted, true);
  assert.equal(board.active.length, 0);

  const xp = profile.xp;
  const extra = simulateDrill(profile, pool, weekKey, { topic: pool[0].topic, accuracy: 100 }, now).profile;
  assert.equal(extra.stats.ordersCompleted, startOrders + 6);
  assert.ok(extra.xp - xp < 100, 'no quest bonus once the board is empty');
});

test('one missed week is forgiven before the streak resets', () => {
  let profile = createInitialProfile(Date.UTC(2026, 11, 24));
  const streak = profile.stats.weeklyStreak;

  profile = advanceWeek(profile, '2026-W52');
  assert.equal(profile.stats.weeklyStreak, streak);
  profile = advanceWeek(profile, '2026-W53');
  assert.equal(profile.stats.weeklyStreak, 0);
});
