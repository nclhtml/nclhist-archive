import assert from 'node:assert/strict';
import test from 'node:test';

import { ACHIEVEMENTS, CATEGORIES, TIERS, describeRule, evaluateAchievement } from './achievements.js';
import { createInitialProfile, derivedStats } from './mockProfile.js';

test('catalogue has 200 uniquely identified, well-formed medals', () => {
  const categoryIds = new Set(CATEGORIES.map(category => category.id));

  assert.equal(ACHIEVEMENTS.length, 200);
  assert.equal(new Set(ACHIEVEMENTS.map(a => a.id)).size, 200);

  for (const achievement of ACHIEVEMENTS) {
    assert.ok(categoryIds.has(achievement.category), achievement.id);
    assert.ok(TIERS.includes(achievement.tier), achievement.id);
    assert.ok(achievement.name.en && achievement.name.zh, achievement.id);
    assert.ok(describeRule(achievement.rule, 'en'), achievement.id);
    assert.ok(describeRule(achievement.rule, 'zh'), achievement.id);
  }
});

test('compound rules report the weakest requirement as progress', () => {
  const meiji = ACHIEVEMENTS.find(a => a.id === 'feat-meiji');
  const stats = { drills: { japan: 8 }, bestAccuracy: { japan: 50 } };

  const result = evaluateAchievement(meiji, stats);
  assert.equal(result.done, false);
  assert.equal(result.value, 58);
});

test('starting mock profile has a partial, not empty or complete, collection', () => {
  const profile = createInitialProfile(Date.UTC(2026, 11, 24));
  const earned = Object.keys(profile.earned).length;
  const stats = derivedStats(profile);

  assert.ok(earned > 20 && earned < 80, `earned ${earned}`);
  for (const id of Object.keys(profile.earned)) {
    const achievement = ACHIEVEMENTS.find(a => a.id === id);
    assert.ok(evaluateAchievement(achievement, stats).done, id);
  }
});
