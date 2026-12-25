import { assignmentClosed, assignmentDone } from '../knowledge-test/api.js';

export const THEME_A = ['japan', 'china', 'hong-kong'];
export const THEME_B = ['ww1', 'ww2', 'cold-war', 'economic-cooperation', 'social-cultural-cooperation'];
export const ESSAY_TOPIC = 'question-type';

export const MIXES = [
  { id: 'mix-a', topics: THEME_A, en: 'Mixed · Theme A', zh: '混合 · 主題甲', codeEn: 'Asian theatre', codeZh: '亞洲戰區' },
  { id: 'mix-b', topics: THEME_B, en: 'Mixed · Theme B', zh: '混合 · 主題乙', codeEn: 'World theatre', codeZh: '世界戰區' },
  { id: 'mix-all', topics: [...THEME_A, ...THEME_B], en: 'Mixed · All topics', zh: '混合 · 全部課題', codeEn: 'Total war', codeZh: '全面戰爭' }
];

// Only topics the bank can currently serve go into a mix; the server builds
// the exercise from whatever topics it receives.
export function mixTopics(mix, homeTopics = []) {
  const ready = new Set(homeTopics.filter(topic => topic.ready).map(topic => topic.id));
  return mix.topics.filter(id => ready.has(id));
}

// Open teacher assignments become orders: compulsory ones are urgent.
export function assignedOrders(assignments = [], now = Date.now()) {
  return assignments
    .filter(a => !a.cancelled && !assignmentClosed(a) && a.startsAt <= now)
    .map(a => ({
      id: a.id,
      title: a.title,
      topics: a.topics || [],
      urgent: Boolean(a.compulsory),
      done: assignmentDone(a),
      target: Number(a.target || 1),
      dueAt: a.dueAt,
      overdue: now > a.dueAt,
      late: Number(a.late || 0)
    }))
    .sort((a, b) => Number(b.urgent) - Number(a.urgent) || a.dueAt - b.dueAt);
}

// Maps a submitted attempt onto the trial's mock drill shape.
export function drillFromAttempt(attempt) {
  const total = attempt.questions?.length || 0;
  const accuracy = total ? Math.round((attempt.correct || 0) / total * 100) : 0;
  const topics = attempt.topics || [];
  return topics.length === 1
    ? { topic: topics[0], accuracy }
    : { mixed: true, accuracy };
}
