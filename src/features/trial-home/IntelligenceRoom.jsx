import React, { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MotionConfig, motion as Motion } from 'framer-motion';
import { BarChart3, CalendarDays, ChevronLeft, ChevronRight, Grid3x3 } from 'lucide-react';
import {
  CATEGORY_NAMES,
  DBQ_QUESTIONS,
  ESSAY_QUESTIONS,
  buildTrendGrids,
  categoryMatrix,
  countTopics,
  getCategory
} from '../../dseTrendModel.js';
import RoomShell from './RoomShell.jsx';
import { PageArrows } from './gameControls.jsx';
import { useElementSize } from './gameHooks.js';
import { pageSlice } from './layoutFit.js';
import useArchiveData from './useArchiveData.js';
import useCampaign from './useCampaign.js';
import './trial-home.css';
import './briefing.css';
import './rooms.css';

const CATEGORY_STYLE = {
  'First World War': { color: '#d9644a', zh: '第一次世界大戰' },
  'Second World War': { color: '#e39b3a', zh: '第二次世界大戰' },
  'Cold War': { color: '#5d9be0', zh: '冷戰' },
  China: { color: '#e3c64a', zh: '中國' },
  'Hong Kong': { color: '#b27ae0', zh: '香港' },
  Japan: { color: '#e07aa8', zh: '日本' },
  'Intl. Cooperation': { color: '#4ac2b0', zh: '國際合作' }
};

const TEXT = {
  title: ['Intelligence Reports', '情報報告'],
  kicker: ['Radar room · DSE trends', '雷達室 · DSE 趨勢'],
  freq: ['Frequency', '頻率'],
  year: ['By year', '按年份'],
  heat: ['Heat map', '熱圖'],
  p1: ['Paper 1 · DBQ', '卷一 · 資料題'],
  p2: ['Paper 2 · Essay', '卷二 · 論述題'],
  freqNote: ['Questions involving each topic across {n} years on record.', '紀錄中 {n} 個年份內，涉及各課題的題目數目。'],
  heatNote: ['Lit cells: the topic appeared in that question that year.', '亮起的格子：該年該題涉及此課題。'],
  none: ['—', '—'],
  noData: ['No DSE records are available to this account yet.', '此帳戶暫時沒有可用的 DSE 紀錄。'],
  partial: ['Only questions available to your account are counted.', '只計算你的帳戶可存取的題目。'],
  classic: ['Full table (classic view)', '完整表格（傳統版）'],
  loading: ['Scanning the airwaves…', '正在掃描電波…'],
  retry: ['Retry', '重試'],
  signIn: ['Sign in to view intelligence reports.', '請先登入以查看情報報告。'],
  prevYear: ['Earlier year', '較早年份'],
  nextYear: ['Later year', '較後年份'],
  prevTopic: ['Previous topic', '上一課題'],
  nextTopic: ['Next topic', '下一課題'],
  hits: ['{n} hits', '{n} 次']
};

function categoryLabel(category, language) {
  return language === 'zh' ? CATEGORY_STYLE[category]?.zh || category : category;
}

function TopicChip({ topic, language }) {
  const category = getCategory(topic);
  const color = CATEGORY_STYLE[category]?.color || '#9aa38a';
  return (
    <span className="ir-chip" style={{ '--chip': color }}>
      {category && language === 'zh' && topic.toLowerCase().includes(category.toLowerCase()) ? categoryLabel(category, language) : topic}
    </span>
  );
}

