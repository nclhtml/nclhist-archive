import assert from 'node:assert/strict';
import test from 'node:test';

import { cleanText, parseAvatar, publicCard, rankProgress, sortLeaderboard } from './profileModel.js';
import { xpForLevel } from './mockProfile.js';

test('avatar values fall back to a safe preset', () => {
  assert.deepEqual(parseAvatar('crown|#8a2424'), { icon: 'crown', color: '#8a2424' });
  assert.deepEqual(parseAvatar('<script>|red'), { icon: 'shield', color: '#556b2f' });
});

test('names and mottos are trimmed, flattened and capped', () => {
  assert.equal(cleanText('  Iron\n\tChancellor  ', 24), 'Iron Chancellor');
  assert.equal(cleanText('x'.repeat(200), 120).length, 120);
});

test('rank progress runs from the current rank to the next one', () => {
  const corporalStart = xpForLevel(5);
  const sergeantStart = xpForLevel(8);
  const half = rankProgress(corporalStart + (sergeantStart - corporalStart) / 2);
  assert.equal(half.rank.en, 'Corporal');
  assert.equal(half.ratio, 0.5);
  assert.equal(rankProgress(xpForLevel(42)).ratio, 1);
});

test('public card only carries game fields within the stored limits', () => {
  const card = publicCard({ name: '  Koo  ', motto: 'Peace', avatar: 'ship|#2e5c8a' }, { xp: xpForLevel(5), earned: { a: 1, b: 1 } });
  assert.deepEqual(card, { name: 'Koo', motto: 'Peace', avatar: 'ship|#2e5c8a', level: 5, xp: xpForLevel(5), rank: 2, medals: 2 });
  assert.equal(publicCard({ name: 'A', avatar: 'c:churchill-5' }, { xp: 0 }).avatar, 'c:churchill-5');
  assert.equal(publicCard({ name: 'A', avatar: 'c:sun-5' }, { xp: 0 }).avatar, 'shield|#556b2f');
});

test('leaderboard orders by XP, then medals, then name', () => {
  const order = sortLeaderboard([
    { name: 'B', xp: 10, medals: 1 }, { name: 'A', xp: 10, medals: 1 }, { name: 'C', xp: 10, medals: 5 }, { name: 'D', xp: 50 }
  ]).map(entry => entry.name);
  assert.deepEqual(order, ['D', 'C', 'A', 'B']);
});
