import { ACHIEVEMENTS_BY_ID } from './achievements.js';
import { COMMEMORATIVES } from './medalArt.js';
import { settle } from './mockProfile.js';

// ---------- Achievement rewards ----------

export const MEDAL_REWARD = { bronze: 15, silver: 35, gold: 80, legendary: 200 };

export function unclaimedMedals(profile) {
  const claimed = profile.claimed || {};
  return Object.keys(profile.earned)
    .filter(id => !claimed[id] && ACHIEVEMENTS_BY_ID[id])
    .sort((a, b) => profile.earned[b].localeCompare(profile.earned[a]));
}

export function medalReward(id) {
  return MEDAL_REWARD[ACHIEVEMENTS_BY_ID[id]?.tier] || MEDAL_REWARD.bronze;
}

// Claims one medal's Intel, or every waiting medal when ids is omitted.
export function claimMedals(profile, ids = unclaimedMedals(profile), now = Date.now()) {
  const waiting = new Set(unclaimedMedals(profile));
  const take = ids.filter(id => waiting.has(id));
  if (!take.length) return null;
  const intel = take.reduce((sum, id) => sum + medalReward(id), 0);
  const stamp = new Date(now).toISOString();
  return {
    intel,
    count: take.length,
    profile: {
      ...profile,
      intel: profile.intel + intel,
      stats: { ...profile.stats, intelEarned: profile.stats.intelEarned + intel },
      claimed: { ...(profile.claimed || {}), ...Object.fromEntries(take.map(id => [id, stamp])) }
    }
  };
}

// ---------- Daily check-in ----------

// Hong Kong calendar date, so the day rolls over at local midnight.
export function hkDate(now) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Hong_Kong', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date(now)).map(part => [part.type, part.value]));
  const year = Number(parts.year);
  const month = Number(parts.month);
  return {
    year,
    month,
    day: Number(parts.day),
    monthKey: `${parts.year}-${parts.month}`,
    daysInMonth: new Date(Date.UTC(year, month, 0)).getUTCDate()
  };
}

// Reward for the n-th check-in of the month. Milestones sit along the way;
// checking in on every single day earns the month's commemorative medal.
export function checkInReward(n, daysInMonth) {
  if (n === daysInMonth) return { kind: 'commemorative', intel: 500, xp: 200 };
  if (n === 21) return { kind: 'milestone', intel: 300, xp: 150 };
  if (n === 14) return { kind: 'milestone', intel: 200, xp: 100 };
  if (n === 7) return { kind: 'milestone', intel: 120, xp: 60 };
  if (n === 3) return { kind: 'milestone', intel: 60, xp: 30 };
  return { kind: 'day', intel: 20 + Math.min(20, Math.floor(n / 5) * 5), xp: 15 };
}

export function checkInState(profile, now) {
  const date = hkDate(now);
  const days = profile.checkins?.[date.monthKey] || [];
  return {
    ...date,
    days,
    count: days.length,
    claimedToday: days.includes(date.day),
    // Every day must be claimed; a missed day makes the medal unreachable this month.
    medalPossible: days.length + (days.includes(date.day) ? 0 : 1) + (date.daysInMonth - date.day) >= date.daysInMonth,
    commemorative: COMMEMORATIVES.find(item => item.month === date.month),
    medalEarned: Boolean(profile.commemoratives?.[date.monthKey])
  };
}

export function checkIn(profile, now = Date.now()) {
  const state = checkInState(profile, now);
  if (state.claimedToday) return null;

  const n = state.count + 1;
  const reward = checkInReward(n, state.daysInMonth);
  const next = {
    ...profile,
    xp: profile.xp + reward.xp,
    intel: profile.intel + reward.intel,
    stats: { ...profile.stats, intelEarned: profile.stats.intelEarned + reward.intel },
    checkins: { ...(profile.checkins || {}), [state.monthKey]: [...state.days, state.day] },
    commemoratives: reward.kind === 'commemorative'
      ? { ...(profile.commemoratives || {}), [state.monthKey]: new Date(now).toISOString() }
      : profile.commemoratives
  };
  return { ...settle(profile, next, now), reward: { ...reward, n } };
}
