import React, { useState } from 'react';
import { AnimatePresence, MotionConfig, motion as Motion } from 'framer-motion';
import { BarChart2, BookOpen, ExternalLink, FileText, ListChecks, Loader2, Search, Star, X } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import StudentDashboard from '../../StudentDashboard.jsx';
import RecordChecklist from './RecordChecklist.jsx';
import { formatAssessmentMark } from '../../assessmentScoring.js';
import { isPaperGroup } from '../../topicPercentile.js';
import RoomShell from './RoomShell.jsx';
import { FitGrid, PageArrows } from './gameControls.jsx';
import { pageSlice } from './layoutFit.js';
import useCampaign from './useCampaign.js';
import './trial-home.css';
import './briefing.css';
import './rooms.css';
import LoadingBar from './LoadingBar.jsx';

const CATEGORIES = ['Assignments', 'Quizzes', 'Uniform Test', 'Exam'];

const shorten = text => (String(text).length > 14 ? `${String(text).slice(0, 13)}…` : String(text));

function ChartTip({ active, payload, metric, t }) {
  const point = active ? payload?.[0]?.payload : null;
  const value = point?.[metric];
  if (value === null || value === undefined) return null;
  return (
    <div className="sr-tip">
      <strong>{point.name}</strong>
      <span>{[t(point.category), point.term].filter(Boolean).join(' · ')}</span>
      <em>{metric === 'percentage' ? `${formatAssessmentMark(value)}%` : `P${formatAssessmentMark(value)}`}</em>
    </div>
  );
}

