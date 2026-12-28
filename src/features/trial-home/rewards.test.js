import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialProfile } from './mockProfile.js';
import { checkIn, checkInState, claimMedals, hkDate, unclaimedMedals } from './rewards.js';

const DAY = 86400000;
// 2026-02-01 00:30 Hong Kong time (February 2026 has 28 days).
const FEB_1 = Date.UTC(2026, 0, 31, 16, 30);

test('hkDate uses Hong Kong time and month length', () => {
  const date = hkDate(FEB_1);
  assert.equal(date.monthKey, '2026-02');
  assert.equal(date.day, 1);
  assert.equal(date.daysInMonth, 28);
});

test('a day can only be checked in once', () => {
  const first = checkIn(createInitialProfile(FEB_1), FEB_1);
  assert.ok(first);
  assert.equal(checkIn(first.profile, FEB_1 + 3600000), null);
});

test('checking in every day of the month awards the commemorative medal', () => {
  let profile = createInitialProfile(FEB_1);
  let last = null;
  for (let day = 0; day < 28; day += 1) {
    last = checkIn(profile, FEB_1 + day * DAY);
    profile = last.profile;
  }
  assert.equal(last.reward.kind, 'commemorative');
  assert.ok(profile.commemoratives['2026-02']);
});

test('missing a day makes the month medal unreachable', () => {
  let profile = checkIn(createInitialProfile(FEB_1), FEB_1).profile;
  assert.equal(checkInState(profile, FEB_1 + 2 * DAY).medalPossible, false);
  profile = checkIn(profile, FEB_1 + DAY).profile;
  assert.equal(checkInState(profile, FEB_1 + 2 * DAY).medalPossible, true);
});

test('claiming medal rewards adds Intel once', () => {
  const profile = createInitialProfile(FEB_1);
  const waiting = unclaimedMedals(profile);
  assert.ok(waiting.length > 0);
  const result = claimMedals(profile);
  assert.ok(result.intel > 0);
  assert.equal(result.profile.intel, profile.intel + result.intel);
  assert.deepEqual(unclaimedMedals(result.profile), []);
  assert.equal(claimMedals(result.profile), null);
});
