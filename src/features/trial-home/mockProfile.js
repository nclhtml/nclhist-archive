import { ACHIEVEMENTS, evaluateAchievement } from './achievements.js';
import { drillCountsForOrder, questBoard } from './weeklyOrders.js';

export const STORAGE_KEY = 'trialHome.profile.v1';
const DAY_MS = 86400000;

export const RANKS = [
  { minLevel: 1, en: 'Recruit', zh: '新兵' },
  { minLevel: 3, en: 'Private', zh: '二等兵' },
  { minLevel: 5, en: 'Corporal', zh: '下士' },
  { minLevel: 8, en: 'Sergeant', zh: '中士' },
  { minLevel: 11, en: 'Lieutenant', zh: '中尉' },
  { minLevel: 15, en: 'Captain', zh: '上尉' },
  { minLevel: 20, en: 'Major', zh: '少校' },
  { minLevel: 26, en: 'Colonel', zh: '上校' },
  { minLevel: 33, en: 'General', zh: '將軍' },
  { minLevel: 42, en: 'Field Marshal', zh: '元帥' }
];

// Reaching level L from L-1 costs 100 * (L - 1) XP.
export function xpForLevel(level) {
  return 50 * level * (level - 1);
}

export function levelInfo(xp) {
  let level = 1;
  while (xpForLevel(level + 1) <= xp) level += 1;
  const floor = xpForLevel(level);
  const ceiling = xpForLevel(level + 1);
  return {
    level,
    into: xp - floor,
    needed: ceiling - floor,
    toNext: ceiling - xp,
    progress: (xp - floor) / (ceiling - floor)
  };
}

export function rankForLevel(level) {
  let index = 0;
  RANKS.forEach((rank, i) => {
    if (level >= rank.minLevel) index = i;
  });
  return { index, ...RANKS[index], next: RANKS[index + 1] || null };
}

function baseStats() {
  return {
    drills: { japan: 12, china: 7, 'hong-kong': 4, ww1: 9, ww2: 3, 'cold-war': 6, 'economic-cooperation': 2, 'social-cultural-cooperation': 1, 'question-type': 5 },
    perfect: { japan: 1, ww1: 1 },
    bestAccuracy: { japan: 100, china: 82, 'hong-kong': 75, ww1: 100, ww2: 70, 'cold-war': 88, 'economic-cooperation': 60, 'social-cultural-cooperation': 50, 'question-type': 90 },
    lastAccuracy: {},
    mixedDrills: 4,
    totalDrills: 52,
    questions: 520,
    perfectDrills: 2,
    bestCorrectStreak: 14,
    currentCorrectStreak: 0,
    ordersCompleted: 9,
    perfectWeeks: 2,
    weeklyStreak: 3,
    cratesOpened: 2,
    legendaryCrates: 0,
    comebacks: 0,
    intelEarned: 860,
    visited: { knowledge: true, search: true, dashboard: true }
  };
}

export function derivedStats(profile) {
  return {
    ...profile.stats,
    level: levelInfo(profile.xp).level,
    medalsEarned: Object.keys(profile.earned).length
  };
}

// Medals that count other medals need a second pass.
function collectNewMedals(profile, now) {
  const earned = { ...profile.earned };
  const newly = [];

  for (let pass = 0; pass < 2; pass += 1) {
    const stats = derivedStats({ ...profile, earned });
    ACHIEVEMENTS.forEach(achievement => {
      if (earned[achievement.id]) return;
      if (evaluateAchievement(achievement, stats).done) {
        earned[achievement.id] = new Date(now).toISOString();
        newly.push(achievement.id);
      }
    });
  }

  return { profile: { ...profile, earned }, newly };
}

export function createInitialProfile(now = Date.now()) {
  const draft = {
    version: 1,
    xp: 1340,
    intel: 260,
    stats: baseStats(),
    earned: {},
    weeks: {},
    weekOffset: 0,
    graceAvailable: true
  };

  const { profile, newly } = collectNewMedals(draft, now);
  // Spread the starting medals over past weeks so "latest" looks natural.
  newly.forEach((id, index) => {
    profile.earned[id] = new Date(now - (newly.length - index) * 1.5 * DAY_MS).toISOString();
  });
  profile.claimed = baselineClaims(profile.earned);
  return profile;
}

export function loadProfile(now = Date.now()) {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.version === 1) return parsed.claimed ? parsed : { ...parsed, claimed: baselineClaims(parsed.earned) };
    }
  } catch {
    // Corrupt or unavailable storage falls back to a fresh profile.
  }
  return createInitialProfile(now);
}

export function saveProfile(profile) {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Storage may be full or disabled; the trial keeps working in memory.
  }
}

export function weekState(profile, weekKey) {
  return profile.weeks[weekKey] || { progress: {}, completed: false, crate: null };
}

function finish(previous, next, events, now) {
  const before = levelInfo(previous.xp).level;
  const after = levelInfo(next.xp).level;
  if (after > before) events.push({ type: 'levelUp', level: after });

  const { profile, newly } = collectNewMedals(next, now);
  newly.forEach(id => events.push({ type: 'medal', id }));
  return { profile, events };
}

// Applies level-ups and newly earned medals after any reward.
export function settle(previous, next, now = Date.now()) {
  return finish(previous, next, [], now);
}

// Medals earned before rewards existed: all but the newest few count as claimed,
// so a trial profile shows a handful of rewards waiting rather than dozens.
export function baselineClaims(earned, keepUnclaimed = 5) {
  const ids = Object.entries(earned).sort((a, b) => b[1].localeCompare(a[1])).map(([id]) => id);
  return Object.fromEntries(ids.slice(keepUnclaimed).map(id => [id, earned[id]]));
}

