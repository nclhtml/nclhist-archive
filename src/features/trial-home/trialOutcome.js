import { FRONTS_ENABLED, applyMission, neighbourBonus } from './fronts/frontModel.js';
import { frontStore } from './fronts/frontStore.js';
import { HOSPITAL_ENABLED, admit, countsByTopic, discharge, isCritical, treatable } from './hospital/hospitalModel.js';
import { hospitalStore } from './hospital/hospitalStore.js';

// After a trial mission: wrong answers become casualties, correct answers to old
// casualties rescue them, and the front lines move. Returns what changed.
export function settleTrialMission(attempt, now = Date.now()) {
  const results = new Map((attempt.results || []).map(result => [result.id, result]));
  const answers = [];
  let combo = 0;
  attempt.questions.forEach(q => {
    const result = results.get(q.id);
    if (!result) return;
    combo = result.correct ? combo + 1 : 0;
    answers.push({ question: q, topic: q.topic, correct: result.correct, combo });
  });

  let rescuedTopics = [];
  let admitted = 0;
  let criticalRescued = 0;
  if (HOSPITAL_ENABLED) {
    let hospital = hospitalStore.get();
    const before = new Set(Object.keys(hospital.casualties));
    answers.forEach(answer => {
      if (!answer.correct && treatable(answer.question)) {
        if (!before.has(answer.question.id)) admitted += 1;
        hospital = admit(hospital, answer.question, now);
      }
    });
    const healed = answers.filter(answer => answer.correct && before.has(answer.question.id)).map(answer => answer.question.id);
    criticalRescued = healed.filter(id => isCritical(hospital.casualties[id], now)).length;
    const discharged = discharge(hospital, healed);
    rescuedTopics = discharged.topics;
    hospitalStore.set(discharged.state);
  }

  let changes = [];
  let captured = [];
  if (FRONTS_ENABLED) {
    const counts = HOSPITAL_ENABLED ? countsByTopic(hospitalStore.get()) : {};
    // A treatment mission heals the front through rescues only.
    const moves = attempt.trialHospital ? [] : answers.map(({ topic, correct, combo: streak }) => ({ topic, correct, combo: streak }));
    const outcome = applyMission(frontStore.get(), moves, now, counts, rescuedTopics);
    frontStore.set(outcome.state);
    changes = outcome.changes;
    captured = outcome.captured;
  }

  return { changes, captured, rescued: rescuedTopics.length, criticalRescued, admitted };
}

// XP bonus from captured neighbouring sectors, for single-topic missions.
export function frontXpBonus(topics, now = Date.now()) {
  if (!FRONTS_ENABLED || topics.length !== 1) return 0;
  return neighbourBonus(frontStore.get(), topics[0], now);
}
