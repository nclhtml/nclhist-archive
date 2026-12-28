import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../../LanguageContext.jsx';
import { ACHIEVEMENTS, ACHIEVEMENTS_BY_ID, evaluateAchievement } from './achievements.js';
import { CAMPAIGN_TOPICS, FEATURES, translate } from './i18n.js';
import {
  advanceWeek,
  createInitialProfile,
  derivedStats,
  levelInfo,
  loadProfile,
  openCrate,
  rankForLevel,
  recordVisit,
  saveProfile,
  simulateDrill,
  weekState,
  xpForLevel
} from './mockProfile.js';
import { loadSoundEnabled, playSound, saveSoundEnabled } from './sfx.js';
import usePlayerIdentity from './usePlayerIdentity.js';
import { checkIn, checkInState, claimMedals, unclaimedMedals } from './rewards.js';
import { SQUAD_ENABLED } from './squad/config.js';
import { grantLetters } from './squad/useSquad.js';
import { WEEK_MS, describeOrder, generateWeeklyOrders, hkWeek, questBoard } from './weeklyOrders.js';
import { PROGRESSION_ENABLED, openTopics } from './progression/progressionModel.js';
import useProgression from './progression/useProgression.js';

export const ASSET = `${import.meta.env.BASE_URL}assets/trial-home/`;

function useNow(intervalMs) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function commanderName(user) {
  const name = String(user?.displayName || user?.email?.split('@')[0] || '')
    .replace(/^\[DEBUG\]\s*/, '')
    .trim();
  return name || 'Commander';
}

