import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, MotionConfig, motion as Motion } from 'framer-motion';
import { AlertTriangle, Cross, Lock, Play, Siren, Sparkles, Target, Trash2, X } from 'lucide-react';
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
import { SQUAD_ENABLED } from './squad/config.js';
import { letterDropChance, squadEffects } from './squad/skills.js';
import { consumeRations, getSquadState } from './squad/useSquad.js';
import SquadConfirm from './squad/SquadConfirm.jsx';
import { PROGRESSION_ENABLED, gateTopics } from './progression/progressionModel.js';
import useProgression from './progression/useProgression.js';
import { FRONTS_ENABLED, applyMission } from './fronts/frontModel.js';
import { frontStore } from './fronts/frontStore.js';
import FrontMap from './fronts/FrontMap.jsx';
import FrontReport from './fronts/FrontReport.jsx';
import { HOSPITAL_ENABLED, countsByTopic } from './hospital/hospitalModel.js';
import { hospitalStore } from './hospital/hospitalStore.js';
import HospitalWard from './hospital/HospitalWard.jsx';
import { frontXpBonus, settleTrialMission } from './trialOutcome.js';
import SourceMode from './modes/SourceMode.jsx';
import CauseMode from './modes/CauseMode.jsx';
import { ModeLauncher, ModeResult } from './modes/ModeLauncher.jsx';
import './trial-home.css';
import './briefing.css';
import './rooms.css';
import LoadingBar from './LoadingBar.jsx';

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
        <span className="br-note-meta br-note-locked"><Lock size={12} /> {topic.sealed ? (language === 'zh' ? `解鎖：${topic.sealed}` : `Unlocks: ${topic.sealed}`) : t('locked')}</span>
      )}
    </Motion.button>
  );
}

