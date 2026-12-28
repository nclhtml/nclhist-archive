import React, { useState } from 'react';
import { motion as Motion } from 'framer-motion';
import { ArrowDown, Check, ChevronRight, LogOut, RotateCcw } from 'lucide-react';
import { CHAINS, FACTOR_TYPES, ROLES } from './chains.js';
import './modes.css';

const pick = (value, language) => (language === 'zh' ? value.zh : value.en);

const TEXT = {
  kicker: ['Cause & Consequence', '因果鏈'],
  step1: ['Step 1 · Build the chain: tap a card, then tap its slot.', '第一步・建立因果鏈：先點卡片，再點位置。'],
  step2: ['Step 2 · What type of factor is each link?', '第二步・每一環屬於哪類因素？'],
  check: ['Check chain', '檢查因果鏈'],
  checkTypes: ['Check factor types', '檢查因素類型'],
  next: ['Next chain', '下一條因果鏈'],
  finish: ['Finish', '完成'],
  clear: ['Clear', '清除'],
  chainRight: ['Chain correct!', '因果鏈正確！'],
  chainWrong: ['Not in the right order — the correct chain is shown.', '次序不對──已顯示正確因果鏈。'],
  exit: ['Leave', '離開'],
  progress: ['Chain {a}/{b}', '第 {a}/{b} 條'],
  empty: ['Tap a card above', '點選上方卡片']
};

