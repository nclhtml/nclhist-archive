import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Gem, Gift, X } from 'lucide-react';
import Medal from './Medal.jsx';
import { FitGrid } from './gameControls.jsx';
import { ACHIEVEMENTS, CATEGORIES, describeRule, evaluateAchievement } from './achievements.js';
import { translate } from './i18n.js';
import { derivedStats } from './mockProfile.js';
import { medalReward } from './rewards.js';

function ProgressRing({ ratio, size = 64, label }) {
  const radius = size / 2 - 5;
  const circumference = 2 * Math.PI * radius;
  return (
    <svg width={size} height={size} className="th-ring" aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={radius} className="th-ring-track" />
      <Motion.circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        className="th-ring-fill"
        strokeDasharray={circumference}
        initial={{ strokeDashoffset: circumference }}
        animate={{ strokeDashoffset: circumference * (1 - ratio) }}
        transition={{ duration: 1, ease: 'easeOut' }}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <text x="50%" y="54%" textAnchor="middle" className="th-ring-text">{label}</text>
    </svg>
  );
}

export { ProgressRing };

function MedalDetail({ achievement, profile, stats, language, onClose, claimable, onClaim }) {
  const tr = (key, vars) => translate(language, key, vars);
  const earnedAt = profile.earned[achievement.id];
  const hidden = achievement.secret && !earnedAt;
  const progress = evaluateAchievement(achievement, stats);
  const category = CATEGORIES.find(item => item.id === achievement.category);
  const pick = value => (language === 'zh' ? value.zh : value.en);

  return (
    <Motion.div className="th-overlay th-overlay--center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <Motion.div
        className={`th-detail th-detail--${achievement.tier}`}
        role="dialog"
        aria-modal="true"
        initial={{ scale: 0.7, rotateY: 90 }}
        animate={{ scale: 1, rotateY: 0 }}
        exit={{ scale: 0.7, opacity: 0 }}
        transition={{ type: 'spring', damping: 18 }}
        onClick={event => event.stopPropagation()}
      >
        <button type="button" className="th-icon-btn th-detail-close" onClick={onClose} aria-label={tr('close')}>
          <X size={18} />
        </button>
        <Motion.div
          className="th-detail-medal"
          animate={earnedAt ? { rotateY: [0, 360] } : {}}
          transition={{ duration: 1.2, ease: 'easeOut' }}
        >
          <Medal achievement={achievement} earned={Boolean(earnedAt)} size={120} />
        </Motion.div>

        <p className="th-kicker">{pick(category)} · {tr(`tier_${achievement.tier}`)}</p>
        <h3>{hidden ? '???' : pick(achievement.name)}</h3>
        {achievement.flavour && !hidden && <p className="th-flavour">“{pick(achievement.flavour)}”</p>}
        <p className="th-requirement">{hidden ? tr('secretHint') : describeRule(achievement.rule, language)}</p>

        {claimable && (
          <button type="button" className="th-claim-btn" onClick={onClaim}>
            <Gift size={16} /> {language === 'zh' ? '領取' : 'Claim'} <Gem size={14} /> {medalReward(achievement.id)}
          </button>
        )}
        {earnedAt ? (
          <p className="th-earned-date">
            {tr('earnedOn', { date: new Date(earnedAt).toLocaleDateString(language === 'zh' ? 'zh-HK' : 'en-GB') })}
          </p>
        ) : !hidden && (
          <div className="th-detail-progress">
            <span>{tr('progress')}</span>
            <div className="th-bar"><span style={{ width: `${progress.ratio * 100}%` }} /></div>
            <em>{progress.value.toLocaleString()} / {progress.target.toLocaleString()}</em>
          </div>
        )}
      </Motion.div>
    </Motion.div>
  );
}

