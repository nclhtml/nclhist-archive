import React from 'react';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import { Cross, Flag, Siren, Target } from 'lucide-react';
import { localizedTopic } from '../../knowledge-test/quizLanguage.js';
import { SECTORS, sectorStatus } from './frontModel.js';
import { frontStore } from './frontStore.js';
import { hospitalStore } from '../hospital/hospitalStore.js';
import { countsByTopic } from '../hospital/hospitalModel.js';
import './fronts.css';

const TEXT = {
  control: ['{n}% held', '控制 {n}%'],
  attack: ['UNDER ATTACK', '遭受攻擊'],
  captured: ['CAPTURED', '已攻佔'],
  wounded: ['{n} wounded', '{n} 傷兵'],
  locked: ['Not enough questions yet', '題目尚未足夠'],
  sealed: ['Unlocks: {tier}', '解鎖：{tier}'],
  defend: ['Defend: double gains', '防守：雙倍推進'],
  idle: ['Quiet for {n} days', '已 {n} 日無戰事']
};

// A sector tile: our colour pushes from the left, the enemy's from the right,
// and the front line sits where they meet.
export function SectorTile({ topic, status, language, orderTag, disabled, onSelect, index }) {
  const zh = language === 'zh';
  const t = (key, vars = {}) => TEXT[key][zh ? 1 : 0].replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
  const control = status.effective;
  return (
    <Motion.button
      type="button"
      className={`fr-sector ${status.underAttack ? 'is-attack' : ''} ${status.captured ? 'is-captured' : ''} ${topic.ready ? '' : 'is-locked'} ${topic.sealed ? 'is-sealed' : ''}`}
      disabled={disabled || !topic.ready}
      onClick={onSelect}
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ delay: index * 0.05 }}
      whileTap={{ scale: 0.97 }}
    >
      <span className="fr-terrain" aria-hidden="true">
        <Motion.span className="fr-ours" initial={{ width: 0 }} animate={{ width: `${control}%` }} transition={{ duration: 0.9, ease: 'easeOut' }} />
        <Motion.span className="fr-line" initial={{ left: 0 }} animate={{ left: `${control}%` }} transition={{ duration: 0.9, ease: 'easeOut' }}>
          <Flag size={14} />
        </Motion.span>
        {status.underAttack && (
          <span className="fr-arrows">
            <i /><i /><i />
          </span>
        )}
      </span>
      <span className="fr-sector-head">
        <strong>{localizedTopic(topic.id, language)}</strong>
        {orderTag && <span className="fr-order"><Target size={10} /> {orderTag}</span>}
      </span>
      <span className="fr-sector-meta">
        {status.captured ? <span className="fr-badge is-captured"><Flag size={10} /> {t('captured')}</span>
          : status.underAttack ? <span className="fr-badge is-attack"><Siren size={10} /> {t('attack')}</span>
            : <span>{topic.ready ? t('control', { n: Math.round(control) }) : topic.sealed ? t('sealed', { tier: topic.sealed }) : t('locked')}</span>}
        {status.casualties > 0 && <span className="fr-badge is-wounded"><Cross size={10} /> {t('wounded', { n: status.casualties })}</span>}
      </span>
      {status.underAttack && <span className="fr-defend">{t('defend')}</span>}
      {!status.underAttack && status.idleDays >= 2 && <span className="fr-idle">{t('idle', { n: status.idleDays })}</span>}
    </Motion.button>
  );
}

// The campaign map for one theme.
export default function FrontMap({ theme, topics, language, now, disabled, orderTagFor, onSelect }) {
  const fronts = frontStore.useStore();
  const hospital = hospitalStore.useStore();
  const wounded = countsByTopic(hospital);
  const sectors = SECTORS.filter(sector => sector.theme === theme)
    .map(sector => ({ sector, topic: topics.find(topic => topic.id === sector.id) }))
    .filter(item => item.topic);
  const held = sectors.length ? Math.round(sectors.reduce((sum, item) => sum + sectorStatus(fronts, item.sector.id, now, wounded[item.sector.id] || 0).effective, 0) / sectors.length) : 0;

  return (
    <div className={`fr-map fr-map--${theme}`}>
      <div className="fr-map-legend">
        <span className="fr-swatch is-ours" /> {language === 'zh' ? '我方' : 'Our lines'}
        <span className="fr-swatch is-enemy" /> {language === 'zh' ? '未掌握' : 'Not yet mastered'}
        <strong>{language === 'zh' ? `戰區控制 ${held}%` : `Theatre held ${held}%`}</strong>
      </div>
      <div className="fr-grid">
        <AnimatePresence>
          {sectors.map(({ sector, topic }, index) => (
            <SectorTile
              key={sector.id}
              index={index}
              topic={topic}
              status={sectorStatus(fronts, sector.id, now, wounded[sector.id] || 0)}
              language={language}
              orderTag={orderTagFor(sector.id)}
              disabled={disabled}
              onSelect={() => onSelect(sector.id)}
            />
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
