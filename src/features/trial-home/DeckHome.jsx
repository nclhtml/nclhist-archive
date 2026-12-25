import React from 'react';
import { motion as Motion } from 'framer-motion';
import { ChevronRight, Flame, Target, Trophy } from 'lucide-react';
import { useAuth } from '../../main.jsx';
import Medal from './Medal.jsx';
import { ProgressRing } from './HallOfHonour.jsx';
import { CampaignOverlays, PlayerHud } from './CampaignUI.jsx';
import { FEATURES } from './i18n.js';
import { ASSET, commanderName } from './useCampaign.js';
import { describeOrder, formatCountdown } from './weeklyOrders.js';

const MAP_PINS = [
  { x: 6, y: 10, delay: 0 },
  { x: 46, y: 6, delay: 0.6 },
  { x: 60, y: 92, delay: 1.2 },
  { x: 94, y: 12, delay: 1.8 },
  { x: 28, y: 96, delay: 2.4 }
];

export default function DeckHome({ campaign, layoutSwitch }) {
  const { user } = useAuth();
  const {
    language, tr, pick, profile, rank, orders, ordersDone, crateReady, featured, weekInfo,
    simulatedNow, xpToRank, nextGoal, earnedCount, totalMedals, latestMedals, goToFeature, openPanel
  } = campaign;

  return (
    <div className="th-root">
      <div className="th-backdrop" style={{ backgroundImage: `url(${ASSET}hq-table.webp)` }} aria-hidden="true" />
      <div className="th-grain" aria-hidden="true" />

      <div className="th-shell">
        <div className="th-topline">
          <div className="th-trial-ribbon">{tr('trialRibbon')}</div>
          {layoutSwitch}
        </div>

        <PlayerHud campaign={campaign} />

        <section className="th-hero">
          <div className="th-pins" aria-hidden="true">
            {MAP_PINS.map(pin => (
              <span key={`${pin.x}-${pin.y}`} className="th-pin" style={{ left: `${pin.x}%`, top: `${pin.y}%`, animationDelay: `${pin.delay}s` }} />
            ))}
          </div>

          <Motion.div className="th-hero-copy" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
            <p className="th-kicker">{tr('hqTitle')}</p>
            <h1>{tr('greeting', { name: `${pick(rank)} ${commanderName(user)}` })}</h1>
            <p className="th-streak-line">
              <Flame size={16} className="th-flame" /> {tr('weekStreak', { n: profile.stats.weeklyStreak })}
            </p>
          </Motion.div>

          <Motion.button
            type="button"
            className={`th-orders-btn ${crateReady ? 'has-crate' : ''}`}
            onClick={() => openPanel('orders')}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.15 }}
          >
            <ProgressRing ratio={ordersDone / orders.length} size={74} label={`${ordersDone}/${orders.length}`} />
            <span className="th-orders-copy">
              <span className="th-orders-title">{tr('weeklyOrders')}</span>
              {featured && <span className="th-orders-featured">{describeOrder(featured, language)}</span>}
              <span className="th-orders-timer">{tr('resetsIn', { time: formatCountdown(weekInfo.end - simulatedNow, language) })}</span>
            </span>
            {crateReady ? (
              <img src={`${ASSET}crate.webp`} alt="" className="th-orders-crate" />
            ) : (
              <ChevronRight size={26} />
            )}
            {(crateReady || ordersDone < orders.length) && <span className="th-alert">!</span>}
          </Motion.button>

          <div className="th-goals">
            {rank.next && (
              <div className="th-goal">
                <Target size={16} />
                <span>{tr('toNextRank', { xp: xpToRank.toLocaleString(), rank: pick(rank.next) })}</span>
              </div>
            )}
            {nextGoal && (
              <button type="button" className="th-goal th-goal--medal" onClick={() => openPanel('honour')}>
                <Medal achievement={nextGoal.achievement} earned={false} size={22} />
                <span>{tr('closestMedal', { name: pick(nextGoal.achievement.name), pct: Math.floor(nextGoal.ratio * 100) })}</span>
              </button>
            )}
          </div>
        </section>

        <section aria-labelledby="th-deck-title">
          <h2 id="th-deck-title" className="th-section-title">{tr('missionDeck')}</h2>
          <div className="th-deck">
            {FEATURES.map((feature, index) => {
              const unvisited = !profile.stats.visited[feature.id];
              let badge = null;
              if (feature.id === 'knowledge') badge = tr('ordersDone', { done: ordersDone, total: orders.length });
              else if (feature.id === 'honour') badge = `${earnedCount}/${totalMedals}`;
              else if (unvisited) badge = tr('newBadge');

              return (
                <Motion.button
                  type="button"
                  key={feature.id}
                  className={`th-card th-card--${feature.id}`}
                  onClick={() => goToFeature(feature)}
                  initial={{ opacity: 0, y: 24, rotate: index % 2 ? 1.5 : -1.5 }}
                  animate={{ opacity: 1, y: 0, rotate: 0 }}
                  transition={{ delay: 0.2 + index * 0.06, type: 'spring', damping: 18 }}
                  whileHover={{ y: -6, rotate: index % 2 ? 0.8 : -0.8 }}
                  whileTap={{ scale: 0.96 }}
                >
                  <img src={`${ASSET}tile-${feature.id}.webp`} alt="" loading="lazy" />
                  <span className="th-card-shade" />
                  {badge && <span className={`th-card-badge ${unvisited && feature.id !== 'honour' && feature.id !== 'knowledge' ? 'is-new' : ''}`}>{badge}</span>}
                  <span className="th-card-copy">
                    <span className="th-card-code">{language === 'zh' ? feature.codeZh : feature.codeEn}</span>
                    <span className="th-card-title">{pick(feature)}</span>
                  </span>
                </Motion.button>
              );
            })}
          </div>
        </section>

        <section className="th-honour-strip">
          <div className="th-honour-head">
            <h2 className="th-section-title"><Trophy size={18} /> {tr('latestMedals')}</h2>
            <button type="button" className="th-btn th-btn--small" onClick={() => openPanel('honour')}>
              {tr('viewAll')} · {tr('medalsCollected', { n: earnedCount, total: totalMedals })}
            </button>
          </div>
          <ul className="th-honour-row">
            {latestMedals.map(achievement => (
              <li key={achievement.id} title={pick(achievement.name)}>
                <Medal achievement={achievement} size={48} />
                <span>{pick(achievement.name)}</span>
              </li>
            ))}
          </ul>
        </section>

        <p className="th-hypothesis th-hypothesis--page">{tr('hypothesis')}</p>
      </div>

      <CampaignOverlays campaign={campaign} />
    </div>
  );
}
