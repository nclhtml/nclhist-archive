import React, { useState } from 'react';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import { CalendarCheck, Check, ChevronLeft, Gem, Gift, Lock, X } from 'lucide-react';
import { CommemorativeMedal } from './Medal.jsx';
import { checkInReward } from './rewards.js';

const TEXT = {
  title: ['Daily Check-in', '每日報到'],
  back: ['Back', '返回'],
  monthPrize: ['This month’s commemorative medal', '本月紀念勳章'],
  everyDay: ['Check in on every day of the month to earn it.', '每月每天報到即可獲得。'],
  earned: ['Earned! Added to your collection.', '已獲得！已加入收藏。'],
  missed: ['A day was missed — try again next month. Daily rewards still count.', '已錯過一天，下個月再挑戰。每日獎勵照樣有效。'],
  onTrack: ['On track · {n}/{total} days', '進度 {n}/{total} 天'],
  claim: ['Claim today’s supplies', '領取今日補給'],
  claimed: ['Supplies claimed — come back tomorrow', '今日已領取，明天再來'],
  milestone: ['Milestone', '里程碑'],
  checkins: ['{n} check-ins', '{n} 次報到'],
  rewardTitle: ['Supplies received', '已收到補給'],
  medalTitle: ['Commemorative medal awarded!', '獲頒紀念勳章！'],
  ok: ['Great', '好'],
  trial: ['Trial tools', '試行工具'],
  nextDay: ['Next day', '下一天'],
  fill: ['Mark earlier days', '補記之前日子'],
  weekdays: [['M', 'T', 'W', 'T', 'F', 'S', 'S'], ['一', '二', '三', '四', '五', '六', '日']]
};

const MILESTONES = [3, 7, 14, 21];

