import { CARDS_BY_ID } from './cards.js';

export const SQUAD_SIZE = 5;
export const LEADER_BOOST = 1.2;
export const SUB_LEADER_BOOST = 1.1;
export const ACTIVE_CHARGE = 3;

// Slot 1 leads, slot 2 is sub-leader (as in rhythm-game teams).
export const roleOf = (squad, id) => (squad[0] === id ? 'leader' : squad[1] === id ? 'sub' : null);

const roleBoost = role => (role === 'leader' ? LEADER_BOOST : role === 'sub' ? SUB_LEADER_BOOST : 1);

// Topic-specific effects only count when the whole mission is in their topics.
function matches(effect, topics) {
  if (!effect.topics) return true;
  return topics.length > 0 && topics.every(topic => effect.topics.includes(topic));
}

// Collapses a squad's passives into one set of numbers plus which cards supply each.
export function squadEffects({ squad = [] }, topics = []) {
  const total = { xpPct: 0, intelPct: 0, strike: 0, strikeAfterMiss: 0, comboGuard: 0, comboXp: 0, streakXp: 0, dropPct: 0 };
  const sources = {};
  const topicStrike = [];

  squad.forEach(id => {
    const card = CARDS_BY_ID[id];
    if (!card) return;
    const boost = roleBoost(roleOf(squad, id));
    card.skill.effects.forEach(effect => {
      if (effect.kind === 'strike' && effect.topics) {
        topicStrike.push({ id, topics: effect.topics, value: effect.value * boost });
        return;
      }
      if (!matches(effect, topics)) return;
      const value = effect.kind === 'comboGuard' ? effect.value : effect.value * boost;
      total[effect.kind] += value;
      (sources[effect.kind] ||= []).push(id);
    });
  });

  total.xpPct = Math.min(100, Math.round(total.xpPct));
  total.intelPct = Math.min(100, Math.round(total.intelPct));
  total.comboXp = Math.round(total.comboXp);
  total.streakXp = Math.round(total.streakXp);
  return { ...total, topicStrike, sources };
}

// The leader's active skill, if the leader is a 5★ card.
export function leaderActive(squad = []) {
  const leader = CARDS_BY_ID[squad[0]];
  return leader?.active ? { cardId: leader.id, ...leader.active } : null;
}

export function strikeChance(effects, questionTopics = [], missedLast = false) {
  let chance = effects.strike;
  const from = [...(effects.sources.strike || [])];
  effects.topicStrike.forEach(item => {
    if (questionTopics.length && questionTopics.every(topic => item.topics.includes(topic))) {
      chance += item.value;
      from.push(item.id);
    }
  });
  let base = chance / 100;
  if (missedLast && effects.strikeAfterMiss) {
    base = 1 - (1 - base) * (1 - effects.strikeAfterMiss / 100);
    from.push(...effects.sources.strikeAfterMiss);
  }
  return { chance: Math.min(0.9, base), from };
}

export function newTracker(effects) {
  return { combo: 0, best: 0, guardsLeft: effects.comboGuard, bonusXp: 0, missedLast: false, saves: 0, charge: 0, activeUsed: false };
}

// One checked answer. Returns the new tracker and which cards' skills fired.
export function trackAnswer(tracker, effects, correct) {
  const fired = [];
  if (correct) {
    const combo = tracker.combo + 1;
    let bonusXp = tracker.bonusXp;
    if (combo >= 3 && effects.comboXp) {
      bonusXp += effects.comboXp;
      fired.push(...(effects.sources.comboXp || []).map(id => ({ id, kind: 'comboXp' })));
    }
    if (combo % 5 === 0 && effects.streakXp) {
      bonusXp += effects.streakXp;
      fired.push(...(effects.sources.streakXp || []).map(id => ({ id, kind: 'streakXp' })));
    }
    return {
      tracker: { ...tracker, combo, best: Math.max(tracker.best, combo), bonusXp, missedLast: false, charge: tracker.charge + 1 },
      fired
    };
  }

  // A miss resets an unfinished charge ("3 correct in a row"); a full charge is kept.
  const charge = tracker.charge >= ACTIVE_CHARGE ? tracker.charge : 0;
  if (tracker.guardsLeft > 0 && tracker.combo > 0) {
    const guards = effects.sources.comboGuard || [];
    const used = effects.comboGuard - tracker.guardsLeft;
    const id = guards[Math.min(used, guards.length - 1)];
    if (id) fired.push({ id, kind: 'comboGuard' });
    return { tracker: { ...tracker, guardsLeft: tracker.guardsLeft - 1, saves: tracker.saves + 1, missedLast: true }, fired };
  }
  return { tracker: { ...tracker, combo: 0, missedLast: true, charge }, fired };
}

export const activeReady = tracker => !tracker.activeUsed && tracker.charge >= ACTIVE_CHARGE;

// The mission's squad bonus, applied on top of the normal trial rewards.
export function missionBonus(effects, tracker) {
  return { xpPct: effects.xpPct, intelPct: effects.intelPct, xpFlat: tracker?.bonusXp || 0 };
}

// Base 15% chance of a recruitment letter after any mission, plus squad bonuses.
export const BASE_LETTER_DROP = 15;

export function letterDropChance(effects) {
  return Math.min(60, BASE_LETTER_DROP + (effects?.dropPct || 0)) / 100;
}
