import test from 'node:test';
import assert from 'node:assert/strict';
import { applyMission, decayedControl, initialFronts, missionStart, neighbourBonus, sectorStatus } from './fronts/frontModel.js';
import { admit, countsByTopic, discharge, initialHospital, triage } from './hospital/hospitalModel.js';

const DAY = 86400000;
const NOW = Date.UTC(2026, 11, 1);

test('correct answers advance a front and wrong answers push it back', () => {
  const { state, changes } = applyMission(initialFronts(), [
    { topic: 'ww2', correct: true, combo: 1 },
    { topic: 'ww2', correct: true, combo: 3 },
    { topic: 'ww2', correct: false, combo: 0 }
  ], NOW);
  assert.equal(state.sectors.ww2.control, 6);
  assert.equal(changes[0].before, 0);
  assert.equal(changes[0].after, 6);
});

test('idle sectors decay after the grace period and count as under attack', () => {
  const state = { version: 1, sectors: { japan: { control: 60, lastAt: NOW, captured: false } } };
  assert.equal(decayedControl(state.sectors.japan, NOW + 2 * DAY), 60);
  assert.equal(decayedControl(state.sectors.japan, NOW + 4 * DAY), 48);
  assert.equal(sectorStatus(state, 'japan', NOW + 4 * DAY).underAttack, true);
});

test('defending a sector under attack doubles gains', () => {
  const state = { version: 1, sectors: { japan: { control: 60, lastAt: NOW - 5 * DAY, captured: false } } };
  const { changes } = applyMission(state, [{ topic: 'japan', correct: true, combo: 1 }], NOW);
  assert.equal(changes[0].delta, 8);
  assert.equal(changes[0].defended, true);
});

test('casualties block capture; capture is reported once', () => {
  const near = { version: 1, sectors: { china: { control: 98, lastAt: NOW, captured: false } } };
  const blocked = applyMission(near, [{ topic: 'china', correct: true, combo: 1 }], NOW, { china: 1 });
  assert.equal(blocked.state.sectors.china.control, 99);
  assert.deepEqual(blocked.captured, []);
  const free = applyMission(near, [{ topic: 'china', correct: true, combo: 1 }], NOW);
  assert.deepEqual(free.captured, ['china']);
  assert.equal(neighbourBonus(free.state, 'japan', NOW), 5);
  assert.equal(missionStart(free.state, ['china', 'japan'], NOW), 50);
});

test('wrong answers become casualties, generated questions do not, and treatment discharges them', () => {
  let state = admit(initialHospital(), { id: 'q1', topic: 'ww1', prompt: 'Why?' }, NOW);
  state = admit(state, { id: 'GEN-a-0', topic: 'ww1', generatedKind: 'sequence' }, NOW);
  state = admit(state, { id: 'q2', topic: 'japan' }, NOW - 8 * DAY);
  assert.deepEqual(countsByTopic(state), { ww1: 1, japan: 1 });
  assert.equal(triage(state, NOW)[0].id, 'q2');
  assert.equal(triage(state, NOW)[0].critical, true);
  const { state: after, topics } = discharge(state, ['q2', 'nope']);
  assert.deepEqual(topics, ['japan']);
  assert.equal(after.rescued, 1);
});
