import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, CARDS_BY_ID, cardsOfStars } from './cards.js';
import { PITY, collect, drawOne, drawTen, rollSlot } from '../recruit/pool.js';
import { activeReady, leaderActive, letterDropChance, newTracker, squadEffects, strikeChance, trackAnswer } from './skills.js';

const seq = values => {
  let i = 0;
  return () => values[i++ % values.length];
};

test('only 5★ cards have active skills', () => {
  CARDS.forEach(card => assert.equal(Boolean(card.active), card.stars === 5, card.id));
});

test('only the released Theme B pack is visible: 5 / 10 / 25 cards', () => {
  assert.deepEqual([5, 4, 3].map(stars => cardsOfStars(stars).length), [5, 10, 25]);
  assert.ok(CARDS.every(card => card.pack === 'B'));
  assert.equal(CARDS_BY_ID['sun-5'], undefined);
});

test('prize slots follow the published rates', () => {
  assert.equal(rollSlot(() => 0.005), 'top');
  assert.equal(rollSlot(() => 0.05), 'card4');
  assert.equal(rollSlot(() => 0.2), 'card3');
  assert.equal(rollSlot(() => 0.5), 'decor');
  assert.equal(rollSlot(() => 0.9), 'item');
});

test('pity guarantees a top prize; the event banner can give its skin', () => {
  const result = drawOne(PITY - 1, 'christmas-truce', () => 0.1);
  assert.equal(result.kind, 'skin');
  assert.equal(result.id, 'gorbachev-xmas');
  assert.equal(result.pity, 0);
});

test('a ten-pull always contains a 4★ card or a rare decoration', () => {
  const { results } = drawTen(0, 'finest-hour', seq([0.99]));
  assert.ok(results.some(item => item.stars >= 4));
});

test('event decorations never drop outside their banner', () => {
  const random = seq([0.5, 0.1, 0.3, 0.6, 0.9, 0.05, 0.75]);
  for (let i = 0; i < 300; i += 1) {
    const result = drawOne(0, 'finest-hour', random);
    if (result.kind === 'decor') assert.ok(!['frame-holly', 'title-truce', 'bg-snow', 'sticker-holly', 'hat-santa'].includes(result.id), result.id);
  }
});

test('duplicates turn into Merit; items stack', () => {
  const start = { owned: {}, decor: {}, skins: {}, items: {}, merit: 0 };
  let { state } = collect(start, [{ kind: 'card', id: 'wilson-3', stars: 3 }, { kind: 'item', id: 'rations', stars: 3 }]);
  ({ state } = collect(state, [{ kind: 'card', id: 'wilson-3', stars: 3 }, { kind: 'item', id: 'rations', stars: 3 }]));
  assert.equal(state.merit, 10);
  assert.equal(state.items.rations, 2);
  assert.equal(state.owned['wilson-3'].copies, 2);
});

test('a miss before full charge resets it', () => {
  const effects = squadEffects({ squad: [] }, []);
  let tracker = newTracker(effects);
  for (let i = 0; i < 2; i += 1) ({ tracker } = trackAnswer(tracker, effects, true));
  ({ tracker } = trackAnswer(tracker, effects, false));
  assert.equal(tracker.charge, 0);
});

test('the leader’s active skill charges after three correct answers', () => {
  const squad = { squad: ['wilhelm-5', 'kennedy-3'] };
  const effects = squadEffects(squad, []);
  assert.equal(leaderActive(squad.squad).kind, 'strike2');
  assert.equal(leaderActive(['kennedy-3', 'wilhelm-5']), null);
  let tracker = newTracker(effects);
  for (let i = 0; i < 3; i += 1) ({ tracker } = trackAnswer(tracker, effects, true));
  assert.equal(activeReady(tracker), true);
  assert.equal(activeReady({ ...tracker, activeUsed: true }), false);
});

test('topic passives apply only to matching missions; leader boosts values', () => {
  const squad = { squad: ['wilson-3', 'kennedy-3', 'churchill-5', 'carter-3'] };
  assert.equal(squadEffects(squad, ['ww2']).xpPct, 20);
  assert.equal(squadEffects(squad, ['cold-war']).xpPct, 25);
  assert.equal(squadEffects({ squad: ['carter-3'] }, ['cold-war']).xpPct, 14);
});

test('cross-out chance adds the topic part per question', () => {
  const effects = squadEffects({ squad: ['wilson-3', 'kennedy-3', 'wilhelm-5'] }, []);
  assert.equal(strikeChance(effects, ['ww2']).chance, 0.15);
  assert.equal(strikeChance(effects, ['ww1']).chance, 0.3);
});

test('combo guards save the combo; letter drop includes squad bonuses', () => {
  const effects = squadEffects({ squad: ['carter-3', 'roosevelt-3', 'kennedy-4', 'clemenceau-5'] }, []);
  let tracker = newTracker(effects);
  for (let i = 0; i < 3; i += 1) ({ tracker } = trackAnswer(tracker, effects, true));
  assert.equal(tracker.bonusXp, 3);
  let fired;
  ({ tracker, fired } = trackAnswer(tracker, effects, false));
  assert.equal(tracker.combo, 3);
  assert.deepEqual(fired, [{ id: 'kennedy-4', kind: 'comboGuard' }]);
  assert.equal(letterDropChance(effects), 0.25);
});