function Overview({ data }) {
  const { t, summaryCards, graphData, graphMetric, setGraphMetric, graphCategories, setGraphCategories, isAdmin, comparisonText } = data;
  const names = new Map(graphData.map(point => [point.assessmentId, point.name]));
  const percentile = graphMetric === 'percentile';

  return (
    <div className="sr-overview">
      <div className="sr-tags">
        {summaryCards.map(card => (
          <button
            type="button"
            key={card.label}
            className="sr-tag"
            onClick={card.onClick}
            disabled={!card.onClick}
          >
            <span className="sr-tag-hole" aria-hidden="true" />
            <span className="sr-tag-label">{card.label}</span>
            <strong>{card.value}</strong>
            {card.detail && <em>{card.detail}</em>}
          </button>
        ))}
      </div>

      <section className="sr-chart">
        <div className="sr-chart-controls">
          {!isAdmin && (
            <div className="th-segment">
              {[['percentage', t('Score (%)')], ['percentile', t('Percentile')]].map(([value, label]) => (
                <button type="button" key={value} className={graphMetric === value ? 'is-active' : ''} onClick={() => setGraphMetric(value)}>
                  {label}
                </button>
              ))}
            </div>
          )}
          <div className="sr-chips">
            {CATEGORIES.map(category => {
              const on = graphCategories.includes(category);
              return (
                <button
                  type="button"
                  key={category}
                  aria-pressed={on}
                  className={on ? 'is-on' : ''}
                  onClick={() => setGraphCategories(on ? graphCategories.filter(c => c !== category) : [...graphCategories, category])}
                >
                  {t(category)}
                </button>
              );
            })}
          </div>
        </div>
        {percentile && !isAdmin && <p className="sr-note">{comparisonText}</p>}
        <div className="sr-chart-area">
          {graphData.length === 0 ? (
            <p className="sr-empty">{t('No data available for the selected categories.')}</p>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={graphData} margin={{ top: 10, right: 12, bottom: 4, left: -8 }}>
                <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="rgba(42,29,14,0.18)" />
                <XAxis
                  dataKey="assessmentId"
                  type="category"
                  allowDuplicatedCategory={false}
                  tickFormatter={id => shorten(names.get(id) || '')}
                  tick={{ fontSize: 10, fill: '#5a4423' }}
                  angle={-30}
                  textAnchor="end"
                  height={54}
                  interval="preserveStartEnd"
                  minTickGap={8}
                />
                <YAxis domain={[0, 100]} width={40} tick={{ fontSize: 11, fill: '#5a4423' }} tickFormatter={v => `${v}${percentile ? '' : '%'}`} />
                {percentile && <ReferenceLine y={50} stroke="#8a2424" strokeDasharray="6 4" />}
                <Tooltip filterNull content={<ChartTip metric={graphMetric} t={t} />} />
                <Line
                  type="linear"
                  dataKey={graphMetric}
                  stroke="#8a2424"
                  strokeWidth={3}
                  connectNulls={false}
                  isAnimationActive={false}
                  dot={{ r: 4, fill: '#ffcf40', strokeWidth: 2, stroke: '#8a2424' }}
                  activeDot={{ r: 6, fill: '#8a2424' }}
                />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>
    </div>
  );
}

const LEVELS = [
  { from: 75, label: 'Well above the middle', color: '#2f9e57' },
  { from: 55, label: 'Above the middle', color: '#3aa89a' },
  { from: 45, label: 'Around the middle', color: '#4f86c6' },
  { from: 25, label: 'Below the middle', color: '#d9962b' },
  { from: -Infinity, label: 'Well below the middle', color: '#c0392b' }
];

function Topics({ data, onRecommend }) {
  const { t, topicStats, isAdmin, comparisonText, catalogueLoading, language } = data;
  const topics = topicStats.filter(stat => !isPaperGroup(stat.topic));
  const papers = topicStats.filter(stat => isPaperGroup(stat.topic)).sort((a, b) => a.topic.localeCompare(b.topic));
  const rows = [...topics.map((stat, index) => ({ stat, index })), ...papers.map(stat => ({ stat, paper: true }))];

  return (
    <div className="sr-topics">
      <div className="sr-topics-head">
        <p className="sr-note">{isAdmin ? t('Class average score in each topic.') : comparisonText}</p>
        {!isAdmin && topicStats.length > 0 && (
          <button type="button" className="br-btn br-btn--gold" disabled={catalogueLoading} onClick={onRecommend}>
            {catalogueLoading ? <Loader2 size={16} className="sr-spin" /> : <Star size={16} />}
            {t('Get Recommendations')}
          </button>
        )}
      </div>
      <FitGrid
        items={rows}
        resetKey="topics"
        language={language}
        options={{ minWidth: 280, rowHeight: 58, gap: 8, maxCols: 2 }}
        empty={<p className="sr-empty">{t('No topic results yet. They appear once marked work is linked to a topic.')}</p>}
        renderItem={({ stat, index, paper }) => {
          const level = isAdmin ? { color: '#4f86c6', label: '' } : LEVELS.find(entry => stat.value >= entry.from);
          const tag = paper ? null
            : topics.length > 1 && index === 0 ? t('Strongest')
              : topics.length > 1 && index === topics.length - 1 ? t('Weakest') : null;
          return (
            <div key={stat.topic} className={`sr-topic ${paper ? 'is-paper' : ''}`}>
              <div className="sr-topic-row">
                <strong>{t(stat.topic)}{tag && <em className={index === 0 ? 'is-best' : 'is-worst'}>{tag}</em>}</strong>
                <span style={{ color: level.color }}>{isAdmin ? `${stat.value.toFixed(1)}%` : stat.value.toFixed(0)}</span>
              </div>
              <div className="sr-gauge">
                <span style={{ width: `${Math.min(100, Math.max(0, stat.value))}%`, background: level.color }} />
                {!isAdmin && <i aria-hidden="true" />}
              </div>
              <div className="sr-topic-meta">
                <span>{level.label ? t(level.label) : ''}</span>
                <span>{t('Works counted')}: {stat.count}</span>
              </div>
            </div>
          );
        }}
      />
    </div>
  );
}

function Work({ data }) {
  const { t, workList, work } = data;
  const list = workList.visibleItems;

  return (
    <div className="sr-work">
      <div className="sr-work-tools">
        <label className="sr-search">
          <Search size={14} aria-hidden="true" />
          <input
            type="search"
            value={workList.search}
            onChange={event => workList.setSearch(event.target.value)}
            placeholder={t('Search work...')}
            aria-label={t('Search work...')}
          />
        </label>
        <div className="th-segment">
          {[['all', t('All')], ['marked', t('Marked')], ['none', t('No mark')]].map(([id, label]) => (
            <button type="button" key={id} className={workList.filter === id ? 'is-active' : ''} onClick={() => workList.setFilter(id)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="sr-work-meta">
        <span role="status">{list.length} / {workList.total} {t('items')}</span>
        {!data.isAdmin && (
          <span className="sr-work-bulk">
            <button type="button" onClick={workList.markAllDone}>{t('Mark All as Done')}</button>
            <button type="button" onClick={workList.clearAllDone}>{t('Clear All')}</button>
          </span>
        )}
      </div>

      {list.length === 0 ? (
        <p className="sr-empty">{workList.total === 0 ? t('No assignments or quizzes found.') : t('No work matches your search or filter.')}</p>
      ) : (
        <ol className="sr-ledger">
          {list.map((item, index) => {
            const access = work.access(item);
            const style = work.categoryStyle(item.category);
            const small = work.smallWording(item);
            const newTerm = index === 0 || list[index - 1].term !== item.term;
            const termCount = newTerm ? list.filter(other => other.term === item.term).length : 0;
            return (
              <React.Fragment key={item.id}>
                {newTerm && (
                  <li className="sr-term">
                    <strong>{item.term || t('Unassigned')}</strong>
                    <span>{termCount} {t('items')}</span>
                  </li>
                )}
                <li className="sr-entry">
                  <span className="sr-entry-no">{workList.numberOf(item)}</span>
                  <div className="sr-entry-main">
                    <div className="sr-entry-top">
                      <span className={`sr-cat ${style.badge}`}>{t(item.category)}</span>
                      {item.date && <em>{work.date(item.date)}</em>}
                    </div>
                    <strong className="sr-entry-name">{item.name}</strong>
                    {small && <span className="sr-entry-small">{small}</span>}
                    <div className="sr-entry-set">{work.questionSet(item, access)}</div>
                  </div>
                  <div className="sr-entry-mark">{work.mark(item, access)}</div>
                </li>
              </React.Fragment>
            );
          })}
        </ol>
      )}
    </div>
  );
}

function Recommendations({ data, onClose }) {
  const { t, recommendedQuestions, language } = data;
  const [page, setPage] = useState(0);
  const slice = pageSlice(recommendedQuestions, page, 4);
  return (
    <Motion.div className="br-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <Motion.section className="br-dossier" role="dialog" aria-modal="true" initial={{ y: 40 }} animate={{ y: 0 }} onClick={event => event.stopPropagation()}>
        <button type="button" className="br-icon br-dossier-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
        <span className="br-kicker">{t('Recommended Questions')}</span>
        {slice.items.length === 0 ? (
          <p>{t('No recommendations available at the moment.')}</p>
        ) : (
          <ul className="sr-recs">
            {slice.items.map(req => {
              const id = req.child ? `${req.parent.id}_${req.child.id}` : req.parent.id;
              return (
                <li key={id}>
                  <div>
                    <strong>{req.parent.title} {req.child ? `Q${req.child.label}` : ''}</strong>
                    <span>★ {req.rating} · {req.groups.join(', ')}{req.isReattempt ? ` · ${t('Reattempt')}` : ''}</span>
                  </div>
                  <a href={`/?search=${encodeURIComponent(req.parent.title)}&viewId=${id}`} target="_blank" rel="noreferrer" aria-label={t('View')}>
                    <ExternalLink size={16} />
                  </a>
                </li>
              );
            })}
          </ul>
        )}
        <PageArrows current={slice.current} last={slice.last} onChange={setPage} language={language} />
      </Motion.section>
    </Motion.div>
  );
}

function ServiceRecordView({ data, tab }) {
  const { t } = data;

  if (data.status === 'loading') return <LoadingBar label={t('Loading...')} />;
  if (data.status !== 'ready') {
    const message = {
      loading: t('Loading...'),
      signedOut: 'Sign in with an account that has been granted website access.',
      noClass: 'No class is linked to this account yet. Please ask your teacher.',
      error: data.error || 'The service record could not be loaded.'
    }[data.status];
    return <p className="br-empty">{message}</p>;
  }

  return (
    <div className="sr-screen">
      {data.classes.length > 1 && (
        <label className="sr-class">
          <span>{t('Class')}</span>
          <select value={data.selectedClass} onChange={event => data.setSelectedClass(event.target.value)}>
            {data.classes.map(name => <option key={name} value={name}>{String(name).replace(/\u200B/g, '')}</option>)}
          </select>
        </label>
      )}
      {!data.isAdmin && !data.currentStudentId && (
        <p className="br-banner">{t('Your account is not linked to a student record in this class, so your marks cannot be shown. Please ask your teacher.')}</p>
      )}

      {tab === 'overview' && <Overview data={data} />}
      {tab === 'topics' && <Topics data={data} onRecommend={data.handleRecommend} />}
      {tab === 'dse' && (data.isAdmin || data.currentStudentId) && (
        <div className="sr-dse">
          <RecordChecklist {...data.dse} />
        </div>
      )}
      {tab === 'work' && <Work data={data} />}

      <AnimatePresence>
        {data.showRecommendations && <Recommendations data={data} onClose={() => data.setShowRecommendations(false)} />}
      </AnimatePresence>
    </div>
  );
}

export default function ServiceRecordRoom() {
  const campaign = useCampaign();
  const { language } = campaign;
  const zh = language === 'zh';
  const [tab, setTab] = useState('overview');

  return (
    <MotionConfig reducedMotion="user">
      <RoomShell
        campaign={campaign}
        background="mission-desk.webp"
        className="sr-root"
        kicker={zh ? '軍官書桌' : 'Officer’s desk'}
        title={zh ? '服役紀錄' : 'Service Record'}
        hideHud
        tab={tab}
        onTab={setTab}
        tabs={[
          { id: 'overview', icon: <BarChart2 size={14} />, label: zh ? '總覽' : 'Overview' },
          { id: 'topics', icon: <BookOpen size={14} />, label: zh ? '課題' : 'Topics' },
          { id: 'dse', icon: <ListChecks size={14} />, label: zh ? 'DSE' : 'DSE' },
          { id: 'work', icon: <FileText size={14} />, label: zh ? '功課' : 'Work' }
        ]}
      >
        <StudentDashboard renderGame={data => <ServiceRecordView data={data} tab={tab} />} />
      </RoomShell>
    </MotionConfig>
  );
}
