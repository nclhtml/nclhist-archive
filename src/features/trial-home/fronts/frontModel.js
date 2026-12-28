// Front lines: each syllabus topic is a sector whose control (0–100) moves with
// the student's answers and slips back when the topic is left unpractised.

export const FRONTS_ENABLED = true;

export const SECTORS = [
  { id: 'japan', theme: 'A', neighbours: ['china'] },
  { id: 'china', theme: 'A', neighbours: ['japan', 'hong-kong'] },
  { id: 'hong-kong', theme: 'A', neighbours: ['china'] },
  { id: 'ww1', theme: 'B', neighbours: ['ww2', 'economic-cooperation'] },
  { id: 'ww2', theme: 'B', neighbours: ['ww1', 'cold-war'] },
  { id: 'cold-war', theme: 'B', neighbours: ['ww2', 'social-cultural-cooperation'] },
  { id: 'economic-cooperation', theme: 'B', neighbours: ['ww1', 'social-cultural-cooperation'] },
  { id: 'social-cultural-cooperation', theme: 'B', neighbours: ['economic-cooperation', 'cold-war'] }
];

export const SECTOR_IDS = SECTORS.map(sector => sector.id);
const DAY = 86400000;
export const GRACE_DAYS = 3;
export const DECAY_PER_DAY = 6;
export const CASUALTY_PENALTY = 5;
export const GAIN = { correct: 4, combo: 1, wrong: -3, rescue: 3 };

export function initialFronts() {
  return { version: 1, sectors: {} };
}

const sectorOf = (state, id) => state.sectors[id] || { control: 0, lastAt: null, captured: false };

// Control after idle decay: nothing for GRACE_DAYS, then DECAY_PER_DAY per day.
export function decayedControl(sector, now) {
  if (!sector.lastAt) return sector.control;
  const idleDays = Math.floor((now - sector.lastAt) / DAY);
  return Math.max(0, sector.control - Math.max(0, idleDays - GRACE_DAYS + 1) * DECAY_PER_DAY);
}

export function sectorStatus(state, id, now, casualties = 0) {
  const sector = sectorOf(state, id);
  const control = decayedControl(sector, now);
  const effective = Math.max(0, control - casualties * CASUALTY_PENALTY);
  const idleDays = sector.lastAt ? Math.floor((now - sector.lastAt) / DAY) : null;
  return {
    id,
    control,
    effective,
    captured: sector.captured && control >= 100,
    everCaptured: sector.captured,
    underAttack: idleDays !== null && idleDays >= GRACE_DAYS && control > 0,
    idleDays,
    casualties,
    blocked: casualties > 0
  };
}

// Neighbours already captured add +5% XP each to a sector's missions.
export function neighbourBonus(state, id, now) {
  const sector = SECTORS.find(item => item.id === id);
  if (!sector) return 0;
  return sector.neighbours.filter(n => decayedControl(sectorOf(state, n), now) >= 100).length * 5;
}

// Applies one mission. `answers` is a list of { topic, correct, combo }.
// Sectors under attack earn double gains; a sector with casualties cannot be captured.
export function applyMission(state, answers, now, casualtiesByTopic = {}, rescues = []) {
  const sectors = { ...state.sectors };
  const changes = {};
  const touch = id => {
    if (!changes[id]) {
      const before = sectorStatus(state, id, now, casualtiesByTopic[id] || 0);
      changes[id] = { id, before: before.control, delta: 0, defended: before.underAttack };
    }
    return changes[id];
  };

  answers.forEach(answer => {
    if (!SECTOR_IDS.includes(answer.topic)) return;
    const change = touch(answer.topic);
    const gain = answer.correct ? GAIN.correct + (answer.combo >= 3 ? GAIN.combo : 0) : GAIN.wrong;
    change.delta += answer.correct && change.defended ? gain * 2 : gain;
  });
  rescues.forEach(topic => {
    if (!SECTOR_IDS.includes(topic)) return;
    touch(topic).delta += GAIN.rescue;
  });

  const captured = [];
  Object.values(changes).forEach(change => {
    const old = sectorOf(state, change.id);
    const blocked = (casualtiesByTopic[change.id] || 0) > 0;
    let after = Math.max(0, Math.min(100, change.before + change.delta));
    if (blocked && after >= 100) after = 99;
    const firstCapture = after >= 100 && !old.captured;
    if (firstCapture) captured.push(change.id);
    sectors[change.id] = { control: after, lastAt: now, captured: old.captured || after >= 100 };
    change.after = after;
    change.captured = after >= 100;
    change.firstCapture = firstCapture;
    change.blocked = blocked && change.before + change.delta >= 100;
  });

  return { state: { ...state, sectors }, changes: Object.values(changes), captured };
}

// Where the front line starts in a mission: the average control of its sectors.
export function missionStart(state, topics, now) {
  const ids = topics.filter(id => SECTOR_IDS.includes(id));
  if (!ids.length) return 50;
  return Math.round(ids.reduce((sum, id) => sum + decayedControl(sectorOf(state, id), now), 0) / ids.length);
}
