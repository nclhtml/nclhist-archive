import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import { ArrowDown, ArrowUp, Check, ChevronLeft, ChevronRight, Cloud, CloudOff, Flag, LogOut, Trash2, X, Zap } from 'lucide-react';
import useCloudAnswers from '../knowledge-test/useCloudAnswers.js';
import { knowledgeApi } from '../knowledge-test/api.js';
import { localizeQuestion, localizedTopic } from '../knowledge-test/quizLanguage.js';
import { formatAnswer, localizeReveal } from '../knowledge-test/answerDisplay.js';
import { translateBriefing } from './briefingText.js';
import { currentStreak } from './missionMath.js';
import useSquadMission from './squad/useSquadMission.js';
import { DeployIntro, SkillCutIn, SkillPanel, SquadBar } from './squad/SquadUI.jsx';
import FrontStrip from './fronts/FrontStrip.jsx';
import { FRONTS_ENABLED, GAIN, missionStart } from './fronts/frontModel.js';
import { frontStore } from './fronts/frontStore.js';

const LETTERS = 'ABCDEFGHIJKLMNOP';

function complete(q, value) {
  if (q.type === 'mc') return Number.isInteger(value) && value >= 0 && value < q.choices.length;
  if (q.type === 'blank') return typeof value === 'string' && value.trim().length > 0;
  if (!Array.isArray(value)) return false;
  const length = q.type === 'matching' ? q.left.length : q.items.length;
  const maximum = q.type === 'matching' ? q.right.length : q.items.length;
  return value.length === length &&
    value.every(index => Number.isInteger(index) && index >= 0 && index < maximum) &&
    new Set(value).size === length;
}

// Consecutive correct answers ending at the latest checked question.

function firstUnchecked(attempt) {
  const index = attempt.questions.findIndex(q => !Object.hasOwn(attempt.feedback || {}, q.id));
  return index === -1 ? attempt.questions.length - 1 : index;
}

