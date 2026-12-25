import assert from 'node:assert/strict';
import test from 'node:test';

import { generateWeeklyOrders, hkWeek } from './weeklyOrders.js';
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

test('weekly orders are stable per week and focus on 5 drills of one topic', () => {
  const orders = generateWeeklyOrders('2026-W52');
  assert.deepEqual(orders, generateWeeklyOrders('2026-W52'));
  assert.equal(orders.length, 3);
  assert.equal(orders[0].target, 5);
  assert.notEqual(orders[0].topic, orders[1].topic);
});

test('completing every order unlocks exactly one crate for the week', () => {
  const now = Date.UTC(2026, 11, 24);
  const weekKey = '2026-W52';
  const orders = generateWeeklyOrders(weekKey);
  let profile = createInitialProfile(now);
  const startOrders = profile.stats.ordersCompleted;

  assert.equal(openCrate(profile, weekKey, () => 0, now).reward, null);

  for (const order of orders) {
    for (let i = 0; i < order.target; i += 1) {
      const drill = order.kind === 'mixed'
        ? { mixed: true, accuracy: 100 }
        : { topic: order.topic, accuracy: 90 };
      profile = simulateDrill(profile, orders, weekKey, drill, now).profile;
    }
  }

  assert.equal(weekState(profile, weekKey).completed, true);
  assert.equal(profile.stats.ordersCompleted, startOrders + 3);

  const opened = openCrate(profile, weekKey, () => 0.99, now);
  assert.equal(opened.reward.rarity, 'legendary');
  assert.ok(opened.events.some(event => event.id === 'legend-jackpot'));
  assert.equal(openCrate(opened.profile, weekKey, () => 0, now).reward, null);
});

test('one missed week is forgiven before the streak resets', () => {
  let profile = createInitialProfile(Date.UTC(2026, 11, 24));
  const streak = profile.stats.weeklyStreak;

  profile = advanceWeek(profile, '2026-W52');
  assert.equal(profile.stats.weeklyStreak, streak);
  profile = advanceWeek(profile, '2026-W53');
  assert.equal(profile.stats.weeklyStreak, 0);
});
