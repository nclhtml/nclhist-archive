import React, { useState } from 'react';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import { Check, Gift, Lock, Play, RotateCcw, Siren, SkipForward, X } from 'lucide-react';
import { CAMPAIGN_TOPICS, topicLabel, translate } from './i18n.js';
import { pageSlice } from './layoutFit.js';
import { PageArrows, RoomTabs } from './gameControls.jsx';
import { describeOrder, formatCountdown } from './weeklyOrders.js';

const ASSET = `${import.meta.env.BASE_URL}assets/trial-home/`;

const RARITY_COLOR = {
  common: '#c9c2a8',
  rare: '#4fa3ff',
  epic: '#c77dff',
  legendary: '#ffcf40'
};

export function UrgentOrderCard({ order, language, now, onDeploy, compact = false }) {
  const tr = (key, vars) => translate(language, key, vars);
  const topics = order.topics.map(id => topicLabel(id, language)).join(' · ');

  return (
    <li className={`th-order th-order--assigned ${order.urgent ? 'is-urgent' : ''}`}>
      <div className="th-order-stamp th-order-stamp--urgent">
        <Siren size={18} />
      </div>
      <div className="th-order-body">
        <span className="th-urgent-stamp">{order.urgent ? tr('urgentStamp') : tr('assignedStamp')}</span>
        <p className="th-order-title">{order.title}</p>
        {!compact && topics && <p className="th-order-topics">{topics}</p>}
        <div className="th-pips" aria-label={`${order.done}/${order.target}`}>
          {Array.from({ length: Math.min(order.target, 10) }, (_, i) => (
            <span key={i} className={i < order.done ? 'is-on' : ''} />
          ))}
          <em>{order.done}/{order.target}</em>
        </div>
        <p className={`th-order-due ${order.overdue ? 'is-overdue' : ''}`}>
          {order.overdue
            ? tr('overdueNote')
            : tr('dueIn', { time: formatCountdown(order.dueAt - now, language) })}
        </p>
      </div>
      <div className="th-order-side">
        <button type="button" className="th-btn th-btn--small th-btn--danger" onClick={onDeploy}>
          {tr('deployNow')}
        </button>
      </div>
    </li>
  );
}

function OrderCard({ order, progress, language, onDeploy, index }) {
  const done = progress >= order.target;
  const topic = CAMPAIGN_TOPICS.find(item => item.id === order.topic);
  const tr = (key, vars) => translate(language, key, vars);

  return (
    <Motion.li
      className={`th-order ${done ? 'is-done' : ''} ${order.featured ? 'is-featured' : ''}`}
      initial={{ opacity: 0, x: -24 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: 0.08 * index }}
    >
      <div className="th-order-stamp" style={{ background: topic?.color || '#6b4f2a' }}>
        {done ? <Check size={20} /> : <span>{index + 1}</span>}
      </div>

      <div className="th-order-body">
        <p className="th-order-title">{describeOrder(order, language)}</p>
        <div className="th-pips" aria-label={`${progress}/${order.target}`}>
          {Array.from({ length: order.target }, (_, i) => (
            <span key={i} className={i < progress ? 'is-on' : ''} />
          ))}
          <em>{Math.min(progress, order.target)}/{order.target}</em>
        </div>
      </div>

      <div className="th-order-side">
        <span className="th-chip th-chip--xp">+{order.xp} XP</span>
        {!done && (
          <button type="button" className="th-btn th-btn--small" onClick={onDeploy}>
            {tr('deploy')}
          </button>
        )}
      </div>
    </Motion.li>
  );
}

