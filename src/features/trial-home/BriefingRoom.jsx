import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, MotionConfig, motion as Motion } from 'framer-motion';
import { AlertTriangle, Lock, Play, Siren, Sparkles, Target, Trash2, X } from 'lucide-react';
import { useAuth } from '../../main.jsx';
import { accuracy, hkTime, knowledgeApi } from '../knowledge-test/api.js';
import { localizedTopic } from '../knowledge-test/quizLanguage.js';
import { rememberKnowledgeLoginReturn } from '../knowledge-test/loginReturn.js';
import RoomShell from './RoomShell.jsx';
import { FitGrid } from './gameControls.jsx';
import Debrief from './Debrief.jsx';
import MissionRunner from './MissionRunner.jsx';
import Transmitting from './Transmitting.jsx';
import { translateBriefing } from './briefingText.js';
import { topicLabel } from './i18n.js';
import { ESSAY_TOPIC, MIXES, assignedOrders, drillFromAttempt, mixTopics } from './knowledgeLink.js';
import useCampaign from './useCampaign.js';
import useKnowledgeHome from './useKnowledgeHome.js';
import { formatCountdown } from './weeklyOrders.js';
import './trial-home.css';
import './briefing.css';
import './rooms.css';

const sameTopics = (a = [], b = []) => a.length === b.length && [...a].sort().join() === [...b].sort().join();

function missionFor(id, home, language) {
  const mix = MIXES.find(item => item.id === id);
  if (mix) {
    return {
      kind: 'mix', id, topics: mixTopics(mix, home.topics),
      name: language === 'zh' ? mix.zh : mix.en, code: language === 'zh' ? mix.codeZh : mix.codeEn
    };
  }
  const topic = home.topics.find(item => item.id === id);
  if (!topic) return null;
  return { kind: 'topic', id, topics: [id], name: localizedTopic(id, language), ready: topic.ready, essay: id === ESSAY_TOPIC };
}

function attemptName(attempt, language) {
  if (attempt.assignmentId) return attempt.title;
  const topics = attempt.topics || [];
  if (topics.length === 1) return localizedTopic(topics[0], language);
  const mix = MIXES.find(item => sameTopics(item.topics, topics));
  if (mix) return language === 'zh' ? mix.zh : mix.en;
  return language === 'zh' ? '混合任務' : 'Mixed mission';
}

function TopicNote({ topic, stats, language, orderTag, disabled, onSelect, index, fileNo }) {
  const t = (key, vars) => translateBriefing(language, key, vars);
  const runs = stats?.runs || 0;
  const tilt = [-2, 1.5, -1, 2, -1.5, 1][index % 6];
  return (
    <Motion.button
      type="button"
      className={`br-note ${topic.ready ? '' : 'is-locked'}`}
      style={{ '--tilt': `${tilt}deg` }}
      disabled={disabled || !topic.ready}
      onClick={onSelect}
      initial={{ opacity: 0, y: -20, rotate: tilt * 3 }}
      animate={{ opacity: 1, y: 0, rotate: tilt }}
      transition={{ delay: 0.05 * index, type: 'spring', damping: 14 }}
      whileHover={topic.ready ? { y: -4, rotate: 0, scale: 1.03 } : undefined}
      whileTap={topic.ready ? { scale: 0.97 } : undefined}
    >
      <span className="br-pin" aria-hidden="true" />
      {orderTag && <span className="br-note-order"><Target size={11} /> {orderTag}</span>}
      <span className="br-note-file">{fileNo}</span>
      <strong className="br-note-title">{localizedTopic(topic.id, language)}</strong>
      {topic.ready ? (
        <span className="br-note-meta">
          {runs ? (
            <>
              <span>{t('runs', { n: runs })}</span>
              <span className="br-ink-stamp">{accuracy(stats.correct, stats.answered)}</span>
            </>
          ) : <span className="br-note-new">{t('newTopic')}</span>}
        </span>
      ) : (
        <span className="br-note-meta br-note-locked"><Lock size={12} /> {t('locked')}</span>
      )}
    </Motion.button>
  );
}

