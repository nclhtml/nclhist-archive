import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import { Check, ChevronRight, FileText, LogOut, X } from 'lucide-react';
import { SOURCES, SOURCE_TASK_LABEL } from './sources.js';
import './modes.css';

const pick = (value, language) => (language === 'zh' ? value.zh : value.en);

const TEXT = {
  kicker: ['Source Interrogation', '史料審訊'],
  source: ['Source', '資料'],
  tapClause: ['Tap the line(s) in the source, then confirm.', '點選資料中的句子，然後確認。'],
  confirm: ['Confirm', '確認'],
  next: ['Next task', '下一項'],
  nextSource: ['Next source', '下一份資料'],
  finish: ['Finish interrogation', '完成審訊'],
  correct: ['Correct!', '正確！'],
  wrong: ['Not quite.', '不太對。'],
  answerWas: ['The evidence is highlighted in green.', '綠色標示的是正確證據。'],
  exit: ['Leave', '離開'],
  progress: ['Source {a}/{b} · Task {c}/{d}', '資料 {a}/{b}・第 {c}/{d} 項']
};

// Plays a few sources for a topic (or a mix). Each task is checked at once.
export default function SourceMode({ topic, language, sfx, onFinish, onExit, count = 2 }) {
  const zh = language === 'zh';
  const t = (key, vars = {}) => TEXT[key][zh ? 1 : 0].replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
  const [deck] = useState(() => {
    const pool = SOURCES.filter(source => !topic || source.topic === topic);
    const picked = [...pool].sort(() => Math.random() - 0.5).slice(0, Math.max(1, Math.min(count, pool.length)));
    // Shuffle answer options so the right one is not always first.
    return picked.map(source => ({
      ...source,
      tasks: source.tasks.map(task => {
        if (!task.options) return task;
        const order = task.options.map((_, i) => i).sort(() => Math.random() - 0.5);
        return { ...task, options: order.map(i => task.options[i]), answer: order.indexOf(task.answer) };
      })
    }));
  });
  const [sourceIndex, setSourceIndex] = useState(0);
  const [taskIndex, setTaskIndex] = useState(0);
  const [picked, setPicked] = useState(null);
  const [tapped, setTapped] = useState([]);
  const [checked, setChecked] = useState(null);
  const [answers, setAnswers] = useState([]);

  const source = deck[sourceIndex];
  const task = source?.tasks[taskIndex];
  const lastTask = taskIndex === source.tasks.length - 1;
  const lastSource = sourceIndex === deck.length - 1;
  const combo = useMemo(() => {
    let streak = 0;
    for (let i = answers.length - 1; i >= 0 && answers[i].correct; i -= 1) streak += 1;
    return streak;
  }, [answers]);

  const record = correct => {
    setChecked({ correct });
    setAnswers(list => [...list, { topic: source.topic, correct, combo: correct ? combo + 1 : 0 }]);
    sfx(correct ? 'correct' : 'wrong');
  };

  const choose = index => {
    if (checked) return;
    setPicked(index);
    record(index === task.answer);
  };

  const confirmEvidence = () => {
    if (checked || !tapped.length) return;
    const want = [...task.answer].sort().join();
    const got = [...tapped].sort().join();
    // The exact lines, or a correct subset of them, count as a hit.
    record(got === want || tapped.every(i => task.answer.includes(i)));
  };

  const advance = () => {
    setChecked(null);
    setPicked(null);
    setTapped([]);
    if (!lastTask) {
      setTaskIndex(taskIndex + 1);
      return;
    }
    if (!lastSource) {
      setSourceIndex(sourceIndex + 1);
      setTaskIndex(0);
      return;
    }
    const correct = answers.filter(answer => answer.correct).length;
    onFinish({ mode: 'source', topic: topic || null, correct, total: answers.length, answers });
  };

  if (!source) return null;
  const evidence = task.type === 'evidence';

  return (
    <div className="md-root">
      <header className="md-bar">
        <button type="button" className="br-icon" onClick={onExit} aria-label={t('exit')}><LogOut size={16} /></button>
        <div>
          <span className="br-kicker">{t('kicker')}</span>
          <strong>{t('progress', { a: sourceIndex + 1, b: deck.length, c: taskIndex + 1, d: source.tasks.length })}</strong>
        </div>
        <span className="md-score"><Check size={13} /> {answers.filter(a => a.correct).length}</span>
      </header>

      <div className="md-scroll">
        <Motion.article key={source.id} className="md-source" initial={{ opacity: 0, y: 12, rotate: -1 }} animate={{ opacity: 1, y: 0, rotate: 0 }}>
          <span className="md-source-tag"><FileText size={12} /> {t('source')} · {pick(source.title, language)}</span>
          <p className={`md-source-text ${evidence && !checked ? 'is-tappable' : ''}`}>
            {source.clauses.map((clause, index) => {
              const on = tapped.includes(index);
              const right = checked && evidence && task.answer.includes(index);
              const wrong = checked && evidence && on && !task.answer.includes(index);
              return (
                <span
                  key={index}
                  role={evidence && !checked ? 'button' : undefined}
                  tabIndex={evidence && !checked ? 0 : undefined}
                  className={`md-clause ${on ? 'is-on' : ''} ${right ? 'is-right' : ''} ${wrong ? 'is-wrong' : ''}`}
                  onClick={() => {
                    if (!evidence || checked) return;
                    sfx('tap');
                    setTapped(list => (list.includes(index) ? list.filter(i => i !== index) : [...list, index]));
                  }}
                >
                  {pick(clause, language)}{' '}
                </span>
              );
            })}
          </p>
          <p className="md-provenance">— {pick(source.provenance, language)}</p>
        </Motion.article>

        <AnimatePresence mode="wait">
          <Motion.section key={`${source.id}-${taskIndex}`} className="md-task" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }}>
            <span className={`md-task-type is-${task.type}`}>{pick(SOURCE_TASK_LABEL[task.type], language)}</span>
            <h3>{pick(task.prompt, language)}</h3>
            {evidence ? (
              <>
                {!checked && <p className="md-hint">{t('tapClause')}</p>}
                {!checked && <button type="button" className="br-btn br-btn--gold" disabled={!tapped.length} onClick={confirmEvidence}>{t('confirm')}</button>}
              </>
            ) : (
              <div className="md-options">
                {task.options.map((option, index) => {
                  const state = checked ? (index === task.answer ? 'is-correct' : index === picked ? 'is-wrong' : 'is-faded') : '';
                  return (
                    <button type="button" key={index} className={`br-option ${state}`} disabled={Boolean(checked)} onClick={() => choose(index)}>
                      <span className="br-letter">{'ABCD'[index]}</span>
                      <span className="br-option-text">{pick(option, language)}</span>
                      {checked && index === task.answer && <span className="br-mark"><Check size={16} /></span>}
                      {checked && index === picked && index !== task.answer && <span className="br-mark"><X size={16} /></span>}
                    </button>
                  );
                })}
              </div>
            )}
            {checked && (
              <Motion.div className={`md-verdict ${checked.correct ? 'is-right' : 'is-wrong'}`} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
                <strong>{checked.correct ? t('correct') : t('wrong')}</strong>
                {evidence && !checked.correct && <span>{t('answerWas')}</span>}
              </Motion.div>
            )}
          </Motion.section>
        </AnimatePresence>
      </div>

      {checked && (
        <footer className="md-foot">
          <button type="button" className="br-btn br-btn--gold br-btn--wide" onClick={advance}>
            {lastTask && lastSource ? t('finish') : lastTask ? t('nextSource') : t('next')} <ChevronRight size={16} />
          </button>
        </footer>
      )}
    </div>
  );
}