// Build cause → event → consequence chains, then classify each factor.
export default function CauseMode({ topic, language, sfx, onFinish, onExit, count = 2 }) {
  const zh = language === 'zh';
  const t = (key, vars = {}) => TEXT[key][zh ? 1 : 0].replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
  const [deck] = useState(() => {
    const pool = CHAINS.filter(chain => !topic || chain.topic === topic);
    return [...pool].sort(() => Math.random() - 0.5).slice(0, Math.max(1, Math.min(count, pool.length)));
  });
  const [index, setIndex] = useState(0);
  const chain = deck[index];
  const [hand] = useState(() => deck.map(item => [
    ...item.cards.map((card, i) => ({ key: `c${i}`, text: card.text, slot: i })),
    ...item.distractors.map((text, i) => ({ key: `d${i}`, text, slot: null }))
  ].sort(() => Math.random() - 0.5)));
  const [slots, setSlots] = useState([null, null, null]);
  const [selected, setSelected] = useState(null);
  const [chainResult, setChainResult] = useState(null);
  const [types, setTypes] = useState([null, null, null]);
  const [typeResult, setTypeResult] = useState(null);
  const [answers, setAnswers] = useState([]);

  const cards = hand[index];
  const placedKeys = slots.filter(Boolean);
  const done = typeResult !== null;

  const place = slot => {
    if (chainResult || !selected) return;
    sfx('tap');
    setSlots(current => current.map((key, i) => (i === slot ? selected : key === selected ? null : key)));
    setSelected(null);
  };

  const checkChain = () => {
    const correct = slots.every((key, i) => cards.find(card => card.key === key)?.slot === i);
    setChainResult(correct);
    setAnswers(list => [...list, { topic: chain.topic, correct, combo: correct ? 1 : 0 }]);
    sfx(correct ? 'correct' : 'wrong');
  };

  const checkTypes = () => {
    const results = chain.cards.map((card, i) => types[i] === card.type || (card.alt || []).includes(types[i]));
    setTypeResult(results);
    setAnswers(list => [...list, ...results.map(correct => ({ topic: chain.topic, correct, combo: 0 }))]);
    sfx(results.every(Boolean) ? 'correct' : 'wrong');
  };

  const advance = () => {
    if (index + 1 < deck.length) {
      setIndex(index + 1);
      setSlots([null, null, null]);
      setSelected(null);
      setChainResult(null);
      setTypes([null, null, null]);
      setTypeResult(null);
      return;
    }
    const all = answers;
    onFinish({ mode: 'cause', topic: topic || null, correct: all.filter(a => a.correct).length, total: all.length, answers: all });
  };

  const textOf = key => cards.find(card => card.key === key)?.text;

  return (
    <div className="md-root">
      <header className="md-bar">
        <button type="button" className="br-icon" onClick={onExit} aria-label={t('exit')}><LogOut size={16} /></button>
        <div>
          <span className="br-kicker">{t('kicker')}</span>
          <strong>{pick(chain.title, language)} · {t('progress', { a: index + 1, b: deck.length })}</strong>
        </div>
        <span className="md-score"><Check size={13} /> {answers.filter(a => a.correct).length}</span>
      </header>

      <div className="md-scroll">
        {chainResult === null && (
          <>
            <p className="md-hint">{t('step1')}</p>
            <div className="md-hand">
              {cards.map(card => {
                const used = placedKeys.includes(card.key);
                return (
                  <Motion.button type="button" key={card.key} layout
                    className={`md-card ${selected === card.key ? 'is-selected' : ''} ${used ? 'is-used' : ''}`}
                    onClick={() => { sfx('tap'); setSelected(selected === card.key ? null : card.key); }}>
                    {pick(card.text, language)}
                  </Motion.button>
                );
              })}
            </div>
          </>
        )}

        <ol className="md-chain">
          {ROLES.map((role, i) => {
            const key = chainResult === false ? cards.find(card => card.slot === i)?.key : slots[i];
            const correctSlot = chainResult !== null && cards.find(card => card.key === slots[i])?.slot === i;
            return (
              <li key={role.id}>
                <button type="button" className={`md-slot ${key ? 'is-filled' : ''} ${chainResult !== null ? (correctSlot ? 'is-right' : 'is-fixed') : ''} ${selected ? 'is-target' : ''}`} onClick={() => place(i)} disabled={chainResult !== null}>
                  <span className="md-role">{pick(role, language)}</span>
                  <span className="md-slot-text">{key ? pick(textOf(key), language) : t('empty')}</span>
                </button>
                {chainResult !== null && (
                  <div className="md-types">
                    {FACTOR_TYPES.map(type => {
                      const chosen = types[i] === type.id;
                      const result = typeResult?.[i];
                      const correctType = chain.cards[i].type === type.id || (chain.cards[i].alt || []).includes(type.id);
                      const cls = typeResult ? (chosen ? (result ? 'is-right' : 'is-wrong') : correctType && !result ? 'is-answer' : '') : chosen ? 'is-on' : '';
                      return (
                        <button type="button" key={type.id} className={`md-type ${cls}`} disabled={done}
                          onClick={() => { sfx('tap'); setTypes(list => list.map((v, j) => (j === i ? type.id : v))); }}>
                          {pick(type, language)}
                        </button>
                      );
                    })}
                  </div>
                )}
                {i < 2 && <ArrowDown className="md-arrow" size={18} />}
              </li>
            );
          })}
        </ol>

        {chainResult !== null && (
          <Motion.div className={`md-verdict ${chainResult ? 'is-right' : 'is-wrong'}`} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
            <strong>{chainResult ? t('chainRight') : t('chainWrong')}</strong>
            {!done && <span>{t('step2')}</span>}
          </Motion.div>
        )}
      </div>

      <footer className="md-foot">
        {chainResult === null ? (
          <>
            <button type="button" className="br-btn br-btn--ghost" onClick={() => setSlots([null, null, null])}><RotateCcw size={14} /> {t('clear')}</button>
            <button type="button" className="br-btn br-btn--gold" disabled={slots.some(key => !key)} onClick={checkChain}>{t('check')}</button>
          </>
        ) : !done ? (
          <button type="button" className="br-btn br-btn--gold br-btn--wide" disabled={types.some(type => !type)} onClick={checkTypes}>{t('checkTypes')}</button>
        ) : (
          <button type="button" className="br-btn br-btn--gold br-btn--wide" onClick={advance}>
            {index + 1 < deck.length ? t('next') : t('finish')} <ChevronRight size={16} />
          </button>
        )}
      </footer>
    </div>
  );
}
