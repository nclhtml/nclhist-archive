import React from 'react';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import { Flame, Gem, Volume2, VolumeX } from 'lucide-react';
import { useLanguage } from '../../LanguageContext.jsx';
import HallOfHonour from './HallOfHonour.jsx';
import Medal from './Medal.jsx';
import WeeklyOrders from './WeeklyOrders.jsx';

export function RankInsignia({ index, size = 34 }) {
  const shapes = [];
  if (index === 0) {
    shapes.push(<circle key="c" cx="20" cy="20" r="7" fill="none" stroke="currentColor" strokeWidth="3" />);
  } else if (index <= 3) {
    for (let i = 0; i < index; i += 1) {
      const y = 12 + i * 7;
      shapes.push(<polyline key={i} points={`8,${y + 6} 20,${y} 32,${y + 6}`} fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinejoin="round" />);
    }
  } else if (index <= 5) {
    for (let i = 0; i < index - 3; i += 1) {
      shapes.push(<rect key={i} x={index === 4 ? 16 : 10 + i * 13} y="8" width="7" height="24" rx="1.5" fill="currentColor" />);
    }
  } else {
    const stars = index - 5;
    for (let i = 0; i < stars; i += 1) {
      const cx = 20 + (i - (stars - 1) / 2) * 9;
      shapes.push(<text key={i} x={cx} y="26" textAnchor="middle" fontSize="13" fill="currentColor">★</text>);
    }
  }
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} className="th-insignia" aria-hidden="true">
      {shapes}
    </svg>
  );
}

export function PlayerHud({ campaign, className = '', compact = false, showLanguage = false }) {
  const { tr, pick, rank, level, profile, sound, toggleSound, floaters } = campaign;
  const { language, setLanguage } = useLanguage();

  return (
    <header className={`th-hud ${compact ? 'th-hud--compact' : ''} ${className}`}>
      <div className="th-hud-player">
        <div className="th-avatar">
          <RankInsignia index={rank.index} />
          <span className="th-avatar-level" aria-label={`${tr('level')} ${level.level}`}>{level.level}</span>
        </div>
        <div className="th-hud-id">
          <p className="th-hud-rank">{pick(rank)}</p>
          <div className="th-xpbar" aria-label={`${level.into}/${level.needed} XP`}>
            <Motion.span
              initial={false}
              animate={{ width: `${level.progress * 100}%` }}
              transition={{ type: 'spring', damping: 20 }}
            />
            <em>{level.into}/{level.needed} {tr('xp')}</em>
          </div>
        </div>
      </div>

      <div className="th-hud-stats">
        <span className="th-stat" title={tr('weekStreak', { n: profile.stats.weeklyStreak })}>
          <Flame size={16} className="th-flame" /> {profile.stats.weeklyStreak}
        </span>
        <span className="th-stat" title={tr('intel')}>
          <Gem size={16} className="th-gem" /> {profile.intel.toLocaleString()}
        </span>
        <button
          type="button"
          className="th-icon-btn"
          onClick={toggleSound}
          aria-label={sound ? tr('soundOff') : tr('soundOn')}
          title={sound ? tr('soundOff') : tr('soundOn')}
        >
          {sound ? <Volume2 size={18} /> : <VolumeX size={18} />}
        </button>
        {showLanguage && setLanguage && (
          <button
            type="button"
            className="th-icon-btn th-lang-btn"
            onClick={() => setLanguage(language === 'zh' ? 'en' : 'zh')}
            aria-label={language === 'zh' ? 'English' : '繁體中文'}
            title={language === 'zh' ? 'English' : '繁體中文'}
          >
            {language === 'zh' ? 'EN' : '中'}
          </button>
        )}
      </div>

      <AnimatePresence>
        {floaters.map(floater => (
          <Motion.span
            key={floater.id}
            className="th-floater"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: -24 }}
            exit={{ opacity: 0, y: -40 }}
          >
            {floater.text}
          </Motion.span>
        ))}
      </AnimatePresence>
    </header>
  );
}

// Toasts, weekly orders sheet, Hall of Honour vault and promotion modal.
export function CampaignOverlays({ campaign }) {
  const {
    language, tr, pick, toasts, panel, setPanel, orders, week, weekInfo, simulatedNow,
    lastReward, actions, profile, sfx, promotion, setPromotion, rankForLevel
  } = campaign;

  return (
    <>
      <div className="th-toasts" aria-live="polite">
        <AnimatePresence>
          {toasts.map(toast => (
            <Motion.div
              key={toast.id}
              className={`th-toast th-toast--${toast.kind}`}
              initial={{ opacity: 0, y: -30, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 60 }}
            >
              {toast.achievement && <Medal achievement={toast.achievement} size={38} />}
              <div>
                <p className="th-toast-title">{toast.title}</p>
                <p className="th-toast-body">{toast.achievement ? pick(toast.achievement.name) : toast.body}</p>
              </div>
            </Motion.div>
          ))}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {panel === 'orders' && (
          <WeeklyOrders
            key="orders"
            language={language}
            orders={orders}
            week={week}
            weekInfo={weekInfo}
            now={simulatedNow}
            lastReward={lastReward}
            onClose={() => setPanel(null)}
            onDeploy={campaign.deployOrder}
            assigned={campaign.assigned || []}
            onDeployAssigned={campaign.deployAssigned}
            onSimulate={actions.simulate}
            onOpenCrate={actions.openCrate}
            onNextWeek={actions.nextWeek}
            onReset={actions.reset}
          />
        )}
        {panel === 'honour' && (
          <HallOfHonour
            key="honour"
            profile={profile}
            language={language}
            onClose={() => setPanel(null)}
            onSelectSound={() => sfx('tap')}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {promotion && (
          <Motion.div
            className="th-overlay th-overlay--center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPromotion(null)}
          >
            <Motion.div
              className="th-promotion"
              role="alertdialog"
              aria-modal="true"
              initial={{ scale: 0.4, rotate: -8 }}
              animate={{ scale: 1, rotate: 0 }}
              exit={{ scale: 0.6, opacity: 0 }}
              transition={{ type: 'spring', damping: 12 }}
              onClick={event => event.stopPropagation()}
            >
              <span className="th-rays" aria-hidden="true" />
              <div className="th-promotion-badge">
                <RankInsignia index={rankForLevel(promotion).index} size={72} />
              </div>
              <h2>{tr('levelUp')}</h2>
              <p>{tr('levelUpBody', { level: promotion, rank: pick(rankForLevel(promotion)) })}</p>
              <button type="button" className="th-btn th-btn--gold" onClick={() => setPromotion(null)}>
                {tr('ok')}
              </button>
            </Motion.div>
          </Motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
