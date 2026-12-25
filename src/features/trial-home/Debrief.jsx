import React, { useMemo, useState } from 'react';
import { motion as Motion } from 'framer-motion';
import { Check, Home, LayoutDashboard, RotateCcw, Star, X } from 'lucide-react';
import { hkTime } from '../knowledge-test/api.js';
import { localizeQuestion, localizedTopic } from '../knowledge-test/quizLanguage.js';
import { formatAnswer } from '../knowledge-test/answerDisplay.js';
import { QuestionIssueButton } from '../knowledge-test/KnowledgeQuestionReports.jsx';
import { translateBriefing } from './briefingText.js';
import { starsFor } from './missionMath.js';

function ReviewCard({ attempt, result, language }) {
  const t = (key, vars) => translateBriefing(language, key, vars);
  const raw = attempt.questions.find(item => item.id === result.id);
  if (!raw) return null;
  const q = localizeQuestion(raw, language);

  return (
    <li className={`br-review ${result.correct ? 'is-right' : 'is-wrong'}`}>
      <div className="br-card-head">
        <span className="br-review-mark">{result.correct ? <Check size={16} /> : <X size={16} />}</span>
        <span className="br-chip br-chip--topic">{localizedTopic(raw.topic, language)}</span>
        {q.subtopic && <span className="br-chip">{q.subtopic}</span>}
      </div>
      {raw.focusEvent && (
        <p className="br-intel">
          {t('eventToRevise')} {language === 'zh' ? raw.focusEvent.nameZh || raw.focusEvent.name : raw.focusEvent.name}
        </p>
      )}
      {q.translationMissing && <p className="br-intel">{t('translationMissing')}</p>}
      <h3>{q.prompt}</h3>
      {!result.correct && (
        <p className="br-answer br-answer--yours">
          <strong>{t('yourAnswerLabel')}</strong> {formatAnswer(q, result.submitted, language)}
        </p>
      )}
      <p className="br-answer">
        <strong>{t('correctAnswer')}</strong> {formatAnswer(q, q.answer, language)}
      </p>
      {q.explanation && <p className="br-explain">{q.explanation}</p>}
      <QuestionIssueButton attempt={attempt} question={raw} />
    </li>
  );
}

export default function Debrief({ attempt, language, missionName, rewards, onBoard, onHq, onAgain }) {
  const t = (key, vars) => translateBriefing(language, key, vars);
  const [showAll, setShowAll] = useState(false);
  const total = attempt.questions.length;
  const correct = attempt.correct || 0;
  const pct = total ? Math.round(correct / total * 100) : 0;
  const stars = starsFor(correct, total);
  const wrong = attempt.results.filter(result => !result.correct);
  const verdict = pct === 100 ? 'perfect' : stars >= 2 ? 'great' : stars === 1 ? 'good' : 'retreat';

  const revision = useMemo(() => {
    const counts = {};
    wrong.forEach(result => {
      const raw = attempt.questions.find(item => item.id === result.id);
      if (!raw) return;
      const q = localizeQuestion(raw, language);
      const key = `${localizedTopic(raw.topic, language)}${q.subtopic ? ` — ${q.subtopic}` : ''}`;
      counts[key] = (counts[key] || 0) + 1;
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [attempt, wrong, language]);

  const credit = attempt.assignmentCredit === 'on-time' ? t('creditOnTime')
    : attempt.assignmentCredit === 'late' ? t('creditLate')
      : attempt.assignmentCredit ? t('creditCancelled') : null;

  return (
    <div className="br-debrief">
      <Motion.section
        className="br-debrief-hero"
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <p className="br-kicker">{t('debrief')} · {missionName}</p>
        <Motion.div
          className={`br-stamp br-stamp--${verdict}`}
          initial={{ scale: 3, rotate: -30, opacity: 0 }}
          animate={{ scale: 1, rotate: -8, opacity: 1 }}
          transition={{ delay: 0.25, type: 'spring', damping: 12 }}
        >
          {t('missionComplete')}
        </Motion.div>

        <div className="br-stars" aria-label={`${stars}/3`}>
          {[0, 1, 2].map(index => (
            <Motion.span
              key={index}
              className={index < stars ? 'is-on' : ''}
              initial={{ scale: 0, rotate: -90 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ delay: 0.6 + index * 0.2, type: 'spring', damping: 9 }}
            >
              <Star size={index === 1 ? 54 : 40} fill={index < stars ? 'currentColor' : 'none'} />
            </Motion.span>
          ))}
        </div>

        <h1>{t(verdict)}</h1>

        <div className="br-stat-row">
          <div><strong>{correct}/{total}</strong><span>{t('correctAnswers')}</span></div>
          <div><strong>{pct}%</strong><span>{t('accuracy')}</span></div>
          <div><strong>{wrong.length}</strong><span>{t('toRevise')}</span></div>
        </div>

        {!!rewards?.length && (
          <div className="br-rewards">
            <span className="br-kicker">{t('xpEarned')}</span>
            {rewards.map(reward => <span key={reward} className="br-reward-chip">{reward}</span>)}
          </div>
        )}

        {credit && <p className="br-credit">{credit}</p>}
        {attempt.preview && <p className="br-muted">{attempt.testAssignment ? t('testNote') : t('previewNote')}</p>}
        <p className="br-muted">{t('submittedAt', { time: hkTime(attempt.submittedAt, language) })}</p>

        <div className="br-debrief-actions">
          {onAgain && (
            <button type="button" className="br-btn br-btn--gold" onClick={onAgain}>
              <RotateCcw size={16} /> {t('again')}
            </button>
          )}
          <button type="button" className="br-btn" onClick={onBoard}>
            <LayoutDashboard size={16} /> {t('toBoard')}
          </button>
          <button type="button" className="br-btn br-btn--ghost" onClick={onHq}>
            <Home size={16} /> {t('toHq')}
          </button>
        </div>
      </Motion.section>

      <section className="br-panel">
        <h2>{t('revisionPlan')}</h2>
        {revision.length ? (
          <ul className="br-revision">
            {revision.map(([topic, count]) => (
              <li key={topic}><span>{topic}</span><em>{t('wrongCount', { n: count })}</em></li>
            ))}
          </ul>
        ) : (
          <p className="br-muted">{t('allCorrect')}</p>
        )}
      </section>

      <section className="br-panel">
        <div className="br-panel-head">
          <h2>{t('reviewTitle')}</h2>
          <label className="br-toggle">
            <input type="checkbox" checked={showAll} onChange={event => setShowAll(event.target.checked)} />
            {t('showAll')}
          </label>
        </div>
        <ul className="br-review-list">
          {attempt.results
            .filter(result => showAll || !result.correct)
            .map(result => (
              <ReviewCard key={result.id} attempt={attempt} result={result} language={language} />
            ))}
        </ul>
      </section>
    </div>
  );
}
