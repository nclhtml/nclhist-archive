// Field hospital: questions answered wrongly become casualties until they are
// answered correctly in a treatment mission.

export const HOSPITAL_ENABLED = true;
const DAY = 86400000;
export const CRITICAL_DAYS = 7;
export const TREAT_LIMIT = 20;

export function initialHospital() {
  return { version: 1, casualties: {}, rescued: 0 };
}

// Generated questions (e.g. timeline sets) are built per exercise, so only
// questions from the bank can be treated later.
export const treatable = question => Boolean(question?.id) && !question.generatedKind && !String(question.id).startsWith('GEN-');

export function admit(state, question, now) {
  if (!treatable(question)) return state;
  const existing = state.casualties[question.id];
  const prompt = String(question.prompt || '').slice(0, 140);
  return {
    ...state,
    casualties: {
      ...state.casualties,
      [question.id]: {
        topic: question.topic || question.topicIds?.[0] || 'mixed',
        prompt,
        at: existing?.at || now,
        wounds: (existing?.wounds || 0) + 1
      }
    }
  };
}

export const isCritical = (casualty, now) => now - casualty.at >= CRITICAL_DAYS * DAY;

export function discharge(state, ids) {
  const casualties = { ...state.casualties };
  const topics = [];
  ids.forEach(id => {
    if (casualties[id]) {
      topics.push(casualties[id].topic);
      delete casualties[id];
    }
  });
  return { state: { ...state, casualties, rescued: state.rescued + topics.length }, topics };
}

export function countsByTopic(state) {
  const counts = {};
  Object.values(state.casualties).forEach(c => {
    counts[c.topic] = (counts[c.topic] || 0) + 1;
  });
  return counts;
}

// The treatment list: critical cases first, then the oldest.
export function triage(state, now, topic = null) {
  return Object.entries(state.casualties)
    .filter(([, c]) => !topic || c.topic === topic)
    .sort(([, a], [, b]) => Number(isCritical(b, now)) - Number(isCritical(a, now)) || a.at - b.at)
    .map(([id, c]) => ({ id, ...c, critical: isCritical(c, now) }));
}