export default function DailyPanel({ campaign, onClose }) {
  const { language, daily, actions, sfx } = campaign;
  const zh = language === 'zh';
  const t = (key, vars = {}) => TEXT[key][zh ? 1 : 0].replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
  const [result, setResult] = useState(null);

  const { year, month, day, daysInMonth, days, count, claimedToday, medalPossible, commemorative, medalEarned } = daily;
  const firstWeekday = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
  const checked = new Set(days);
  const monthName = new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString(zh ? 'zh-HK' : 'en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const todayReward = checkInReward(count + 1, daysInMonth);

  // Which check-in number would land on a future date if the player keeps coming daily.
  const slotFor = date => count + (claimedToday ? 0 : 1) + (date - day);

  const claim = () => {
    const reward = actions.checkIn();
    if (reward) setResult(reward);
  };

  const journey = [...MILESTONES, daysInMonth];

  return (
    <Motion.div className="th-vault pl-panel dl-panel" role="dialog" aria-modal="true" aria-label={t('title')}
      initial={{ opacity: 0, scale: 1.03 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.03 }}>
      <header className="pl-head">
        <button type="button" className="th-btn th-btn--ghost th-btn--small" onClick={onClose}>
          <ChevronLeft size={16} /> {t('back')}
        </button>
        <h2><CalendarCheck size={18} /> {t('title')}</h2>
      </header>

      <section className={`dl-prize ${medalEarned ? 'is-earned' : medalPossible ? '' : 'is-missed'}`}>
        <div className="dl-prize-medal">
          <CommemorativeMedal month={month} year={year} earned={medalEarned || medalPossible} size={64} />
          {!medalEarned && !medalPossible && <Lock size={18} className="dl-prize-lock" />}
        </div>
        <div className="dl-prize-text">
          <span className="dl-kicker">{t('monthPrize')} · {monthName}</span>
          <strong>{zh ? commemorative.zh : commemorative.en} <em>({commemorative.year})</em></strong>
          <p>{medalEarned ? t('earned') : medalPossible ? t('everyDay') : t('missed')}</p>
          <div className="dl-progress">
            <div className="th-bar"><span style={{ width: `${(count / daysInMonth) * 100}%` }} /></div>
            <em>{t('onTrack', { n: count, total: daysInMonth })}</em>
          </div>
        </div>
      </section>

      <ol className="dl-journey" aria-label={t('milestone')}>
        {journey.map(n => {
          const reward = checkInReward(n, daysInMonth);
          const reached = count >= n;
          return (
            <li key={n} className={`${reached ? 'is-reached' : ''} ${n === daysInMonth ? 'is-final' : ''}`}>
              <span className="dl-node">{reached ? <Check size={14} /> : n === daysInMonth ? '★' : <Gift size={13} />}</span>
              <strong>{n}</strong>
              <em><Gem size={9} />{reward.intel}</em>
            </li>
          );
        })}
      </ol>

      <div className="dl-calendar" role="grid" aria-label={monthName}>
        {TEXT.weekdays[zh ? 1 : 0].map((name, index) => <span key={`w${index}`} className="dl-weekday">{name}</span>)}
        {Array.from({ length: firstWeekday }, (_, index) => <span key={`e${index}`} />)}
        {Array.from({ length: daysInMonth }, (_, index) => {
          const date = index + 1;
          const done = checked.has(date);
          const isToday = date === day;
          const past = date < day && !done;
          const slot = date >= day ? slotFor(date) : null;
          const reward = slot && slot <= daysInMonth && date > day ? checkInReward(slot, daysInMonth) : null;
          const special = reward && reward.kind !== 'day';
          return (
            <span
              key={date}
              role="gridcell"
              className={`dl-day ${done ? 'is-done' : ''} ${isToday ? 'is-today' : ''} ${past ? 'is-missed' : ''} ${special ? `is-${reward.kind}` : ''}`}
            >
              <b>{date}</b>
              {done ? <Check size={14} className="dl-stamp" />
                : past ? <X size={12} />
                  : isToday ? <Gem size={11} />
                    : special ? (reward.kind === 'commemorative' ? '★' : <Gift size={11} />) : null}
            </span>
          );
        })}
      </div>

      <button type="button" className="dl-claim" disabled={claimedToday} onClick={claim}>
        {claimedToday ? t('claimed') : (
          <>
            <Gift size={18} /> {t('claim')}
            <span className="dl-claim-reward"><Gem size={13} /> {todayReward.intel} · {todayReward.xp} XP</span>
          </>
        )}
      </button>

      <div className="dl-trial">
        <span>{t('trial')}</span>
        <button type="button" onClick={() => { sfx('tap'); actions.nextDay(); }}>{t('nextDay')}</button>
        <button type="button" onClick={() => { sfx('tap'); actions.fillEarlierDays(); }}>{t('fill')}</button>
      </div>

      <AnimatePresence>
        {result && (
          <Motion.div className="th-overlay th-overlay--center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setResult(null)}>
            <Motion.div
              className={`dl-result ${result.kind === 'commemorative' ? 'is-medal' : ''}`}
              role="alertdialog"
              aria-modal="true"
              initial={{ scale: 0.6, rotate: -4 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', damping: 14 }}
              onClick={event => event.stopPropagation()}
            >
              {result.kind === 'commemorative'
                ? <CommemorativeMedal month={month} year={year} size={120} />
                : <Gift size={56} className="dl-result-icon" />}
              <h3>{result.kind === 'commemorative' ? t('medalTitle') : t('rewardTitle')}</h3>
              {result.kind === 'commemorative' && <p>{zh ? commemorative.zh : commemorative.en}</p>}
              <p className="dl-result-amount"><Gem size={16} /> +{result.intel} Intel · +{result.xp} XP</p>
              {result.kind === 'milestone' && <p className="dl-result-note">{t('milestone')} · {t('checkins', { n: result.n })}</p>}
              <button type="button" className="th-claim-btn" onClick={() => setResult(null)}>{t('ok')}</button>
            </Motion.div>
          </Motion.div>
        )}
      </AnimatePresence>
    </Motion.div>
  );
}
