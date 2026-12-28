import React from 'react';
import { motion as Motion } from 'framer-motion';
import { ChevronLeft, LayoutDashboard, RotateCcw, Shuffle } from 'lucide-react';
import { localizedTopic } from '../../knowledge-test/quizLanguage.js';
import FrontReport from '../fronts/FrontReport.jsx';
import { CHAINS } from './chains.js';
import { SOURCES } from './sources.js';
import './modes.css';

const INFO = {
  source: {
    title: ['Source Interrogation', '史料審訊'],
    desc: ['Read a real historical source and interrogate it the DSE way: its message, the evidence, its provenance and what you can infer.', '細讀真實歷史資料，以 DSE 方式審問：信息、證據、出處及推論。'],
    unit: ['sources', '份資料']
  },
  cause: {
    title: ['Cause & Consequence', '因果鏈'],
    desc: ['Rebuild how one thing led to another, then decide what kind of factor each link was — the core of "Explain why" essays.', '重組事件的前因後果，再判斷每一環屬於哪類因素──「解釋原因」題的核心。'],
    unit: ['chains', '條因果鏈']
  }
};

export function ModeLauncher({ mode, language, onStart, onBack }) {
  const zh = language === 'zh';
  const info = INFO[mode];
  const content = mode === 'source' ? SOURCES : CHAINS;
  const topics = [...new Set(content.map(item => item.topic))];
  return (
    <div className="md-launch">
      <button type="button" className="br-btn br-btn--ghost" style={{ justifySelf: 'start' }} onClick={onBack}><ChevronLeft size={16} /> {zh ? '返回' : 'Back'}</button>
      <div className="md-launch-head">
        <h3>{info.title[zh ? 1 : 0]}</h3>
        <p>{info.desc[zh ? 1 : 0]}</p>
      </div>
      <div className="md-topics">
        <button type="button" className="md-topic is-mix" onClick={() => onStart(null)}>
          <strong><Shuffle size={12} /> {zh ? '混合' : 'Mixed'}</strong>
          <em>{content.length} {info.unit[zh ? 1 : 0]}</em>
        </button>
        {topics.map(topic => (
          <button type="button" key={topic} className="md-topic" onClick={() => onStart(topic)}>
            <strong>{localizedTopic(topic, language)}</strong>
            <em>{content.filter(item => item.topic === topic).length} {info.unit[zh ? 1 : 0]}</em>
          </button>
        ))}
      </div>
    </div>
  );
}

export function ModeResult({ mode, result, outcome, rewards, language, onAgain, onBoard }) {
  const zh = language === 'zh';
  const pct = result.total ? Math.round(result.correct / result.total * 100) : 0;
  return (
    <Motion.div className="md-result" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
      <span className="br-kicker">{INFO[mode].title[zh ? 1 : 0]}</span>
      <h2>{result.correct}/{result.total} · {pct}%</h2>
      {rewards.length > 0 && (
        <div className="br-rewards">
          {rewards.map(reward => <span key={reward} className="br-reward-chip">{reward}</span>)}
        </div>
      )}
      <FrontReport outcome={outcome} language={language} />
      <div className="br-debrief-actions">
        <button type="button" className="br-btn br-btn--gold" onClick={onAgain}><RotateCcw size={16} /> {zh ? '再來一次' : 'Again'}</button>
        <button type="button" className="br-btn" onClick={onBoard}><LayoutDashboard size={16} /> {zh ? '返回作戰板' : 'Back to board'}</button>
      </div>
    </Motion.div>
  );
}