function Dossier({ mission, home, language, busy, readOnly, onBegin, onClose, onEditSquad }) {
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

        {SQUAD_ENABLED && mission.kind !== 'assignment' && (
          <SquadConfirm topics={mission.topics} language={language} onEdit={onEditSquad} />
        )}

        <div className="br-dialog-actions">
          <button type="button" className="br-btn br-btn--gold br-btn--wide" disabled={busy || readOnly || !mission.topics.length} onClick={onBegin}>
            <Play size={18} /> {SQUAD_ENABLED && mission.kind !== 'assignment' ? (language === 'zh' ? '率領此小隊出擊' : 'Deploy with this squad') : t('begin')}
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
  const { home: rawHome, readOnly } = knowledge;
  const progression = useProgression();
  const tierLabel = tier => progression.tiers.find(item => item.id === String(tier))?.name || (language === 'zh' ? `第 ${tier} 階段` : `Tier ${tier}`);
  // Topics not yet unlocked for the student's role are sealed on every board.
  const home = rawHome && PROGRESSION_ENABLED
    ? { ...rawHome, topics: gateTopics(rawHome.topics, progression.topicTier, progression.maxTier, tierLabel) }
    : rawHome;

  const [attempt, setAttempt] = useState(null);
  const [report, setReport] = useState(null);
  const [rewards, setRewards] = useState([]);
  const [selected, setSelected] = useState(null);
  const [boardTab, setBoardTab] = useState(null);
  const [dismissedSearch, setDismissedSearch] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Trial additions: front-line outcome, remount key, special learning modes.
  const [frontOutcome, setFrontOutcome] = useState(null);
  const [attemptNonce, setAttemptNonce] = useState(0);
  const [special, setSpecial] = useState(null);
  const hospital = hospitalStore.useStore();
  const woundedCount = HOSPITAL_ENABLED ? Object.keys(hospital.casualties).length : 0;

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

  const finish = (result, squadSummary) => {
    setAttempt(null);
    setReport(result);
    const zh = language === 'zh';
    const trial = !result.assignmentId;

    // Trial systems: casualties, rescues and the front lines.
    const outcome = trial ? settleTrialMission(result) : null;
    setFrontOutcome(outcome);

    const rations = trial ? consumeRations() : 0;
    const neighbour = trial ? frontXpBonus(result.topics || []) : 0;
    const base = squadSummary?.bonus || { xpPct: 0, intelPct: 0, xpFlat: 0 };
    const rescueXp = outcome ? outcome.rescued * 5 + outcome.criticalRescued * 10 : 0;
    const captureIntel = outcome ? outcome.captured.length * 100 : 0;
    const bonus = {
      xpPct: base.xpPct + rations + neighbour,
      intelPct: base.intelPct,
      xpFlat: base.xpFlat + rescueXp,
      intelFlat: captureIntel
    };
    const drill = { ...drillFromAttempt(result), ...(trial ? { bonus } : {}) };
    const events = campaign.actions.simulate(drill) || [];
    const lines = events.flatMap(event => {
      if (event.type === 'xp') {
        const squadLine = event.squadXp || event.squadIntel
          ? [zh ? `額外加成 +${event.squadXp} 經驗 · +${event.squadIntel} 情報` : `Bonuses +${event.squadXp} XP · +${event.squadIntel} Intel`]
          : [];
        return [`+${event.amount} XP`, `+${event.intel} ${zh ? '情報' : 'Intel'}`, ...squadLine];
      }
      if (event.type === 'order') return [zh ? '每週命令完成' : 'Weekly order complete'];
      if (event.type === 'levelUp') return [zh ? `晉升至等級 ${event.level}` : `Promoted to level ${event.level}`];
      return [];
    });
    if (rations) lines.push(zh ? '野戰口糧：經驗 +50%' : 'Field rations: +50% XP');
    // Random reward: a recruitment letter is sometimes found after a mission.
    if (SQUAD_ENABLED && trial && Math.random() < (squadSummary?.dropChance ?? letterDropChance(null))) {
      campaign.actions.grantLetters(1, zh ? '任務戰利品' : 'Mission spoils');
      lines.push(zh ? '✉ 尋獲一封招募信！' : '✉ Found a recruitment letter!');
    }
    if (outcome?.captured.length) {
      campaign.actions.grantLetters(outcome.captured.length * 3, zh ? '攻佔戰區' : 'Sector captured');
      lines.push(zh ? `攻佔戰區！+${captureIntel} 情報、+${outcome.captured.length * 3} 招募信` : `Sector captured! +${captureIntel} Intel, +${outcome.captured.length * 3} letters`);
    }
    setRewards(lines);
    knowledge.refresh().catch(() => {});
  };

  // Field hospital: start a treatment mission from specific wounded questions.
  const treat = questionIds => {
    sfx('stamp');
    run(async () => {
      if (home.summary?.activeAttemptId && !window.confirm(t('replaceConfirm'))) return;
      open(await knowledgeApi('trialTreat', { questionIds, expectedUid: home.actor.uid }));
    });
  };

  // Special learning modes run on the device and feed the same rewards and fronts.
  const finishSpecial = result => {
    const zh = language === 'zh';
    const now = Date.now();
    let outcome = null;
    if (FRONTS_ENABLED) {
      const counts = HOSPITAL_ENABLED ? countsByTopic(hospitalStore.get()) : {};
      const applied = applyMission(frontStore.get(), result.answers, now, counts);
      frontStore.set(applied.state);
      outcome = { changes: applied.changes, captured: applied.captured, rescued: 0, admitted: 0 };
    }
    const accuracy = result.total ? Math.round(result.correct / result.total * 100) : 0;
    const effects = SQUAD_ENABLED ? squadEffects(getSquadState(), result.topic ? [result.topic] : []) : null;
    const rations = consumeRations();
    const bonus = {
      xpPct: (effects?.xpPct || 0) + rations,
      intelPct: effects?.intelPct || 0,
      xpFlat: 10,
      intelFlat: (outcome?.captured.length || 0) * 100
    };
    const drill = result.topic ? { topic: result.topic, accuracy, bonus } : { mixed: true, accuracy, bonus };
    const events = campaign.actions.simulate(drill) || [];
    const lines = events.flatMap(event => {
      if (event.type === 'xp') return [`+${event.amount} XP`, `+${event.intel} ${zh ? '情報' : 'Intel'}`];
      if (event.type === 'levelUp') return [zh ? `晉升至等級 ${event.level}` : `Promoted to level ${event.level}`];
      return [];
    });
    if (SQUAD_ENABLED && Math.random() < letterDropChance(effects)) {
      campaign.actions.grantLetters(1, zh ? '任務戰利品' : 'Mission spoils');
      lines.push(zh ? '✉ 尋獲一封招募信！' : '✉ Found a recruitment letter!');
    }
    setSpecial(current => ({ ...current, stage: 'done', result, outcome, rewards: lines }));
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
  const inSpecial = special?.stage === 'play' || special?.stage === 'done';
  const background = inMission || report || inSpecial ? 'mission-desk.webp' : 'briefing-board.webp';
  const urgentCount = assigned.filter(order => order.urgent).length;
  const defaultTab = assigned.length ? 'orders' : 'A';
  const activeTab = boardTab || defaultTab;

  const tabs = home ? [
    ...(assigned.length ? [{ id: 'orders', icon: <Siren size={14} />, label: t('tabOrders'), badge: assigned.length, alert: urgentCount > 0 }] : []),
    { id: 'A', label: t('tabA') },
    { id: 'B', label: t('tabB') },
    { id: 'mix', label: t('tabMix') },
    ...(HOSPITAL_ENABLED ? [{ id: 'hospital', icon: <Cross size={14} />, label: language === 'zh' ? '醫院' : 'Hospital', badge: woundedCount || null, alert: woundedCount > 0 }] : []),
    { id: 'special', label: t('tabSpecial') }
  ] : null;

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

    if ((activeTab === 'A' || activeTab === 'B') && FRONTS_ENABLED) {
      return (
        <FrontMap
          key={activeTab}
          theme={activeTab}
          topics={home.topics}
          language={language}
          now={campaign.now}
          disabled={busy}
          orderTagFor={orderTagFor}
          onSelect={id => { sfx('open'); setSelected(missionFor(id, home, language)); }}
        />
      );
    }

    if (activeTab === 'hospital') {
      return <HospitalWard language={language} now={campaign.now} busy={busy || readOnly} week={campaign.weekInfo.key} sfx={sfx} onTreat={treat} />;
    }

    if (activeTab === 'special' && special) {
      return <ModeLauncher mode={special.mode} language={language} onBack={() => setSpecial(null)} onStart={topic => setSpecial({ mode: special.mode, stage: 'play', topic, run: Date.now() })} />;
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
      : [...(essay ? [{ kind: 'essay', topic: essay }] : []), { kind: 'source' }, { kind: 'cause' }];

    return (
      <FitGrid
        key={activeTab}
        items={folders}
        resetKey={activeTab}
        language={language}
        options={{ minWidth: 170, rowHeight: 150, gap: 14, maxCols: 3 }}
        renderItem={folder => {
          if (folder.kind === 'source') {
            // Not released yet: shown sealed so students know it is coming.
            return (
              <div key="source" className="br-op br-op--classified" aria-disabled="true">
                <span className="br-classified-stamp">{t('classified')}</span>
                <span className="br-op-code">DBQ</span>
                <strong>{language === 'zh' ? '史料審訊' : 'Source Interrogation'}</strong>
                <span className="br-op-topics">{t('comingSoon')}</span>
              </div>
            );
          }
          if (folder.kind === 'cause') {
            return (
              <button
                type="button"
                key={folder.kind}
                className={`br-op br-op--mode br-op--${folder.kind}`}
                disabled={busy}
                onClick={() => { sfx('open'); setSpecial({ mode: folder.kind, stage: 'pick' }); }}
              >
                <span className="br-folder-tab">{language === 'zh' ? '新模式' : 'NEW MODE'}</span>
                <span className="br-op-code">{language === 'zh' ? '論述' : 'ESSAY'}</span>
                <strong>{language === 'zh' ? '因果鏈' : 'Cause & Consequence'}</strong>
                <span className="br-op-topics">{language === 'zh' ? '建立前因後果並分類因素' : 'Build chains and classify factors'}</span>
              </button>
            );
          }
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
    if (authLoading) return <LoadingBar label={t('loading')} />;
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
    if (!home) return <LoadingBar label={t('loading')} />;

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
                : activeTab === 'mix' ? t('mixedOps')
                  : activeTab === 'hospital' ? (language === 'zh' ? '野戰醫院' : 'Field Hospital') : t('specialOps')}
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
        hideTop={inMission || special?.stage === 'play'}
        scroll={inMission}
        showPhone
        phoneAlert={urgentCount > 0}
        tabs={!attempt && !report && !inSpecial ? tabs : null}
        tab={activeTab}
        onTab={setBoardTab}
      >
        {attempt ? (
          <MissionRunner
            key={`${attempt.id}:${attemptNonce}`}
            attempt={attempt}
            language={language}
            busy={busy}
            run={run}
            sfx={sfx}
            missionName={attemptName(attempt, language)}
            onFinish={finish}
            onReplace={fresh => { setAttempt(fresh); setAttemptNonce(n => n + 1); }}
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
            extra={<FrontReport outcome={frontOutcome} language={language} />}
            onBoard={backToBoard}
            onHq={() => navigate('/trial-home')}
            onAgain={again}
          />
        ) : special?.stage === 'play' ? (
          special.mode === 'source'
            ? <SourceMode key={special.run} topic={special.topic} language={language} sfx={sfx} onFinish={finishSpecial} onExit={() => setSpecial({ mode: special.mode, stage: 'pick' })} />
            : <CauseMode key={special.run} topic={special.topic} language={language} sfx={sfx} onFinish={finishSpecial} onExit={() => setSpecial({ mode: special.mode, stage: 'pick' })} />
        ) : special?.stage === 'done' ? (
          <ModeResult
            mode={special.mode}
            result={special.result}
            outcome={special.outcome}
            rewards={special.rewards}
            language={language}
            onAgain={() => setSpecial({ mode: special.mode, stage: 'play', topic: special.topic, run: Date.now() })}
            onBoard={() => setSpecial(null)}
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
              onEditSquad={() => navigate('/trial-home', { state: { tab: 'squad' } })}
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