function SupplyCrate({ week, language, onOpen, lastReward }) {
  const [opening, setOpening] = useState(false);
  const tr = (key, vars) => translate(language, key, vars);
  const ready = week.completed && !week.crate;
  const reward = lastReward && week.crate ? lastReward : null;

  const open = () => {
    setOpening(true);
    window.setTimeout(() => {
      onOpen();
      setOpening(false);
    }, 900);
  };

  return (
    <div className={`th-crate ${ready ? 'is-ready' : ''} ${week.crate ? 'is-opened' : ''}`}>
      <Motion.img
        src={`${ASSET}crate.webp`}
        alt=""
        className="th-crate-img"
        animate={opening
          ? { rotate: [0, -8, 8, -10, 10, -4, 0], scale: [1, 1.05, 1.1, 1.15, 1.2, 1.3, 1.4] }
          : ready
            ? { y: [0, -6, 0], scale: 1, rotate: 0 }
            : { y: 0, scale: 1, rotate: 0 }}
        transition={opening ? { duration: 0.9 } : ready ? { repeat: Infinity, duration: 1.6 } : { type: 'spring', damping: 10 }}
      />

      <div className="th-crate-text">
        <AnimatePresence mode="wait">
          {reward ? (
            <Motion.p
              key="reward"
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="th-crate-reward"
              style={{ color: RARITY_COLOR[reward.rarity] }}
            >
              {tr('crateReward', {
                rarity: tr(`rarity_${reward.rarity}`),
                intel: reward.intel,
                xp: reward.xp
              })}
            </Motion.p>
          ) : week.crate ? (
            <p key="opened" style={{ color: RARITY_COLOR[week.crate] }}>
              {tr('crateOpened')} · {tr(`rarity_${week.crate}`)}
            </p>
          ) : ready ? (
            <button key="open" type="button" className="th-btn th-btn--gold" onClick={open} disabled={opening}>
              <Gift size={18} /> {tr('claimCrate')}
            </button>
          ) : (
            <p key="locked" className="th-muted"><Lock size={14} /> {tr('crateLocked')}</p>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

export default function WeeklyOrders({
  language,
  orders,
  board,
  week,
  weekInfo,
  now,
  onClose,
  onDeploy,
  onOpenCrate,
  onSimulate,
  onNextWeek,
  onReset,
  lastReward,
  assigned = [],
  onDeployAssigned
}) {
  const tr = (key, vars) => translate(language, key, vars);
  const [simTopic, setSimTopic] = useState(orders[0]?.topic || 'ww2');
  const [simAccuracy, setSimAccuracy] = useState(80);
  const [tab, setTab] = useState(null);
  const [urgentPageIndex, setUrgentPageIndex] = useState(0);
  const done = board.done;
  const activeTab = assigned.length ? (tab || 'urgent') : 'weekly';
  const urgentPage = pageSlice(assigned, urgentPageIndex, 2);

  const topicOptions = [
    ...CAMPAIGN_TOPICS.map(topic => ({ value: topic.id, label: topicLabel(topic.id, language) })),
    { value: 'mixed', label: tr('simMixed') }
  ];

  return (
    <Motion.div
      className="th-overlay"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <Motion.section
        className="th-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={tr('weeklyOrders')}
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', damping: 26, stiffness: 260 }}
        onClick={event => event.stopPropagation()}
      >
        <div className="th-sheet-grip" />
        <header className="th-sheet-head">
          <div>
            <p className="th-kicker">{weekInfo.key} · {tr('resetsIn', { time: formatCountdown(weekInfo.end - now, language) })}</p>
            <h2>{tr('weeklyOrders')}</h2>
            <p className="th-muted">{tr('ordersDone', { done, total: board.total })}</p>
          </div>
          <button type="button" className="th-icon-btn" onClick={onClose} aria-label={tr('close')}>
            <X size={20} />
          </button>
        </header>

        {assigned.length > 0 && (
          <RoomTabs
            label={tr('weeklyOrders')}
            active={activeTab}
            onChange={setTab}
            tabs={[
              { id: 'urgent', icon: <Siren size={14} />, label: tr('urgentOrders'), badge: assigned.length, alert: assigned.some(order => order.urgent) },
              { id: 'weekly', label: tr('weeklyOrders'), badge: `${done}/${board.total}` }
            ]}
          />
        )}

        {activeTab === 'urgent' && (
          <section className="th-urgent" aria-label={tr('urgentOrders')}>
            <p className="th-muted">{tr('urgentNote')}</p>
            <ol className="th-orders">
              {urgentPage.items.map(order => (
                <UrgentOrderCard
                  key={order.id}
                  order={order}
                  language={language}
                  now={now}
                  onDeploy={() => onDeployAssigned(order)}
                />
              ))}
            </ol>
            <PageArrows current={urgentPage.current} last={urgentPage.last} onChange={setUrgentPageIndex} language={language} />
          </section>
        )}

        {activeTab === 'weekly' && (<>
        <ol className="th-orders">
          {orders.map((order, index) => (
            <OrderCard
              key={order.id}
              order={order}
              index={index}
              progress={week.progress[order.id] || 0}
              language={language}
              onDeploy={() => onDeploy(order)}
            />
          ))}
        </ol>
        <p className="th-quest-note">
          {board.exhausted ? tr('questsExhausted') : tr('questRefills', { n: board.refillsLeft })}
        </p>

        <SupplyCrate week={week} language={language} onOpen={onOpenCrate} lastReward={lastReward} />

        <p className="th-hypothesis">{tr('hypothesis')}</p>

        <details className="th-sim">
          <summary>{tr('simConsole')}</summary>
          <div className="th-sim-grid">
            <label>
              <span>{tr('simTopic')}</span>
              <select value={simTopic} onChange={event => setSimTopic(event.target.value)}>
                {topicOptions.map(option => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
            <label>
              <span>{tr('simAccuracy')}: {simAccuracy}%</span>
              <input
                type="range"
                min="0"
                max="100"
                step="10"
                value={simAccuracy}
                onChange={event => setSimAccuracy(Number(event.target.value))}
              />
            </label>
          </div>
          <div className="th-sim-actions">
            <button
              type="button"
              className="th-btn th-btn--small"
              onClick={() => onSimulate(simTopic === 'mixed'
                ? { mixed: true, accuracy: simAccuracy }
                : { topic: simTopic, accuracy: simAccuracy })}
            >
              <Play size={14} /> {tr('simRun')}
            </button>
            <button type="button" className="th-btn th-btn--small th-btn--ghost" onClick={onNextWeek}>
              <SkipForward size={14} /> {tr('simNextWeek')}
            </button>
            <button type="button" className="th-btn th-btn--small th-btn--danger" onClick={onReset}>
              <RotateCcw size={14} /> {tr('simReset')}
            </button>
          </div>
        </details>
        </>)}
      </Motion.section>
    </Motion.div>
  );
}