export function simulateDrill(profile, orders, weekKey, drill, now = Date.now()) {
  const correct = Math.max(0, Math.min(10, Math.round(drill.accuracy / 10)));
  const accuracy = correct * 10;
  const stats = structuredClone(profile.stats);
  const events = [];

  if (drill.mixed) {
    stats.mixedDrills += 1;
  } else {
    const topic = drill.topic;
    stats.drills[topic] = (stats.drills[topic] || 0) + 1;
    stats.bestAccuracy[topic] = Math.max(stats.bestAccuracy[topic] || 0, accuracy);
    if (accuracy === 100) {
      stats.perfect[topic] = (stats.perfect[topic] || 0) + 1;
      if ((stats.lastAccuracy[topic] ?? 100) < 50) stats.comebacks += 1;
    }
    stats.lastAccuracy[topic] = accuracy;
  }

  stats.totalDrills += 1;
  stats.questions += 10;
  if (accuracy === 100) stats.perfectDrills += 1;
  stats.currentCorrectStreak = accuracy === 100 ? stats.currentCorrectStreak + 10 : correct;
  stats.bestCorrectStreak = Math.max(stats.bestCorrectStreak, stats.currentCorrectStreak);

  let xpGain = 20 + correct * 3;
  let intelGain = correct * 2;
  // Optional trial squad bonus: { xpPct, intelPct, xpFlat }.
  const bonus = drill.bonus;
  let squadXp = 0;
  let squadIntel = 0;
  if (bonus) {
    squadXp = Math.round(xpGain * (bonus.xpPct || 0) / 100) + (bonus.xpFlat || 0);
    squadIntel = Math.round(intelGain * (bonus.intelPct || 0) / 100) + (bonus.intelFlat || 0);
    xpGain += squadXp;
    intelGain += squadIntel;
  }
  events.push({ type: 'xp', amount: xpGain, intel: intelGain, squadXp, squadIntel });

  const week = structuredClone(weekState(profile, weekKey));
  // `orders` is the week's whole quest pool; only quests on the board count.
  const board = questBoard(orders, week.progress);
  board.active.forEach(order => {
    const current = week.progress[order.id] || 0;
    if (!drillCountsForOrder(order, { ...drill, accuracy })) return;
    week.progress[order.id] = current + 1;
    if (current + 1 === order.target) {
      xpGain += order.xp;
      stats.ordersCompleted += 1;
      events.push({ type: 'order', order });
    }
  });

  const after = questBoard(orders, week.progress);
  if (!week.completed && after.total > 0 && after.done >= after.crateAt) {
    week.completed = true;
    stats.perfectWeeks += 1;
    stats.weeklyStreak += 1;
    events.push({ type: 'weekComplete' });
  }

  stats.intelEarned += intelGain;
  const next = {
    ...profile,
    xp: profile.xp + xpGain,
    intel: profile.intel + intelGain,
    stats,
    weeks: { ...profile.weeks, [weekKey]: week },
    graceAvailable: week.completed ? true : profile.graceAvailable
  };

  return finish(profile, next, events, now);
}

export const CRATE_TABLE = [
  { rarity: 'common', chance: 0.6, intel: 50, xp: 40 },
  { rarity: 'rare', chance: 0.28, intel: 150, xp: 80 },
  { rarity: 'epic', chance: 0.1, intel: 400, xp: 150 },
  { rarity: 'legendary', chance: 0.02, intel: 1000, xp: 300 }
];

export function rollCrate(random = Math.random) {
  let roll = random();
  for (const entry of CRATE_TABLE) {
    if (roll < entry.chance) return entry;
    roll -= entry.chance;
  }
  return CRATE_TABLE[0];
}

export function openCrate(profile, weekKey, random = Math.random, now = Date.now()) {
  const week = weekState(profile, weekKey);
  if (!week.completed || week.crate) return { profile, events: [], reward: null };

  const reward = rollCrate(random);
  const stats = {
    ...profile.stats,
    cratesOpened: profile.stats.cratesOpened + 1,
    legendaryCrates: profile.stats.legendaryCrates + (reward.rarity === 'legendary' ? 1 : 0),
    intelEarned: profile.stats.intelEarned + reward.intel
  };

  const next = {
    ...profile,
    xp: profile.xp + reward.xp,
    intel: profile.intel + reward.intel,
    stats,
    weeks: { ...profile.weeks, [weekKey]: { ...week, crate: reward.rarity } }
  };

  return { ...finish(profile, next, [], now), reward };
}

export function recordVisit(profile, featureId, now = Date.now()) {
  if (profile.stats.visited[featureId]) return { profile, events: [] };
  const next = {
    ...profile,
    stats: { ...profile.stats, visited: { ...profile.stats.visited, [featureId]: true } }
  };
  return finish(profile, next, [], now);
}

// One missed week is forgiven ("furlough") before the streak resets.
export function advanceWeek(profile, currentWeekKey) {
  const completed = weekState(profile, currentWeekKey).completed;
  let { weeklyStreak } = profile.stats;
  let graceAvailable = profile.graceAvailable;

  if (!completed) {
    if (graceAvailable) graceAvailable = false;
    else weeklyStreak = 0;
  }

  return {
    ...profile,
    weekOffset: profile.weekOffset + 1,
    graceAvailable,
    stats: { ...profile.stats, weeklyStreak }
  };
}