function Dossier({ mission, home, language, busy, readOnly, onBegin, onClose }) {
  const t = (key, vars) => translateBriefing(language, key, vars);
  const admin = home.actor.admin;
  return (
    <Motion.div className="br-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <Motion.section
        className={`br-dossier ${mission.kind === 'assignment' && mission.urgent ? 'is-urgent' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={t('dossier')}
        initial={{ y: 60, rotate: -3, opacity: 0 }}
        animate={{ y: 0, rotate: 0, opacity: 1 }}
        exit={{ y: 40, opacity: 0 }}
        transition={{ type: 'spring', damping: 18 }}
        onClick={event => event.stopPropagation()}
      >
        <button type="button" className="br-icon br-dossier-close" onClick={onClose} aria-label={t('cancel')}>
          <X size={18} />
        </button>
        <span className="br-kicker">{mission.kind === 'assignment' ? (mission.urgent ? t('urgentTitle') : t('assignedTitle')) : t('dossier')}</span>
        <h2>{mission.name}</h2>
        {mission.code && <p className="br-dossier-code">{mission.code}</p>}

        <dl className="br-dossier-facts">
          <dt>{t('topicsInMix')}</dt>
          <dd>{mission.topics.map(id => topicLabel(id, language)).join(' · ')}</dd>
          <dt>{language === 'zh' ? '題目' : 'Format'}</dt>
          <dd>{mission.essay ? t('compositionEssay') : t('composition')}</dd>
          {mission.dueAt && (
            <>
              <dt>{t('deadline')}</dt>
              <dd>{hkTime(mission.dueAt, language)} HKT · {mission.done}/{mission.target}</dd>
            </>
          )}
        </dl>

        <h3>{t('rulesTitle')}</h3>
        <ul className="br-rules">
          <li>{t('rule1')}</li>
          <li>{t('rule2')}</li>
          {!mission.essay && <li>{t('rule3')}</li>}
          <li className="is-emphasis">
            {admin ? t('rulesPreview') : mission.kind === 'assignment' ? t('rulesAssigned') : t('rulesSelf')}
          </li>
        </ul>

        <div className="br-dialog-actions">
          <button type="button" className="br-btn br-btn--gold br-btn--wide" disabled={busy || readOnly || !mission.topics.length} onClick={onBegin}>
            <Play size={18} /> {t('begin')}
          </button>
          <button type="button" className="br-btn br-btn--ghost" onClick={onClose}>{t('cancel')}</button>
        </div>
      </Motion.section>
    </Motion.div>
  );
}

export default function BriefingRoom() {
  const { user, realUser, authLoading, loginWithGoogle } = useAuth();
  const campaign = useCampaign();
  const { language, sfx, orders: weeklyOrders } = campaign;
  const t = (key, vars) => translateBriefing(language, key, vars);
  const location = useLocation();
  const navigate = useNavigate();
  const knowledge = useKnowledgeHome();
  const { home, readOnly } = knowledge;

  const [attempt, setAttempt] = useState(null);
  const [report, setReport] = useState(null);
  const [rewards, setRewards] = useState([]);
  const [selected, setSelected] = useState(null);
  const [boardTab, setBoardTab] = useState(null);
  const [dismissedSearch, setDismissedSearch] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const assigned = assignedOrders(home?.assignments);
  const fullCampaign = { ...campaign, assigned };

  const run = async job => {
    setBusy(true);
    setError('');
    try {
      return await job();
    } catch (problem) {
      setError(problem.message || 'The request failed.');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const params = new URLSearchParams(location.search);
  let requested = null;
  if (home && !attempt && !report && dismissedSearch !== location.search) {
    const assignmentId = params.get('assignment');
    const missionId = params.get('mission');
    if (assignmentId) {
      const order = assigned.find(item => item.id === assignmentId);
      if (order) requested = { kind: 'assignment', ...order, name: order.title };
    } else if (missionId) {
      requested = missionFor(missionId, home, language);
    }
  }
  const dossier = selected || requested;

  const closeDossier = () => {
    setSelected(null);
    setDismissedSearch(location.search);
  };

  const open = result => {
    if (!result) return;
    if (result.status === 'submitted') {
      setAttempt(null);
      setReport(result);
      return;
    }
    if (readOnly) {
      setError(t('readOnly'));
      return;
    }
    setReport(null);
    setAttempt(result);
  };

  const begin = mission => {
    closeDossier();
    sfx('stamp');
    run(async () => {
      const payload = mission.kind === 'assignment' ? { assignmentId: mission.id } : { topics: mission.topics };
      const activeId = home.summary?.activeAttemptId;

      if (activeId) {
        const active = await knowledgeApi('attempt', { id: activeId });
        if (active?.status === 'active') {
          const same = mission.kind === 'assignment'
            ? active.assignmentId === mission.id
            : !active.assignmentId && sameTopics(active.topics, mission.topics);
          if (same) {
            open(active);
            return;
          }
          if (!window.confirm(t('replaceConfirm'))) return;
          // The server resumes rather than replaces ordinary practice,
          // so that case is abandoned explicitly first.
          if (mission.kind !== 'assignment' && !active.assignmentId) {
            await knowledgeApi('abandonCurrent', { expectedUid: home.actor.uid });
          } else {
            payload.replaceActiveAttemptId = activeId;
          }
        }
      }

      open(await knowledgeApi('start', payload));
    });
  };

  const backToBoard = () => run(async () => {
    setAttempt(null);
    setReport(null);
    setRewards([]);
    await knowledge.refresh();
  });

  const finish = result => {
    setAttempt(null);
    setReport(result);
    const events = campaign.actions.simulate(drillFromAttempt(result)) || [];
    setRewards(events.flatMap(event => {
      if (event.type === 'xp') return [`+${event.amount} XP`, `+${event.intel} ${language === 'zh' ? '情報' : 'Intel'}`];
      if (event.type === 'order') return [language === 'zh' ? '每週命令完成' : 'Weekly order complete'];
      if (event.type === 'levelUp') return [language === 'zh' ? `晉升至等級 ${event.level}` : `Promoted to level ${event.level}`];
      return [];
    }));
    knowledge.refresh().catch(() => {});
  };

  const again = report && !report.assignmentId && report.topics?.length
    ? () => {
      const mission = { kind: 'topic', topics: report.topics, name: attemptName(report, language) };
      setReport(null);
      begin(mission);
    }
    : null;

  const orderTagFor = topicId => {
    const order = weeklyOrders.find(item => item.topic === topicId && item.kind !== 'mixed');
    return order ? (language === 'zh' ? '本週命令' : 'Weekly order') : null;
  };

  const inMission = Boolean(attempt);
  const background = inMission || report ? 'mission-desk.webp' : 'briefing-board.webp';
  const urgentCount = assigned.filter(order => order.urgent).length;
  const defaultTab = assigned.length ? 'orders' : 'A';
  const activeTab = boardTab || defaultTab;

  const tabs = home ? [
    ...(assigned.length ? [{ id: 'orders', icon: <Siren size={14} />, label: t('tabOrders'), badge: assigned.length, alert: urgentCount > 0 }] : []),
    { id: 'A', label: t('tabA') },
    { id: 'B', label: t('tabB') },
    { id: 'mix', label: t('tabMix') },
    { id: 'special', label: t('tabSpecial') }
  ] : null;

  const classicLink = (
    <button type="button" className="br-link" onClick={() => navigate('/knowledge-test')}>{t('classic')}</button>
  );

  const renderPanel = () => {
    const stats = home.summary?.stats || {};
    const now = campaign.now;

    if (activeTab === 'orders') {
      return (
        <FitGrid
          key="orders"
          items={assigned}
          resetKey="orders"
          language={language}
          options={{ minWidth: 260, rowHeight: 128, gap: 12, maxCols: 3 }}
          footer={classicLink}
          renderItem={order => (
            <button
              type="button"
              key={order.id}
              className={`br-telegram ${order.urgent ? 'is-urgent' : ''}`}
              disabled={busy}
              onClick={() => { sfx('open'); setSelected({ kind: 'assignment', ...order, name: order.title }); }}
            >
              <span className="br-telegram-stamp">{order.urgent ? (language === 'zh' ? '緊急' : 'URGENT') : (language === 'zh' ? '指派' : 'ASSIGNED')}</span>
              <strong>{order.title}</strong>
              <span className="br-telegram-topics">{order.topics.map(id => topicLabel(id, language)).join(' · ')}</span>
              <span className="br-telegram-meta">
                <span>{order.done}/{order.target}</span>
                <span className={order.overdue ? 'is-overdue' : ''}>
                  {order.overdue ? (language === 'zh' ? '已逾期' : 'Overdue') : formatCountdown(order.dueAt - now, language)}
                </span>
              </span>
            </button>
          )}
        />
      );
    }

    if (activeTab === 'A' || activeTab === 'B') {
      const topics = home.topics.filter(topic => topic.theme === activeTab);
      return (
        <FitGrid
          key={activeTab}
          items={topics}
          resetKey={activeTab}
          language={language}
          options={{ minWidth: 150, rowHeight: 112, gap: 14, maxCols: 4 }}
          footer={classicLink}
          renderItem={(topic, index) => (
            <TopicNote
              key={topic.id}
              index={index}
              topic={topic}
              stats={stats[topic.id]}
              language={language}
              orderTag={orderTagFor(topic.id)}
              disabled={busy}
              fileNo={`${language === 'zh' ? '檔案' : 'FILE'} ${activeTab}-${String(index + 1).padStart(2, '0')}`}
              onSelect={() => { sfx('open'); setSelected(missionFor(topic.id, home, language)); }}
            />
          )}
        />
      );
    }

    const essay = home.topics.find(topic => topic.id === ESSAY_TOPIC);
    const folders = activeTab === 'mix'
      ? MIXES.map(mix => ({ kind: 'mix', mix }))
      : [...(essay ? [{ kind: 'essay', topic: essay }] : []), { kind: 'classified' }];

    return (
      <FitGrid
        key={activeTab}
        items={folders}
        resetKey={activeTab}
        language={language}
        options={{ minWidth: 170, rowHeight: 150, gap: 14, maxCols: 3 }}
        footer={classicLink}
        renderItem={folder => {
          if (folder.kind === 'classified') {
            return (
              <div key="classified" className="br-op br-op--classified" aria-disabled="true">
                <span className="br-classified-stamp">{t('classified')}</span>
                <Sparkles size={20} />
                <span className="br-op-topics">{t('comingSoon')}</span>
              </div>
            );
          }
          if (folder.kind === 'essay') {
            const essayStats = stats[ESSAY_TOPIC];
            return (
              <button
                type="button"
                key="essay"
                className="br-op br-op--essay"
                disabled={busy || !folder.topic.ready}
                onClick={() => { sfx('open'); setSelected(missionFor(ESSAY_TOPIC, home, language)); }}
              >
                <span className="br-folder-tab">{language === 'zh' ? '特別' : 'SPECIAL'}</span>
                <span className="br-op-code">{language === 'zh' ? '技巧' : 'Skills'}</span>
                <strong>{t('essayTitle')}</strong>
                <span className="br-op-topics">{folder.topic.ready ? t('essayDesc') : t('lockedEssay')}</span>
                {essayStats?.runs > 0 && (
                  <span className="br-op-topics">
                    {t('runs', { n: essayStats.runs })} · {t('bestAcc', { pct: accuracy(essayStats.correct, essayStats.answered) })}
                  </span>
                )}
              </button>
            );
          }
          const { mix } = folder;
          const ready = mixTopics(mix, home.topics);
          const mixOrder = mix.id === 'mix-all' && weeklyOrders.some(order => order.kind === 'mixed');
          return (
            <button
              type="button"
              key={mix.id}
              className={`br-op br-op--${mix.id}`}
              disabled={busy || !ready.length}
              onClick={() => { sfx('open'); setSelected(missionFor(mix.id, home, language)); }}
            >
              <span className="br-folder-tab">{language === 'zh' ? '行動' : 'OPERATION'}</span>
              {mixOrder && <span className="br-note-order"><Target size={11} /> {language === 'zh' ? '本週命令' : 'Weekly order'}</span>}
              <span className="br-op-code">{language === 'zh' ? mix.codeZh : mix.codeEn}</span>
              <strong>{language === 'zh' ? mix.zh : mix.en}</strong>
              <span className="br-op-topics">
                {ready.length ? ready.map(id => topicLabel(id, language)).join(' · ') : t('noTopicsReady')}
              </span>
            </button>
          );
        }}
      />
    );
  };

  const renderBoard = () => {
    if (authLoading) return <p className="br-empty">{t('loading')}</p>;
    if (!realUser) {
      return (
        <div className="br-empty">
          <p>{t('signIn')}</p>
          <button type="button" className="br-btn br-btn--gold" onClick={() => { rememberKnowledgeLoginReturn(); loginWithGoogle(); }}>
            {t('signInBtn')}
          </button>
        </div>
      );
    }
    if (!realUser.isAuthorized) return <p className="br-empty">{t('noAccess')}</p>;
    if (knowledge.error) {
      return (
        <div className="br-empty">
          <p>{knowledge.error}</p>
          <button type="button" className="br-btn" onClick={() => run(knowledge.refresh)}>{t('retry')}</button>
        </div>
      );
    }
    if (!home) return <p className="br-empty">{t('loading')}</p>;

    return (
      <div className="br-board">
        {(readOnly || user?.isImpersonating) && <p className="br-banner"><AlertTriangle size={16} /> {t('readOnly')}</p>}

        {home.summary?.activeAttemptId ? (
          <div className="br-banner br-banner--active">
            <div>
              <strong>{t('activeTitle')}</strong>
              <span>{t('activeBody')}</span>
            </div>
            <div className="br-banner-actions">
              <button
                type="button"
                className="br-btn br-btn--gold"
                disabled={busy || readOnly}
                onClick={() => run(async () => open(await knowledgeApi('attempt', { id: home.summary.activeAttemptId })))}
              >
                <Play size={16} /> {t('resume')}
              </button>
              <button
                type="button"
                className="br-btn br-btn--danger"
                disabled={busy || readOnly}
                aria-label={t('abandon')}
                onClick={() => {
                  if (!window.confirm(t('abandonConfirm'))) return;
                  run(async () => {
                    await knowledgeApi('abandonCurrent', { expectedUid: home.actor.uid });
                    await knowledge.refresh();
                  });
                }}
              >
                <Trash2 size={16} />
              </button>
            </div>
          </div>
        ) : (
          <section className="br-log" aria-label={t('serviceLog')}>
            <span className="br-chalk-label">{t('serviceLog')}</span>
            <div><strong>{home.summary?.completed || 0}</strong><span>{t('completed')}</span></div>
            <div><strong>{accuracy(home.summary?.totalCorrect, home.summary?.totalAnswered)}</strong><span>{t('overall')}</span></div>
            <div><strong>{home.summary?.unresolved || 0}</strong><span>{t('unresolved')}</span></div>
          </section>
        )}

        <h2 className="br-chalk-title">
          {activeTab === 'orders' ? t('urgentTitle')
            : activeTab === 'A' ? t('themeA')
              : activeTab === 'B' ? t('themeB')
                : activeTab === 'mix' ? t('mixedOps') : t('specialOps')}
        </h2>

        {renderPanel()}
      </div>
    );
  };

  return (
    <MotionConfig reducedMotion="user">
      <RoomShell
        campaign={fullCampaign}
        background={background}
        className={`br-root ${inMission ? 'is-mission' : ''}`}
        title={report ? t('debrief') : t('boardTitle')}
        hideTop={inMission}
        scroll={inMission}
        showPhone
        phoneAlert={urgentCount > 0}
        tabs={!attempt && !report ? tabs : null}
        tab={activeTab}
        onTab={setBoardTab}
      >
        {attempt ? (
          <MissionRunner
            key={attempt.id}
            attempt={attempt}
            language={language}
            busy={busy}
            run={run}
            sfx={sfx}
            missionName={attemptName(attempt, language)}
            onFinish={finish}
            onExit={async () => {
              setAttempt(null);
              await knowledge.refresh();
            }}
          />
        ) : report ? (
          <Debrief
            key={report.id}
            attempt={report}
            language={language}
            missionName={attemptName(report, language)}
            rewards={rewards}
            onBoard={backToBoard}
            onHq={() => navigate('/trial-home')}
            onAgain={again}
          />
        ) : renderBoard()}

        <AnimatePresence>
          {dossier && home && !attempt && (
            <Dossier
              key="dossier"
              mission={dossier}
              home={home}
              language={language}
              busy={busy}
              readOnly={readOnly}
              onBegin={() => begin(dossier)}
              onClose={closeDossier}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {error && (
            <Motion.div className="br-error" role="alert" initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}>
              <strong>{t('errorTitle')}</strong>
              <span>{error}</span>
              <div className="br-banner-actions">
                {attempt && (
                  <button
                    type="button"
                    className="br-btn br-btn--danger"
                    disabled={busy}
                    onClick={() => {
                      if (!window.confirm(t('abandonConfirm'))) return;
                      run(async () => {
                        await knowledgeApi('abandon', { id: attempt.id, expectedUid: attempt.uid });
                        setAttempt(null);
                        await knowledge.refresh();
                      });
                    }}
                  >
                    {t('abandon')}
                  </button>
                )}
                <button type="button" className="br-btn" onClick={() => setError('')}>{t('dismiss')}</button>
              </div>
            </Motion.div>
          )}
        </AnimatePresence>

        <Transmitting active={busy} label={t('working')} />
      </RoomShell>
    </MotionConfig>
  );
}