export default function HallOfHonour({ profile, language, onClose, onSelectSound, unclaimed = [], onClaim }) {
  const tr = (key, vars) => translate(language, key, vars);
  const [category, setCategory] = useState('all');
  const [status, setStatus] = useState('all');
  const [selected, setSelected] = useState(null);
  const stats = useMemo(() => derivedStats(profile), [profile]);
  const earnedCount = Object.keys(profile.earned).length;
  const waiting = useMemo(() => new Set(unclaimed), [unclaimed]);
  const waitingIntel = unclaimed.reduce((sum, id) => sum + medalReward(id), 0);
  const zh = language === 'zh';

  const counts = useMemo(() => Object.fromEntries(CATEGORIES.map(item => {
    const inCategory = ACHIEVEMENTS.filter(a => a.category === item.id);
    return [item.id, [inCategory.filter(a => profile.earned[a.id]).length, inCategory.length]];
  })), [profile.earned]);

  const visible = ACHIEVEMENTS.filter(achievement => {
    if (category !== 'all' && achievement.category !== category) return false;
    const earned = Boolean(profile.earned[achievement.id]);
    if (status === 'claim') return waiting.has(achievement.id);
    if (status === 'earned') return earned;
    if (status === 'locked') return !earned;
    return true;
  });

  const pick = value => (language === 'zh' ? value.zh : value.en);
  const categoryIds = ['all', ...CATEGORIES.map(item => item.id)];
  const stepCategory = step => {
    const index = categoryIds.indexOf(category);
    setCategory(categoryIds[(index + step + categoryIds.length) % categoryIds.length]);
  };

  return (
    <Motion.div
      className="th-vault"
      role="dialog"
      aria-modal="true"
      aria-label={tr('hallOfHonour')}
      initial={{ opacity: 0, scale: 1.04 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 1.04 }}
    >
      <header className="th-vault-head">
        <button type="button" className="th-btn th-btn--ghost th-btn--small" onClick={onClose}>
          <ChevronLeft size={16} /> {tr('back')}
        </button>
        <div className="th-vault-title">
          <ProgressRing ratio={earnedCount / ACHIEVEMENTS.length} label={`${Math.round(earnedCount / ACHIEVEMENTS.length * 100)}%`} />
          <div>
            <h2>{tr('hallOfHonour')}</h2>
            <p className="th-muted">{tr('medalsCollected', { n: earnedCount, total: ACHIEVEMENTS.length })}</p>
          </div>
        </div>
      </header>

      {unclaimed.length > 0 && (
        <button type="button" className="th-claim-all" onClick={() => onClaim?.()}>
          <Gift size={18} />
          <span>
            <strong>{zh ? `領取全部 ${unclaimed.length} 個勳章獎勵` : `Claim all ${unclaimed.length} medal rewards`}</strong>
            <em><Gem size={12} /> +{waitingIntel.toLocaleString()} Intel</em>
          </span>
        </button>
      )}

      <div className="th-filters" role="toolbar">
        <div className="th-category-dial">
          <button type="button" onClick={() => stepCategory(-1)} aria-label={tr('prevCategory')}><ChevronLeft size={18} /></button>
          <span>
            <strong>{category === 'all' ? tr('all') : pick(CATEGORIES.find(item => item.id === category))}</strong>
            <em>{category === 'all' ? `${earnedCount}/${ACHIEVEMENTS.length}` : `${counts[category][0]}/${counts[category][1]}`}</em>
          </span>
          <button type="button" onClick={() => stepCategory(1)} aria-label={tr('nextCategory')}><ChevronRight size={18} /></button>
        </div>
        <div className="th-segment">
          {['all', 'earned', 'locked', ...(unclaimed.length || status === 'claim' ? ['claim'] : [])].map(value => (
            <button
              type="button"
              key={value}
              className={status === value ? 'is-active' : ''}
              onClick={() => setStatus(value)}
            >
              {value === 'claim' ? (
                <>{zh ? '獎勵' : 'Rewards'}{unclaimed.length > 0 && <i className="th-claim-count">{unclaimed.length}</i>}</>
              ) : tr(value)}
            </button>
          ))}
        </div>
      </div>

      <FitGrid
        className="th-medal-fit"
        items={visible}
        resetKey={`${category}|${status}`}
        language={language}
        options={{ minWidth: 78, rowHeight: 114, gap: 6, maxCols: 10 }}
        renderItem={achievement => {
          const earned = Boolean(profile.earned[achievement.id]);
          const hidden = achievement.secret && !earned;
          const progress = earned ? null : evaluateAchievement(achievement, stats);
          const claimable = waiting.has(achievement.id);
          return (
            <button
              type="button"
              key={achievement.id}
              className={`th-medal-card ${earned ? 'is-earned' : 'is-locked'} th-medal-card--${achievement.tier} ${claimable ? 'is-claimable' : ''}`}
              onClick={() => {
                onSelectSound?.();
                setSelected(achievement);
              }}
            >
              {claimable && <span className="th-claim-tag"><Gem size={9} />{medalReward(achievement.id)}</span>}
              <Medal achievement={achievement} earned={earned} size={50} />
              <span className="th-medal-name">{hidden ? '???' : pick(achievement.name)}</span>
              {progress && !hidden && (
                <span className="th-bar th-bar--thin"><span style={{ width: `${progress.ratio * 100}%` }} /></span>
              )}
            </button>
          );
        }}
      />

      <AnimatePresence>
        {selected && (
          <MedalDetail
            achievement={selected}
            profile={profile}
            stats={stats}
            language={language}
            onClose={() => setSelected(null)}
            claimable={waiting.has(selected.id)}
            onClaim={() => onClaim?.([selected.id])}
          />
        )}
      </AnimatePresence>
    </Motion.div>
  );
}