export default function MissionRunner({ attempt, language, busy, run, sfx, onFinish, onExit, onReplace, missionName }) {
  const t = (key, vars) => translateBriefing(language, key, vars);
  const { answers, feedback, reveals, pendingGradeId, updateAnswer, save, saveStatus, getRevision } = useCloudAnswers(attempt);
  const [position, setPosition] = useState(() => firstUnchecked(attempt));
  const [picked, setPicked] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [comboFlash, setComboFlash] = useState(0);
  const questionRef = useRef(null);

  const total = attempt.questions.length;
  const raw = attempt.questions[position];
  const q = raw ? localizeQuestion(raw, language) : null;
  const value = q ? answers[q.id] : undefined;
  const checked = q ? Object.hasOwn(feedback, q.id) : false;
  const correct = checked && feedback[q.id];
  const reveal = q ? localizeReveal(reveals[q.id], language) : null;
  const answered = attempt.questions.filter(item => Object.hasOwn(feedback, item.id)).length;
  const correctCount = attempt.questions.filter(item => feedback[item.id] === true).length;
  const streak = currentStreak(attempt.questions, feedback);
  const allDone = answered === total;
  const pending = q && pendingGradeId === q.id;
  const saveFailed = String(saveStatus).startsWith('Not saved') || String(saveStatus).startsWith('尚未儲存');
  // Trial squad skills (self-practice only; null when off).
  const squad = useSquadMission(attempt, raw, checked, language, onReplace);
  const struck = q ? squad?.struck(q.id) || [] : [];
  const hint = q ? squad?.hint(q.id) : null;
  const trial = !attempt.assignmentId;
  // Trial front strip: starts at the sector's control and moves with every checked answer.
  const [frontStart] = useState(() => missionStart(frontStore.get(), attempt.topics || [], Date.now()));
  const frontPosition = (() => {
    let position = attempt.trialHospital ? 0 : frontStart;
    let streak = 0;
    attempt.questions.forEach(item => {
      if (!Object.hasOwn(feedback, item.id)) return;
      const ok = feedback[item.id];
      streak = ok ? streak + 1 : 0;
      if (attempt.trialHospital) position += ok ? 100 / attempt.questions.length : 0;
      else position += ok ? GAIN.correct + (streak >= 3 ? GAIN.combo : 0) : GAIN.wrong;
    });
    return Math.max(0, Math.min(100, position));
  })();
  // The deploy cut-in plays once, when a fresh mission starts.
  const [deploying, setDeploying] = useState(() => answered === 0);

  const check = next => {
    if (!q || checked || pending || busy) return;
    const questionId = q.id;
    run(async () => {
      const result = await save({ questionId, value: next });
      const ok = result?.feedback?.[questionId];
      if (typeof ok === 'boolean') squad?.onAnswer(questionId, ok);
      if (ok === true) {
        sfx('correct');
        const after = currentStreak(attempt.questions, result.feedback);
        if (after >= 3) {
          setComboFlash(after);
          window.setTimeout(() => sfx('combo'), 160);
        }
      } else if (ok === false) {
        sfx('wrong');
      }
    });
  };

  const go = next => {
    if (next < 0 || next >= total || !reachable(next)) return;
    setPicked(null);
    setComboFlash(0);
    sfx('tap');
    run(async () => {
      await save();
      setPosition(next);
    });
  };

  // Questions are taken in order: answered ones can be revisited, the first
  // unanswered one is the front, and anything after it stays sealed.
  const frontier = () => {
    const index = attempt.questions.findIndex(item => !Object.hasOwn(feedback, item.id));
    return index === -1 ? null : index;
  };
  const reachable = index => index >= 0 && index < total &&
    (Object.hasOwn(feedback, attempt.questions[index].id) || index === frontier());

  const nextUnchecked = () => frontier();

  const advance = () => {
    const next = nextUnchecked();
    if (next === null) return;
    go(next);
  };

  const submit = () => run(async () => {
    sfx('stamp');
    await save();
    const result = await knowledgeApi('submit', { id: attempt.id, expectedRevision: getRevision() });
    onFinish(result, squad?.summary());
  });

  useEffect(() => {
    questionRef.current?.focus({ preventScroll: true });
  }, [position]);

  useEffect(() => {
    if (!q) return undefined;
    const onKey = event => {
      if (event.target.closest?.('input, textarea, select')) return;
      if (q.type === 'mc' && !checked) {
        const index = LETTERS.indexOf(event.key.toUpperCase());
        const number = Number(event.key) - 1;
        const choice = index >= 0 && index < q.choices.length ? index
          : Number.isInteger(number) && number >= 0 && number < q.choices.length ? number : -1;
        if (choice >= 0 && !struck.includes(choice)) {
          setPicked(choice);
          check(choice);
        }
      } else if (checked && (event.key === 'Enter' || event.key === 'ArrowRight')) {
        if (allDone) submit();
        else advance();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!q) return <p className="br-empty">{t('noQuestions')}</p>;

  const sequence = q.type === 'sequence'
    ? (Array.isArray(value) && value.length ? value : q.items.map((_, index) => index))
    : [];

  const moveItem = (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= sequence.length) return;
    const next = [...sequence];
    [next[index], next[target]] = [next[target], next[index]];
    updateAnswer(q.id, next);
  };

  const chosen = checked ? value : picked;
  const correctIndex = reveal && q.type === 'mc' ? reveal.answer : null;
  const typeLabel = q.generatedKind === 'yearMatching' ? t('typeYear') : t(`type_${q.type}`);
  const essay = (q.topicIds || [q.topic]).includes('question-type');
  const kind = attempt.assignmentId
    ? (attempt.testAssignment ? t('kindTest') : t('kindAssigned'))
    : attempt.preview ? t('kindPreview') : t('kindSelf');

  return (
    <div className="br-mission">
      <header className="br-mission-bar">
        <button type="button" className="br-icon" onClick={() => setMenuOpen(true)} aria-label={t('missionMenu')}>
          <Flag size={18} />
        </button>

        <div className="br-mission-title">
          <span className="br-kicker">{kind}</span>
          <strong>{missionName}</strong>
        </div>

        <div className="br-score" aria-label={t('scoreLabel', { n: correctCount, total })}>
          <Check size={14} /> {correctCount}
        </div>

        <span className={`br-cloud ${saveFailed ? 'is-error' : ''}`} title={saveStatus} aria-label={saveStatus}>
          {saveFailed ? <CloudOff size={16} /> : <Cloud size={16} />}
        </span>
      </header>

      <SquadBar squad={squad} language={language} />
      {FRONTS_ENABLED && trial && <FrontStrip position={frontPosition} language={language} hospital={attempt.trialHospital} />}
      <SkillCutIn cutIn={squad?.cutIn} language={language} />
      <AnimatePresence>
        {squad && squad.members.length > 0 && deploying && <DeployIntro key="deploy" squad={squad} language={language} onDone={() => setDeploying(false)} />}
      </AnimatePresence>

      <nav className="br-pips" aria-label={t('questionNav')}>
        {attempt.questions.map((item, index) => {
          const state = Object.hasOwn(feedback, item.id) ? (feedback[item.id] ? 'is-right' : 'is-wrong') : '';
          const open = reachable(index);
          return (
            <button
              type="button"
              key={item.id}
              className={`${state} ${index === position ? 'is-current' : ''} ${open ? '' : 'is-sealed'}`}
              aria-label={t('questionN', { n: index + 1 })}
              aria-current={index === position ? 'step' : undefined}
              disabled={busy || !open}
              onClick={() => index !== position && go(index)}
            />
          );
        })}
      </nav>

      <AnimatePresence>
        {comboFlash >= 3 && (
          <Motion.div
            key={comboFlash}
            className="br-combo"
            initial={{ scale: 0.4, opacity: 0, rotate: -12 }}
            animate={{ scale: 1, opacity: 1, rotate: -6 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ type: 'spring', damping: 10 }}
            onAnimationComplete={() => window.setTimeout(() => setComboFlash(0), 900)}
          >
            <Zap size={18} /> {t('combo', { n: comboFlash })}
          </Motion.div>
        )}
      </AnimatePresence>

      <div className="br-card-scroll">
      <AnimatePresence mode="wait">
        <Motion.article
          key={q.id}
          className={`br-card ${checked ? (correct ? 'is-right' : 'is-wrong') : ''} ${essay ? 'is-essay' : ''}`}
          initial={{ opacity: 0, x: 60, rotate: 2 }}
          animate={checked && !correct
            ? { opacity: 1, x: [0, -10, 10, -6, 6, 0], rotate: 0 }
            : { opacity: 1, x: 0, rotate: 0 }}
          exit={{ opacity: 0, x: -60, rotate: -2 }}
          transition={{ duration: 0.3 }}
        >
          <div className="br-card-head">
            <span className="br-qnum">{t('questionOf', { n: position + 1, total })}</span>
            <span className="br-chip">{typeLabel}</span>
            {(q.topicIds || [q.topic]).map(topic => (
              <span className="br-chip br-chip--topic" key={topic}>{localizedTopic(topic, language)}</span>
            ))}
            {q.demo && <span className="br-chip br-chip--warn">{t('demo')}</span>}
            {streak >= 2 && <span className="br-streak"><Zap size={12} /> {streak}</span>}
          </div>

          {!!q.reviewEvents?.length && (
            <p className="br-intel">
              {t('previousMistakes')}{' '}
              {q.reviewEvents.map(event => (language === 'zh' ? event.nameZh || event.name : event.name)).join(' / ')}
            </p>
          )}
          {q.translationMissing && <p className="br-intel">{t('translationMissing')}</p>}

          <h2 className="br-prompt" tabIndex={-1} ref={questionRef}>{q.prompt}</h2>
          <SkillPanel squad={squad} language={language} />
          {hint && !checked && <p className="br-hint-banner"><em>{language === 'zh' ? '??' : 'Hint'}</em> {hint}</p>}

          {q.type === 'mc' && (
            <>
              {!checked && <p className="br-hint">{t('tapToAnswer')}</p>}
              <div className={`br-options ${q.choices.length > 6 ? 'is-many' : ''}`} role="group" aria-label={t('yourAnswer')}>
                {q.choices.map((choice, index) => {
                  const isChosen = chosen === index;
                  const isCorrect = correctIndex === index;
                  const isStruck = !checked && struck.includes(index);
                  const state = checked
                    ? isCorrect ? 'is-correct' : isChosen ? 'is-wrong' : 'is-faded'
                    : isStruck ? 'is-struck' : isChosen ? 'is-pending' : '';
                  return (
                    <Motion.button
                      type="button"
                      key={index}
                      className={`br-option ${state}`}
                      disabled={busy || checked || pending || isStruck}
                      whileTap={checked ? undefined : { scale: 0.96 }}
                      onClick={() => {
                        setPicked(index);
                        sfx('tap');
                        check(index);
                      }}
                    >
                      <span className="br-letter">{LETTERS[index]}</span>
                      <span className="br-option-text">{choice}</span>
                      {checked && isCorrect && <span className="br-mark"><Check size={18} /></span>}
                      {checked && isChosen && !isCorrect && <span className="br-mark"><X size={18} /></span>}
                    </Motion.button>
                  );
                })}
              </div>
            </>
          )}

          {q.type === 'blank' && (
            <label className="br-field">
              <span>{t('typeAnswer')}</span>
              <input
                type="text"
                maxLength={400}
                autoComplete="off"
                disabled={busy || checked || pending}
                value={typeof value === 'string' ? value : ''}
                onChange={event => updateAnswer(q.id, event.target.value)}
                onKeyDown={event => {
                  if (event.key === 'Enter' && complete(q, value)) check(value);
                }}
              />
            </label>
          )}

          {q.type === 'matching' && (
            <div className="br-matching">
              <p className="br-hint">
                {q.right.length > q.left.length
                  ? t('extraOptions', { left: q.left.length, right: q.right.length })
                  : t('matchHint')}
              </p>
              {q.left.map((left, index) => {
                const matches = Array.isArray(value) ? value : q.left.map(() => null);
                const correctMatch = checked && reveal ? reveal.answer?.[index] : null;
                return (
                  <div key={index} className="br-match-row" role="group" aria-label={left}>
                    <span className="br-match-left">{left}</span>
                    <div className="br-match-chips">
                      {q.right.map((right, rightIndex) => {
                        const mine = matches[index] === rightIndex;
                        const usedElsewhere = matches.some((v, i) => i !== index && v === rightIndex);
                        const state = checked
                          ? correctMatch === rightIndex ? 'is-correct' : mine ? 'is-wrong' : 'is-faded'
                          : mine ? 'is-picked' : usedElsewhere ? 'is-used' : '';
                        return (
                          <button
                            type="button"
                            key={rightIndex}
                            className={`br-chip-btn ${state}`}
                            aria-pressed={mine}
                            disabled={busy || checked || pending}
                            onClick={() => {
                              sfx('tap');
                              // Picking an option already used elsewhere moves it here.
                              const next = matches.map((v, i) => (i !== index && v === rightIndex ? null : v));
                              next[index] = mine ? null : rightIndex;
                              updateAnswer(q.id, next);
                            }}
                          >
                            {right}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {q.type === 'sequence' && (
            <>
              <p className="br-hint">{t('sequenceHint')}</p>
              <ol className="br-sequence">
                {sequence.map((item, index) => {
                  const placed = checked && reveal
                    ? (reveal.answer?.[index] === item ? 'is-correct' : 'is-wrong')
                    : '';
                  return (
                  <Motion.li key={item} layout className={placed}>
                    <span className="br-seq-num">{index + 1}</span>
                    <span className="br-seq-text">{q.items[item]}</span>
                    <span className="br-seq-arrows">
                      <button
                        type="button"
                        disabled={busy || checked || pending || index === 0}
                        aria-label={t('moveUp', { item: q.items[item] })}
                        onClick={() => moveItem(index, -1)}
                      >
                        <ArrowUp size={16} />
                      </button>
                      <button
                        type="button"
                        disabled={busy || checked || pending || index === sequence.length - 1}
                        aria-label={t('moveDown', { item: q.items[item] })}
                        onClick={() => moveItem(index, 1)}
                      >
                        <ArrowDown size={16} />
                      </button>
                    </span>
                  </Motion.li>
                  );
                })}
              </ol>
            </>
          )}

          {q.type !== 'mc' && !checked && (
            <button
              type="button"
              className="br-btn br-btn--gold br-check"
              disabled={busy || pending || !complete(q, q.type === 'sequence' ? sequence : value)}
              onClick={() => check(q.type === 'sequence' ? sequence : value)}
            >
              <Check size={18} /> {t('checkAnswer')}
            </button>
          )}

          {pending && <p className="br-hint br-checking" role="status">{t('checking')}</p>}

          <AnimatePresence>
            {checked && (
              <Motion.div
                className={`br-verdict ${correct ? 'is-right' : 'is-wrong'}`}
                role="status"
                initial={{ opacity: 0, y: 16, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
              >
                <span className="br-verdict-stamp">{correct ? t('correct') : t('incorrect')}</span>
                {reveal && (q.type !== 'mc' || !correct) && (
                  <p className="br-answer">
                    <strong>{t('correctAnswer')}</strong>{' '}
                    {formatAnswer(q, reveal.answer, language)}
                  </p>
                )}
                {reveal && q.type !== 'mc' && !correct && (
                  <p className="br-answer br-answer--yours">
                    <strong>{t('yourAnswerLabel')}</strong>{' '}
                    {formatAnswer(q, value, language)}
                  </p>
                )}
                {reveal?.explanation && <p className="br-explain">{reveal.explanation}</p>}
              </Motion.div>
            )}
          </AnimatePresence>
        </Motion.article>
      </AnimatePresence>
      </div>

      <footer className="br-mission-foot">
        <button
          type="button"
          className="br-btn br-btn--ghost"
          disabled={busy || !reachable(position - 1)}
          onClick={() => go(position - 1)}
          aria-label={t('previous')}
        >
          <ChevronLeft size={18} />
        </button>

        {allDone ? (
          <Motion.button
            type="button"
            className="br-btn br-btn--gold br-btn--wide"
            disabled={busy}
            onClick={submit}
            initial={{ scale: 0.9 }}
            animate={{ scale: [1, 1.04, 1] }}
            transition={{ repeat: Infinity, duration: 1.6 }}
          >
            <Flag size={18} /> {t('submitMission')}
          </Motion.button>
        ) : checked ? (
          <button type="button" className="br-btn br-btn--gold br-btn--wide" disabled={busy} onClick={advance}>
            {t('nextQuestion')} <ChevronRight size={18} />
          </button>
        ) : (
          <span className="br-progress-text">{t('answeredOf', { n: answered, total })}</span>
        )}

        <button
          type="button"
          className="br-btn br-btn--ghost"
          disabled={busy || !reachable(position + 1)}
          onClick={() => go(position + 1)}
          aria-label={t('next')}
        >
          <ChevronRight size={18} />
        </button>
      </footer>

      <AnimatePresence>
        {menuOpen && (
          <Motion.div
            className="br-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setMenuOpen(false)}
          >
            <Motion.div
              className="br-dialog"
              role="dialog"
              aria-modal="true"
              aria-label={t('missionMenu')}
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={event => event.stopPropagation()}
            >
              <h2>{t('missionPaused')}</h2>
              <p className="br-muted">{kind} · {t('answeredOf', { n: answered, total })}</p>
              {attempt.assignmentId && !attempt.testAssignment && <p className="br-muted">{t('assignedNote')}</p>}
              {total < 20 && <p className="br-muted">{t('shortNote')}</p>}
              <p className="br-muted">{saveStatus}</p>
              <div className="br-dialog-actions">
                <button type="button" className="br-btn br-btn--gold" onClick={() => setMenuOpen(false)}>
                  {t('resume')}
                </button>
                <button
                  type="button"
                  className="br-btn"
                  disabled={busy}
                  onClick={() => run(async () => {
                    await save();
                    await onExit();
                  })}
                >
                  <LogOut size={16} /> {t('saveExit')}
                </button>
                {saveFailed && (
                  <button type="button" className="br-btn" disabled={busy} onClick={() => run(save)}>
                    <Cloud size={16} /> {t('retrySave')}
                  </button>
                )}
                <button
                  type="button"
                  className="br-btn br-btn--danger"
                  disabled={busy}
                  onClick={() => {
                    if (!window.confirm(t('abandonConfirm'))) return;
                    run(async () => {
                      // Never save first: a failed save must not block abandoning.
                      await knowledgeApi('abandon', { id: attempt.id, expectedUid: attempt.uid });
                      await onExit();
                    });
                  }}
                >
                  <Trash2 size={16} /> {t('abandon')}
                </button>
              </div>
            </Motion.div>
          </Motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