function FrequencyView({ grid, years, language, t }) {
  const counts = countTopics(grid);
  const max = Math.max(1, ...Object.values(counts));
  return (
    <div className="ir-panel ir-freq">
      <p className="ir-note">{t('freqNote', { n: years.length })}</p>
      <ul className="ir-bars">
        {CATEGORY_NAMES.map((category, index) => (
          <li key={category}>
            <span className="ir-bar-label">{categoryLabel(category, language)}</span>
            <span className="ir-bar-track">
              <Motion.span
                className="ir-bar-fill"
                style={{ '--bar': CATEGORY_STYLE[category].color }}
                initial={{ width: 0 }}
                animate={{ width: `${(counts[category] / max) * 100}%` }}
                transition={{ delay: index * 0.06, duration: 0.6 }}
              />
            </span>
            <strong>{counts[category]}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

function YearView({ grid, years, questions, language, t, yearIndex, setYearIndex }) {
  const year = years[yearIndex];
  return (
    <div className="ir-panel ir-year">
      <div className="ir-dial">
        <button type="button" disabled={yearIndex === 0} onClick={() => setYearIndex(yearIndex - 1)} aria-label={t('prevYear')}>
          <ChevronLeft size={20} />
        </button>
        <strong>{year}</strong>
        <button type="button" disabled={yearIndex === years.length - 1} onClick={() => setYearIndex(yearIndex + 1)} aria-label={t('nextYear')}>
          <ChevronRight size={20} />
        </button>
      </div>
      <ul className="ir-questions" style={{ gridTemplateRows: `repeat(${questions.length}, minmax(0, 1fr))` }}>
        {questions.map(question => {
          const topics = grid[year]?.[question] || [];
          return (
            <li key={question}>
              <span className="ir-qnum">{question}</span>
              <span className="ir-chips">
                {topics.length ? topics.map(topic => <TopicChip key={topic} topic={topic} language={language} />) : <em>{t('none')}</em>}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function HeatView({ grid, years, questions, language, t, categoryIndex, setCategoryIndex }) {
  const category = CATEGORY_NAMES[categoryIndex];
  const color = CATEGORY_STYLE[category].color;
  const rows = useMemo(() => categoryMatrix(grid, years, questions, category), [grid, years, questions, category]);
  const total = rows.reduce((sum, row) => sum + row.cells.filter(Boolean).length, 0);
  const areaRef = useRef(null);
  const { height } = useElementSize(areaRef);
  const perPage = Math.max(3, Math.floor((height - 28) / 30));
  const [page, setPage] = useState({ key: '', index: 0 });
  const pageKey = `${category}|${questions.length}|${perPage}`;
  // Newest years first so the most recent papers are on the first page.
  const slice = pageSlice([...rows].reverse(), page.key === pageKey ? page.index : 0, perPage);

  const step = delta => setCategoryIndex((categoryIndex + delta + CATEGORY_NAMES.length) % CATEGORY_NAMES.length);

  return (
    <div className="ir-panel ir-heat" style={{ '--heat': color }}>
      <div className="ir-dial">
        <button type="button" onClick={() => step(-1)} aria-label={t('prevTopic')}><ChevronLeft size={20} /></button>
        <strong>{categoryLabel(category, language)}<em>{t('hits', { n: total })}</em></strong>
        <button type="button" onClick={() => step(1)} aria-label={t('nextTopic')}><ChevronRight size={20} /></button>
      </div>
      <div className="ir-heat-area" ref={areaRef}>
        <table className="ir-heat-table">
          <thead>
            <tr>
              <th />
              {questions.map(question => <th key={question}>{question}</th>)}
            </tr>
          </thead>
          <tbody>
            {slice.items.map(row => (
              <tr key={row.year}>
                <th>{row.year}</th>
                {row.cells.map((on, index) => (
                  <td key={questions[index]}>
                    <span className={on ? 'is-on' : ''} aria-label={on ? `${row.year} ${questions[index]}` : undefined} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <PageArrows current={slice.current} last={slice.last} onChange={index => setPage({ key: pageKey, index })} language={language} />
      <p className="ir-note">{t('heatNote')}</p>
    </div>
  );
}

export default function IntelligenceRoom() {
  const campaign = useCampaign();
  const { language } = campaign;
  const t = (key, vars = {}) => TEXT[key][language === 'zh' ? 1 : 0].replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
  const navigate = useNavigate();
  const data = useArchiveData();
  const [tab, setTab] = useState('freq');
  const [paper, setPaper] = useState('p1');
  const [yearChoice, setYearChoice] = useState(null);
  const [categoryIndex, setCategoryIndex] = useState(0);

  const { years, dbq, essay } = useMemo(() => buildTrendGrids(data.archives), [data.archives]);
  const grid = paper === 'p1' ? dbq : essay;
  const questions = paper === 'p1' ? DBQ_QUESTIONS : ESSAY_QUESTIONS;
  const yearIndex = yearChoice === null ? years.length - 1 : Math.min(yearChoice, years.length - 1);

  const renderBody = () => {
    if (data.signedOut) return <p className="br-empty">{t('signIn')}</p>;
    if (data.loading) return <p className="br-empty">{t('loading')}</p>;
    if (data.error) {
      return (
        <div className="br-empty">
          <p>{data.error}</p>
          <button type="button" className="br-btn" onClick={data.retry}>{t('retry')}</button>
        </div>
      );
    }
    if (!years.length) return <p className="br-empty">{t('noData')}</p>;

    return (
      <div className="ir-screen">
        <div className="th-segment ir-paper" role="radiogroup">
          {['p1', 'p2'].map(id => (
            <button type="button" key={id} role="radio" aria-checked={paper === id} className={paper === id ? 'is-active' : ''} onClick={() => setPaper(id)}>
              {t(id)}
            </button>
          ))}
        </div>

        {tab === 'freq' && <FrequencyView grid={grid} years={years} language={language} t={t} />}
        {tab === 'year' && (
          <YearView grid={grid} years={years} questions={questions} language={language} t={t} yearIndex={yearIndex} setYearIndex={setYearChoice} />
        )}
        {tab === 'heat' && (
          <HeatView grid={grid} years={years} questions={questions} language={language} t={t} categoryIndex={categoryIndex} setCategoryIndex={setCategoryIndex} />
        )}

        <div className="gs-fit-foot">
          <span className="gs-foot-note">{t('partial')}</span>
          <button type="button" className="br-link" onClick={() => navigate('/trend')}>{t('classic')}</button>
        </div>
      </div>
    );
  };

  return (
    <MotionConfig reducedMotion="user">
      <RoomShell
        campaign={campaign}
        background="radar-room.webp"
        className="ir-root"
        kicker={t('kicker')}
        title={t('title')}
        tab={tab}
        onTab={setTab}
        tabs={[
          { id: 'freq', icon: <BarChart3 size={14} />, label: t('freq') },
          { id: 'year', icon: <CalendarDays size={14} />, label: t('year') },
          { id: 'heat', icon: <Grid3x3 size={14} />, label: t('heat') }
        ]}
      >
        {renderBody()}
      </RoomShell>
    </MotionConfig>
  );
}
