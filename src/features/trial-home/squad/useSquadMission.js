import { useEffect, useMemo, useRef, useState } from 'react';
import { knowledgeApi } from '../../knowledge-test/api.js';
import { CARDS_BY_ID } from './cards.js';
import { SQUAD_ENABLED } from './config.js';
import {
  activeReady, leaderActive, letterDropChance, missionBonus, newTracker, roleOf,
  squadEffects, strikeChance, trackAnswer
} from './skills.js';
import { bonusLines, effectLine } from './squadHelpers.js';
import useSquad, { spendItem } from './useSquad.js';

// Per-mission memory, so a remount (after the forgive skill reloads the
// exercise) keeps combo, charge, crossed-out options and hints.
const memory = new Map();

function remembered(attemptId, effects) {
  if (!memory.has(attemptId)) {
    memory.set(attemptId, { tracker: newTracker(effects), strikes: {}, hints: {}, rolled: new Set(), glasnost: {} });
  }
  return memory.get(attemptId);
}

// Writes go through these helpers so the component never mutates render values.
function patchMemory(attemptId, patch) {
  Object.assign(memory.get(attemptId), patch);
}

function markRolled(attemptId, questionId) {
  const { rolled } = memory.get(attemptId);
  if (rolled.has(questionId)) return false;
  rolled.add(questionId);
  return true;
}

