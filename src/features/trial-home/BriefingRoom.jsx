import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, MotionConfig, motion as Motion } from 'framer-motion';
import { AlertTriangle, ArrowLeft, Lock, Phone, Play, Siren, Sparkles, Target, Trash2, X } from 'lucide-react';
import { useAuth } from '../../main.jsx';
import { accuracy, hkTime, knowledgeApi } from '../knowledge-test/api.js';
import { localizedTopic } from '../knowledge-test/quizLanguage.js';
import { rememberKnowledgeLoginReturn } from '../knowledge-test/loginReturn.js';
import { CampaignOverlays, PlayerHud } from './CampaignUI.jsx';
import Debrief from './Debrief.jsx';
import MissionRunner from './MissionRunner.jsx';
import Transmitting from './Transmitting.jsx';
import { translateBriefing } from './briefingText.js';
import { topicLabel } from './i18n.js';
import { ESSAY_TOPIC, MIXES, assignedOrders, drillFromAttempt, mixTopics } from './knowledgeLink.js';
import useCampaign, { ASSET } from './useCampaign.js';
import useKnowledgeHome from './useKnowledgeHome.js';
import { formatCountdown } from './weeklyOrders.js';
import './trial-home.css';
import './briefing.css';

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

    const stats = home.summary?.stats || {};
    const themeTopics = theme => home.topics.filter(topic => topic.theme === theme);
    const essay = home.topics.find(topic => topic.id === ESSAY_TOPIC);
    const now = campaign.now;

    return (
      <div className="br-board">
        {readOnly && <p className="br-banner"><AlertTriangle size={16} /> {t('readOnly')}</p>}

        {home.summary?.activeAttemptId && (
          <Motion.div className="br-banner br-banner--active" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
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
          </Motion.div>
        )}

        {assigned.length > 0 && (
          <section className="br-section">
            <h2 className="br-chalk-title br-chalk-title--red"><Siren size={18} /> {t('urgentTitle')}</h2>
            <div className="br-telegrams">
              {assigned.map((order, index) => (
                <Motion.button
                  type="button"
                  key={order.id}
                  className={`br-telegram ${order.urgent ? 'is-urgent' : ''}`}
                  disabled={busy}
                  onClick={() => { sfx('open'); setSelected({ kind: 'assignment', ...order, name: order.title }); }}
                  initial={{ opacity: 0, x: -30 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: index * 0.08 }}
                  whileHover={{ y: -3 }}
                >
                  <span className="br-telegram-stamp">{order.urgent ? (language === 'zh' ? '緊急' : 'URGENT') : (language === 'zh' ? '指派' : 'ASSIGNED')}</span>
                  <strong>{order.title}</strong>
                  <span className="br-telegram-topics">{order.topics.map(id => topicLabel(id, language)).join(' · ')}</span>
                  <span className="br-telegram-meta">
                    <span>{order.done}/{order.target}</span>
                    <span className={order.overdue ? 'is-overdue' : ''}>
                      {order.overdue
                        ? (language === 'zh' ? '已逾期' : 'Overdue')
                        : formatCountdown(order.dueAt - now, language)}
                    </span>
                  </span>
                </Motion.button>
              ))}
            </div>
          </section>
        )}

        <section className="br-log" aria-label={t('serviceLog')}>
          <span className="br-chalk-label">{t('serviceLog')}</span>
          <div><strong>{home.summary?.completed || 0}</strong><span>{t('completed')}</span></div>
          <div><strong>{accuracy(home.summary?.totalCorrect, home.summary?.totalAnswered)}</strong><span>{t('overall')}</span></div>
          <div><strong>{home.summary?.unresolved || 0}</strong><span>{t('unresolved')}</span></div>
        </section>

        <div className="br-theatres">
          {['A', 'B'].map(theme => (
            <section className="br-section" key={theme}>
              <h2 className="br-chalk-title">{theme === 'A' ? t('themeA') : t('themeB')}</h2>
              <div className="br-notes">
                {themeTopics(theme).map((topic, index) => (
                  <TopicNote
                    key={topic.id}
                    index={index}
                    fileNo={`${language === 'zh' ? '檔案' : 'FILE'} ${theme}-${String(index + 1).padStart(2, '0')}`}
                    topic={topic}
                    stats={stats[topic.id]}
                    language={language}
                    orderTag={orderTagFor(topic.id)}
                    disabled={busy}
                    onSelect={() => { sfx('open'); setSelected(missionFor(topic.id, home, language)); }}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>

        <section className="br-section">
          <h2 className="br-chalk-title">{t('mixedOps')}</h2>
          <div className="br-ops">
            {MIXES.map((mix, index) => {
              const ready = mixTopics(mix, home.topics);
              const mixOrder = mix.id === 'mix-all' && weeklyOrders.some(order => order.kind === 'mixed');
              return (
                <Motion.button
                  type="button"
                  key={mix.id}
                  className={`br-op br-op--${mix.id}`}
                  disabled={busy || !ready.length}
                  onClick={() => { sfx('open'); setSelected(missionFor(mix.id, home, language)); }}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.1 + index * 0.08 }}
                  whileHover={ready.length ? { y: -4 } : undefined}
                >
                  <span className="br-folder-tab">{language === 'zh' ? '行動' : 'OPERATION'}</span>
                  {mixOrder && <span className="br-note-order"><Target size={11} /> {language === 'zh' ? '本週命令' : 'Weekly order'}</span>}
                  <span className="br-op-code">{language === 'zh' ? mix.codeZh : mix.codeEn}</span>
                  <strong>{language === 'zh' ? mix.zh : mix.en}</strong>
                  <span className="br-op-topics">
                    {ready.length ? ready.map(id => topicLabel(id, language)).join(' · ') : t('noTopicsReady')}
                  </span>
                </Motion.button>
              );
            })}
          </div>
        </section>

        <section className="br-section">
          <h2 className="br-chalk-title">{t('specialOps')}</h2>
          <div className="br-ops">
            {essay && (
              <Motion.button
                type="button"
                className="br-op br-op--essay"
                disabled={busy || !essay.ready}
                onClick={() => { sfx('open'); setSelected(missionFor(ESSAY_TOPIC, home, language)); }}
                whileHover={essay.ready ? { y: -4 } : undefined}
              >
                <span className="br-folder-tab">{language === 'zh' ? '特別' : 'SPECIAL'}</span>
                <span className="br-op-code">{language === 'zh' ? '技巧' : 'Skills'}</span>
                <strong>{t('essayTitle')}</strong>
                <span className="br-op-topics">{essay.ready ? t('essayDesc') : t('lockedEssay')}</span>
                {stats[ESSAY_TOPIC]?.runs > 0 && (
                  <span className="br-op-topics">
                    {t('runs', { n: stats[ESSAY_TOPIC].runs })} · {t('bestAcc', { pct: accuracy(stats[ESSAY_TOPIC].correct, stats[ESSAY_TOPIC].answered) })}
                  </span>
                )}
              </Motion.button>
            )}
            <div className="br-op br-op--classified" aria-disabled="true">
              <span className="br-classified-stamp">{t('classified')}</span>
              <Sparkles size={20} />
              <span className="br-op-topics">{t('comingSoon')}</span>
            </div>
          </div>
        </section>
      </div>
    );
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className={`th-root br-root ${inMission ? 'is-mission' : ''}`}>
        <div className="br-bg" style={{ backgroundImage: `url(${ASSET}${background})` }} aria-hidden="true" />

        {!inMission && (
          <header className="br-top">
            <button type="button" className="br-btn br-btn--ghost br-back" onClick={() => { sfx('tap'); navigate('/trial-home'); }}>
              <ArrowLeft size={16} /> <span>{t('backHq')}</span>
            </button>
            <div className="br-top-title">
              <span className="br-kicker">{campaign.tr('trialRibbon')}</span>
              <h1>{report ? t('debrief') : t('boardTitle')}</h1>
            </div>
            <PlayerHud campaign={fullCampaign} compact className="br-hud" />
            <button type="button" className="br-icon br-phone" onClick={() => campaign.openPanel('orders')} aria-label={campaign.tr('weeklyOrders')}>
              <Phone size={18} />
              {assigned.some(order => order.urgent) && <span className="br-phone-dot" aria-hidden="true" />}
            </button>
          </header>
        )}

        {user?.isImpersonating && !inMission && (
          <p className="br-banner br-banner--inline"><AlertTriangle size={16} /> {t('readOnly')}</p>
        )}

        <main className="br-main">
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

          {!inMission && !report && (
            <p className="br-footnote">
              <button type="button" className="br-link" onClick={() => navigate('/knowledge-test')}>{t('classic')}</button>
            </p>
          )}
        </main>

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

        <CampaignOverlays campaign={fullCampaign} />
      </div>
    </MotionConfig>
  );
}