// Shared game state for every trial home layout.
export default function useCampaign() {
  const { language } = useLanguage();
  const navigate = useNavigate();
  const tr = useCallback((key, vars) => translate(language, key, vars), [language]);
  const pick = useCallback(value => (language === 'zh' ? value.zh : value.en), [language]);

  const [profile, setProfile] = useState(() => loadProfile());
  const player = usePlayerIdentity(profile);
  const [sound, setSound] = useState(loadSoundEnabled);
  const [panel, setPanel] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [floaters, setFloaters] = useState([]);
  const [promotion, setPromotion] = useState(null);
  const [lastReward, setLastReward] = useState(null);
  const toastId = useRef(0);

  const now = useNow(30000);
  const simulatedNow = now + profile.weekOffset * WEEK_MS;
  // Trial-only day shift so the daily check-in calendar can be tested.
  const checkNow = now + (profile.dayOffset || 0) * 86400000;
  const daily = checkInState(profile, checkNow);
  const unclaimed = useMemo(() => unclaimedMedals(profile), [profile]);
  const weekInfo = useMemo(() => hkWeek(simulatedNow), [simulatedNow]);
  const progression = useProgression();
  // Quests only use topics the student has unlocked ("*" = everything open).
  const openKey = PROGRESSION_ENABLED && Number.isFinite(progression.maxTier)
    ? openTopics(progression.topicTier, progression.maxTier, CAMPAIGN_TOPICS.map(topic => topic.id)).join(',')
    : '*';
  const questPool = useMemo(
    () => generateWeeklyOrders(weekInfo.key, openKey === '*' ? null : openKey.split(',').filter(Boolean)),
    [weekInfo.key, openKey]
  );
  const week = weekState(profile, weekInfo.key);
  const board = questBoard(questPool, week.progress);
  const orders = board.active;
  const ordersDone = board.done;
  const crateReady = week.completed && !week.crate;

  const level = levelInfo(profile.xp);
  const rank = rankForLevel(level.level);
  const earnedCount = Object.keys(profile.earned).length;
  const xpToRank = rank.next ? xpForLevel(rank.next.minLevel) - profile.xp : 0;
  const featured = orders.find(order => order.featured);

  const commit = next => {
    setProfile(next);
    saveProfile(next);
  };

  const sfx = name => playSound(name, sound);

  const pushToast = toast => {
    toastId.current += 1;
    const id = toastId.current;
    setToasts(current => [...current.slice(-2), { ...toast, id }]);
    window.setTimeout(() => setToasts(current => current.filter(item => item.id !== id)), 3600);
  };

  // Returns how long the staggered reward feedback takes, so callers can wait.
  const handleEvents = events => {
    let delay = 0;
    events.forEach(event => {
      const at = delay;
      if (event.type === 'xp') {
        const id = `${Date.now()}-${Math.random()}`;
        setFloaters(current => [...current, { id, text: `+${event.amount} XP` }]);
        window.setTimeout(() => setFloaters(current => current.filter(item => item.id !== id)), 1400);
        sfx('xp');
      } else if (event.type === 'order') {
        window.setTimeout(() => {
          pushToast({ kind: 'order', title: tr('orderComplete'), body: describeOrder(event.order, language) });
          sfx('order');
        }, at);
        delay += 500;
      } else if (event.type === 'medal') {
        window.setTimeout(() => {
          pushToast({ kind: 'medal', title: tr('medalUnlocked'), achievement: ACHIEVEMENTS_BY_ID[event.id] });
          sfx('medal');
        }, at);
        delay += 700;
      } else if (event.type === 'levelUp') {
        window.setTimeout(() => {
          setPromotion(event.level);
          sfx('levelUp');
        }, at + 300);
        delay += 600;
      }
    });
    return delay;
  };

  const goToFeature = (feature, { minDelay = 0, onArrive, to } = {}) => {
    sfx('open');
    const result = recordVisit(profile, feature.id);
    commit(result.profile);
    const wait = handleEvents(result.events);

    const destination = to || feature.to;
    if (!destination) {
      window.setTimeout(() => {
        setPanel('honour');
        onArrive?.();
      }, minDelay);
      return;
    }
    const rewardWait = result.events.length ? Math.max(wait, 1100) : 0;
    window.setTimeout(() => navigate(destination), Math.max(minDelay, rewardWait));
  };

  const knowledgeFeature = FEATURES.find(item => item.id === 'knowledge');
  const deployOrder = order => goToFeature(knowledgeFeature, {
    to: `${knowledgeFeature.to}?mission=${order.kind === 'mixed' ? 'mix-all' : order.topic}`
  });
  const deployAssigned = order => goToFeature(knowledgeFeature, {
    to: `${knowledgeFeature.to}?assignment=${encodeURIComponent(order.id)}`
  });

  const openPanel = name => {
    sfx('open');
    setPanel(name);
  };

  const nextGoal = useMemo(() => {
    const stats = derivedStats(profile);
    let best = null;
    ACHIEVEMENTS.forEach(achievement => {
      if (profile.earned[achievement.id] || achievement.secret) return;
      const result = evaluateAchievement(achievement, stats);
      if (result.ratio < 1 && (!best || result.ratio > best.ratio)) best = { achievement, ...result };
    });
    return best;
  }, [profile]);

  const latestMedals = useMemo(() => Object.entries(profile.earned)
    .sort((a, b) => b[1].localeCompare(a[1]))
    .slice(0, 6)
    .map(([id]) => ACHIEVEMENTS_BY_ID[id])
    .filter(Boolean), [profile.earned]);

  const toggleSound = () => {
    const next = !sound;
    setSound(next);
    saveSoundEnabled(next);
    playSound('tap', next);
  };

  const floatText = text => {
    const id = `${Date.now()}-${Math.random()}`;
    setFloaters(current => [...current, { id, text }]);
    window.setTimeout(() => setFloaters(current => current.filter(item => item.id !== id)), 1400);
  };

  const actions = {
    // Trial squad: recruitment letters found as random rewards.
    grantLetters: (n, why) => {
      if (!SQUAD_ENABLED || n <= 0) return;
      grantLetters(n);
      pushToast({ kind: 'order', title: language === 'zh' ? `尋獲 ${n} 封招募信` : `Found ${n} recruitment letter${n > 1 ? 's' : ''}`, body: why });
    },
    spendIntel: amount => {
      if (profile.intel < amount) return false;
      commit({ ...profile, intel: profile.intel - amount });
      return true;
    },
    grantIntel: amount => {
      if (amount <= 0) return;
      // Read the saved profile so rewards granted in the same tick are not lost.
      const base = loadProfile();
      commit({ ...base, intel: base.intel + amount, stats: { ...base.stats, intelEarned: base.stats.intelEarned + amount } });
      floatText(`+${amount} Intel`);
    },
    checkIn: () => {
      const result = checkIn(profile, checkNow);
      if (!result) return null;
      commit(result.profile);
      sfx('crate');
      floatText(`+${result.reward.intel} Intel`);
      handleEvents([{ type: 'xp', amount: result.reward.xp }, ...result.events]);
      if (SQUAD_ENABLED && result.reward.kind !== 'day') {
        const n = result.reward.kind === 'commemorative' ? 5 : 2;
        window.setTimeout(() => actions.grantLetters(n, language === 'zh' ? '報到里程碑' : 'Check-in milestone'), 900);
      }
      return result.reward;
    },
    claimMedals: ids => {
      const result = claimMedals(profile, ids);
      if (!result) return null;
      commit(result.profile);
      sfx('order');
      floatText(`+${result.intel} Intel`);
      return result;
    },
    nextDay: () => commit({ ...profile, dayOffset: (profile.dayOffset || 0) + 1 }),
    fillEarlierDays: () => {
      const earlier = Array.from({ length: daily.day - 1 }, (_, index) => index + 1);
      const days = [...new Set([...earlier, ...daily.days])].sort((a, b) => a - b);
      commit({ ...profile, checkins: { ...(profile.checkins || {}), [daily.monthKey]: days } });
    },
    simulate: drill => {
      const result = simulateDrill(profile, questPool, weekInfo.key, drill);
      commit(result.profile);
      handleEvents(result.events);
      return result.events;
    },
    openCrate: () => {
      const result = openCrate(profile, weekInfo.key);
      if (!result.reward) return;
      commit(result.profile);
      setLastReward(result.reward);
      sfx('crate');
      handleEvents([{ type: 'xp', amount: result.reward.xp }, ...result.events]);
      if (SQUAD_ENABLED) {
        const n = { common: 1, rare: 2, epic: 3, legendary: 5 }[result.reward.rarity] || 1;
        window.setTimeout(() => actions.grantLetters(n, language === 'zh' ? '補給箱' : 'Supply crate'), 900);
      }
    },
    nextWeek: () => {
      setLastReward(null);
      commit(advanceWeek(profile, weekInfo.key));
    },
    reset: () => {
      if (!window.confirm(tr('simReset'))) return;
      setLastReward(null);
      commit(createInitialProfile());
    }
  };

  return {
    language,
    tr,
    pick,
    profile,
    player,
    toggleSound,
    sfx,
    panel,
    setPanel,
    openPanel,
    toasts,
    floaters,
    promotion,
    setPromotion,
    lastReward,
    now,
    simulatedNow,
    daily,
    unclaimed,
    weekInfo,
    orders,
    questBoard: board,
    week,
    ordersDone,
    crateReady,
    level,
    rank,
    earnedCount,
    xpToRank,
    featured,
    nextGoal,
    latestMedals,
    goToFeature,
    deployOrder,
    deployAssigned,
    actions,
    totalMedals: ACHIEVEMENTS.length,
    rankForLevel
  };
}
