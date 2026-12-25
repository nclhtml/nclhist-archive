import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../../LanguageContext.jsx';
import { ACHIEVEMENTS, ACHIEVEMENTS_BY_ID, evaluateAchievement } from './achievements.js';
import { FEATURES, translate } from './i18n.js';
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
import { WEEK_MS, describeOrder, generateWeeklyOrders, hkWeek } from './weeklyOrders.js';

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
  const [sound, setSound] = useState(loadSoundEnabled);
  const [panel, setPanel] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [floaters, setFloaters] = useState([]);
  const [promotion, setPromotion] = useState(null);
  const [lastReward, setLastReward] = useState(null);
  const toastId = useRef(0);

  const now = useNow(30000);
  const simulatedNow = now + profile.weekOffset * WEEK_MS;
  const weekInfo = useMemo(() => hkWeek(simulatedNow), [simulatedNow]);
  const orders = useMemo(() => generateWeeklyOrders(weekInfo.key), [weekInfo.key]);
  const week = weekState(profile, weekInfo.key);
  const ordersDone = orders.filter(order => (week.progress[order.id] || 0) >= order.target).length;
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

  const actions = {
    simulate: drill => {
      const result = simulateDrill(profile, orders, weekInfo.key, drill);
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
    sound,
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
    weekInfo,
    orders,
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