// Squad skills during one trial mission. Off for assignments and tests,
// so teacher-set work is never affected.
export default function useSquadMission(attempt, question, checked, language = 'en', onReplace = null) {
  const squad = useSquad();
  const enabled = SQUAD_ENABLED && !attempt.assignmentId;
  const effects = useMemo(() => squadEffects(squad, attempt.topics || []), [squad, attempt.topics]);
  const mem = remembered(attempt.id, effects);
  const [tracker, setTracker] = useState(mem.tracker);
  const [strikes, setStrikes] = useState(mem.strikes);
  const [hints, setHints] = useState(mem.hints);
  const [firing, setFiring] = useState(null);
  const [cutIn, setCutIn] = useState(null);
  const [busy, setBusy] = useState(false);
  const trackerRef = useRef(tracker);

  const active = enabled ? leaderActive(squad.squad) : null;
  const ready = Boolean(active) && activeReady(tracker);

  const saveTracker = next => {
    trackerRef.current = next;
    patchMemory(attempt.id, { tracker: next });
    setTracker(next);
  };
  const addStrikes = (questionId, list) => {
    const next = { ...mem.strikes, [questionId]: [...new Set([...(mem.strikes[questionId] || []), ...list])] };
    patchMemory(attempt.id, { strikes: next });
    setStrikes(next);
  };
  const addHint = (questionId, hint) => {
    const next = { ...mem.hints, [questionId]: hint };
    patchMemory(attempt.id, { hints: next });
    setHints(next);
  };

  useEffect(() => {
    if (!firing) return undefined;
    const id = window.setTimeout(() => setFiring(null), 1800);
    return () => window.clearTimeout(id);
  }, [firing]);

  useEffect(() => {
    if (!cutIn) return undefined;
    const id = window.setTimeout(() => setCutIn(null), 1500);
    return () => window.clearTimeout(id);
  }, [cutIn]);

  // Passive cross-out: rolled once per unanswered multiple-choice question.
  const questionId = question?.id;
  const isMc = question?.type === 'mc';
  const topicKey = (question?.topicIds || (question?.topic ? [question.topic] : [])).join(',');
  useEffect(() => {
    if (!enabled || !questionId || !isMc || checked || !markRolled(attempt.id, questionId)) return;
    const { chance, from } = strikeChance(effects, topicKey ? topicKey.split(',') : [], trackerRef.current.missedLast);
    if (!from.length || Math.random() >= chance) return;
    knowledgeApi('trialStrike', { id: attempt.id, questionId })
      .then(result => {
        if (!Number.isInteger(result?.strike)) return;
        setStrikes(current => {
          const next = { ...current, [questionId]: [...new Set([...(current[questionId] || []), result.strike])] };
          patchMemory(attempt.id, { strikes: next });
          return next;
        });
        setFiring({ id: from[Math.floor(Math.random() * from.length)], kind: 'strike', at: Date.now() });
      })
      .catch(() => {});
  }, [enabled, questionId, isMc, checked, effects, attempt.id, topicKey]);

  if (!enabled) return null;

  const members = squad.squad.map(id => ({ id, card: CARDS_BY_ID[id], role: roleOf(squad.squad, id) })).filter(item => item.card);
  const wrongNow = checked && question && attempt && mem.lastWrong === question.id;

  // Passives that apply to the current question, for the on-card reminder.
  const questionTopics = question ? (question.topicIds || (question.topic ? [question.topic] : [])) : [];
  const missionTopics = attempt.topics || [];
  const questionSkills = checked ? [] : members.flatMap(member => {
    const boost = member.role === 'leader' ? 1.2 : member.role === 'sub' ? 1.1 : 1;
    // Effects of the same kind (e.g. a general and a topic cross-out chance) are added up.
    const totals = {};
    member.card.skill.effects.forEach(effect => {
      if (effect.topics) {
        const scope = effect.kind === 'strike' ? questionTopics : missionTopics;
        if (!scope.length || !scope.every(topic => effect.topics.includes(topic))) return;
      }
      if (effect.kind === 'strikeAfterMiss' && !tracker.missedLast) return;
      if (['strike', 'strikeAfterMiss'].includes(effect.kind) && question?.type !== 'mc') return;
      if (effect.kind === 'comboGuard') return;
      totals[effect.kind] = (totals[effect.kind] || 0) + effect.value * boost;
    });
    const lines = Object.entries(totals).map(([kind, value]) => effectLine(kind, value, language));
    if (member.card.skill.effects.some(effect => effect.kind === 'comboGuard') && tracker.guardsLeft > 0) {
      lines.push(effectLine('comboGuard', tracker.guardsLeft, language));
    }
    return lines.length ? [{ id: member.id, card: member.card, name: member.card.skill, text: lines.join(' · ') }] : [];
  });

  // Whether the active skill can be used on the current question right now.
  const usable = (() => {
    if (!ready || !question || busy) return false;
    if (active.kind === 'forgive') return checked && wrongNow;
    if (checked) return false;
    if (active.kind === 'hint') return ['mc', 'blank'].includes(question.type) && !hints[question.id];
    if (active.kind === 'rally') return true;
    return question.type === 'mc';
  })();

  const fireActive = async () => {
    if (!usable) return;
    setBusy(true);
    try {
      if (active.kind === 'strike2') {
        const result = await knowledgeApi('trialStrike', { id: attempt.id, questionId: question.id, count: 2 });
        addStrikes(question.id, result.strikes || []);
      } else if (active.kind === 'glasnost') {
        const result = await knowledgeApi('trialStrike', { id: attempt.id, questionId: question.id });
        addStrikes(question.id, [result.strike]);
        patchMemory(attempt.id, { glasnost: { ...mem.glasnost, [question.id]: true } });
      } else if (active.kind === 'hint') {
        const result = await knowledgeApi('trialHint', { id: attempt.id, questionId: question.id });
        addHint(question.id, language === 'zh' && result.hintZh ? result.hintZh : result.hint);
      } else if (active.kind === 'rally') {
        const current = trackerRef.current;
        saveTracker({ ...current, activeUsed: true, guardsLeft: current.guardsLeft + 2, bonusXp: current.bonusXp + 10 });
        setCutIn({ ...active, at: Date.now() });
        setFiring({ id: active.cardId, kind: 'active', at: Date.now() });
        return;
      } else if (active.kind === 'forgive') {
        const fresh = await knowledgeApi('trialForgive', { id: attempt.id, questionId: question.id });
        // Undo the miss: the combo is restored as if the answer had not happened.
        saveTracker({ ...trackerRef.current, activeUsed: true, combo: mem.comboBeforeMiss ?? trackerRef.current.combo, missedLast: false });
        setCutIn({ ...active, at: Date.now() });
        onReplace?.(fresh);
        return;
      }
      saveTracker({ ...trackerRef.current, activeUsed: true });
      setCutIn({ ...active, at: Date.now() });
      setFiring({ id: active.cardId, kind: 'active', at: Date.now() });
    } catch {
      // The skill simply fails quietly; the question is unaffected.
    } finally {
      setBusy(false);
    }
  };

  // Intelligence Report item: a hint for one question.
  const useReport = async () => {
    if (!question || checked || hints[question.id] || !['mc', 'blank'].includes(question.type)) return;
    if (!(squad.items.report > 0)) return;
    setBusy(true);
    try {
      const result = await knowledgeApi('trialHint', { id: attempt.id, questionId: question.id });
      if (spendItem('report')) addHint(question.id, language === 'zh' && result.hintZh ? result.hintZh : result.hint);
    } catch {
      // Leave the item unspent if the hint could not be fetched.
    } finally {
      setBusy(false);
    }
  };

  return {
    members,
    questionSkills,
    tracker,
    firing,
    cutIn,
    active,
    ready,
    usable,
    busy,
    fireActive,
    reports: squad.items.report || 0,
    useReport,
    reportUsable: Boolean(question) && !checked && !hints[question?.id] && ['mc', 'blank'].includes(question?.type) && !busy,
    bonusLines: bonusLines(effects, language),
    struck: id => strikes[id] || [],
    hint: id => hints[id] || null,
    onAnswer: (questionIdAnswered, correct) => {
      patchMemory(attempt.id, correct
        ? { lastWrong: null }
        : { comboBeforeMiss: trackerRef.current.combo, lastWrong: questionIdAnswered });
      const result = trackAnswer(trackerRef.current, effects, correct);
      let next = result.tracker;
      if (correct && mem.glasnost[questionIdAnswered]) {
        next = { ...next, bonusXp: next.bonusXp + 15 };
        result.fired.push({ id: active?.cardId, kind: 'glasnost' });
      }
      saveTracker(next);
      if (result.fired.length) setFiring({ ...result.fired[0], at: Date.now() });
    },
    summary: () => ({
      bonus: missionBonus(effects, trackerRef.current),
      dropChance: letterDropChance(effects),
      saves: trackerRef.current.saves
    })
  };
}
