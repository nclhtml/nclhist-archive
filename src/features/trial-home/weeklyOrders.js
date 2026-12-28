import { CAMPAIGN_TOPICS, topicLabel } from './i18n.js';

const DAY_MS = 86400000;
const WEEK_MS = 7 * DAY_MS;
// Hong Kong has no daylight saving, so a fixed offset is safe.
const HK_OFFSET_MS = 8 * 3600000;

export { WEEK_MS };

// Weeks run Monday 00:00 → next Monday 00:00 Hong Kong time.
export function hkWeek(now = Date.now()) {
  const shifted = new Date(now + HK_OFFSET_MS);
  const mondayIndex = (shifted.getUTCDay() + 6) % 7;
  const startShifted =
    Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()) -
    mondayIndex * DAY_MS;

  const thursday = new Date(startShifted + 3 * DAY_MS);
  const isoYear = thursday.getUTCFullYear();
  const dayOfYear = Math.floor((thursday - Date.UTC(isoYear, 0, 1)) / DAY_MS);
  const isoWeek = Math.floor(dayOfYear / 7) + 1;

  const start = startShifted - HK_OFFSET_MS;
  return {
    key: `${isoYear}-W${String(isoWeek).padStart(2, '0')}`,
    start,
    end: start + WEEK_MS
  };
}

function hashString(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Hearthstone-style weekly quests: three on the board; finishing one draws a
// replacement, up to three refills. After six there are no more quest rewards
// that week. Finishing three earns the weekly supply crate.
export const QUEST_SLOTS = 3;
export const QUEST_REFILLS = 3;
export const CRATE_AFTER = 3;

export const orderDone = (order, progress = {}) => (progress[order.id] || 0) >= order.target;

// Every student with the same open topics gets the same quests for a given week.
// `openTopicIds` (null = all) keeps quests inside the student's unlocked topics.
export function generateWeeklyOrders(weekKey, openTopicIds = null) {
  const allowed = id => !openTopicIds || openTopicIds.includes(id);
  const content = CAMPAIGN_TOPICS.filter(topic => topic.theme !== 'SKILLS' && allowed(topic.id));
  const skills = allowed('question-type');
  const random = mulberry32(hashString(openTopicIds ? `${weekKey}|${content.map(topic => topic.id).join(',')}` : weekKey));
  const used = [];
  const pick = () => {
    const fresh = content.filter(topic => !used.includes(topic.id));
    const from = fresh.length ? fresh : content;
    const topic = from[Math.floor(random() * from.length)];
    used.push(topic.id);
    return topic.id;
  };

  if (!content.length) {
    return skills ? [{ id: `${weekKey}-skills`, kind: 'drills', topic: 'question-type', target: 2, xp: 80, featured: true }] : [];
  }

  const canMix = content.length >= 2;
  const mixedFirst = random() < 0.5;
  const mixed = (id, target, xp) => ({ id: `${weekKey}-${id}`, kind: 'mixed', target, xp });
  const skillDrill = (id, target, xp) => ({ id: `${weekKey}-${id}`, kind: 'drills', topic: 'question-type', target, xp });
  const extra = (id, target, xp, preferMixed) => {
    if (preferMixed && canMix) return mixed(id, target, xp);
    if (skills) return skillDrill(id, target, xp);
    if (canMix) return mixed(id, target, xp);
    return { id: `${weekKey}-${id}`, kind: 'drills', topic: pick(), target, xp };
  };

  return [
    { id: `${weekKey}-focus`, kind: 'drills', topic: pick(), target: 5, xp: 150, featured: true },
    { id: `${weekKey}-sharp`, kind: 'accuracy', topic: pick(), minAccuracy: 80, target: 2, xp: 120 },
    mixedFirst ? extra('mixed', 1, 80, true) : extra('skills', 2, 80, false),
    // Refills
    { id: `${weekKey}-drill2`, kind: 'drills', topic: pick(), target: 3, xp: 100 },
    { id: `${weekKey}-ace`, kind: 'accuracy', topic: pick(), minAccuracy: 90, target: 1, xp: 100 },
    mixedFirst ? extra('skills', 2, 80, false) : extra('mixed', 2, 100, true)
  ].slice(0, QUEST_SLOTS + QUEST_REFILLS);
}

// What the quest board shows: the active quests, how many are finished and how
// many refills are still waiting.
export function questBoard(pool, progress = {}) {
  const done = pool.filter(order => orderDone(order, progress)).length;
  const revealed = pool.slice(0, Math.min(pool.length, QUEST_SLOTS + done));
  return {
    active: revealed.filter(order => !orderDone(order, progress)),
    done,
    total: pool.length,
    refillsLeft: pool.length - revealed.length,
    crateAt: Math.min(CRATE_AFTER, pool.length),
    exhausted: pool.length > 0 && done >= pool.length
  };
}

export function drillCountsForOrder(order, drill) {
  if (order.kind === 'mixed') return Boolean(drill.mixed);
  if (drill.mixed || drill.topic !== order.topic) return false;
  if (order.kind === 'accuracy') return drill.accuracy >= order.minAccuracy;
  return true;
}

export function describeOrder(order, language) {
  const zh = language === 'zh';
  const topic = order.topic ? topicLabel(order.topic, language) : '';

  if (order.kind === 'accuracy') {
    return zh
      ? `在 ${order.target} 次「${topic}」測驗取得 ${order.minAccuracy}% 或以上`
      : `Score ${order.minAccuracy}%+ in ${order.target} ${topic} drills`;
  }

  if (order.kind === 'mixed') {
    return zh
      ? `完成 ${order.target} 次混合課題測驗`
      : `Complete ${order.target} mixed-topic drill${order.target > 1 ? 's' : ''}`;
  }

  return zh
    ? `完成 ${order.target} 次「${topic}」選擇題測驗`
    : `Complete ${order.target} MC drills on ${topic}`;
}

export function formatCountdown(ms, language) {
  const totalMinutes = Math.max(0, Math.floor(ms / 60000));
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;

  if (language === 'zh') {
    return days > 0 ? `${days}日${hours}小時` : `${hours}小時${minutes}分`;
  }
  return days > 0 ? `${days}d ${hours}h` : `${hours}h ${minutes}m`;
}
