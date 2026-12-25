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

// Every student gets the same orders for a given week.
export function generateWeeklyOrders(weekKey) {
  const random = mulberry32(hashString(weekKey));
  const contentTopics = CAMPAIGN_TOPICS.filter(topic => topic.theme !== 'SKILLS');
  const focus = contentTopics[Math.floor(random() * contentTopics.length)];
  const others = contentTopics.filter(topic => topic.id !== focus.id);
  const sharpshooter = others[Math.floor(random() * others.length)];

  const third = random() < 0.5
    ? { id: `${weekKey}-mixed`, kind: 'mixed', target: 1, xp: 80 }
    : { id: `${weekKey}-skills`, kind: 'drills', topic: 'question-type', target: 2, xp: 80 };

  return [
    { id: `${weekKey}-focus`, kind: 'drills', topic: focus.id, target: 5, xp: 150, featured: true },
    { id: `${weekKey}-sharp`, kind: 'accuracy', topic: sharpshooter.id, minAccuracy: 80, target: 2, xp: 120 },
    third
  ];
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
