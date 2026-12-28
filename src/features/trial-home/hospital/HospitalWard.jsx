import React from 'react';
import { motion as Motion } from 'framer-motion';
import { AlertTriangle, BriefcaseMedical, Cross, HeartPulse, Stethoscope } from 'lucide-react';
import { localizedTopic } from '../../knowledge-test/quizLanguage.js';
import { TREAT_LIMIT, discharge, triage } from './hospitalModel.js';
import { hospitalStore } from './hospitalStore.js';
import useSquad, { medkitsLeft, spendMedkit } from '../squad/useSquad.js';
import './hospital.css';

const TEXT = {
  title: ['Field Hospital', '野戰醫院'],
  intro: ['Questions you got wrong are wounded soldiers. Treat them — answer them correctly — before going back to the front. Each one weakens its sector by 5% and blocks capturing it.', '答錯的題目就是傷兵。返回前線前先治療他們（答對該題）。每名傷兵令其戰區控制 -5%，並阻止攻佔。'],
  empty: ['No wounded. Your forces are at full strength!', '沒有傷兵，部隊狀態完美！'],
  treat: ['Treat {n} wounded', '治療 {n} 名傷兵'],
  treatTopic: ['Treat', '治療'],
  critical: ['CRITICAL', '危急'],
  criticalNote: ['Critical cases (over 7 days) give bonus XP when treated.', '危急傷兵（超過 7 日）治療後有額外經驗。'],
  rescued: ['{n} rescued so far', '已救回 {n} 名'],
  medkit: ['Medkit ({n})', '急救包（{n}）'],
  wounds: ['×{n}', '×{n}'],
  limit: ['A treatment round takes up to {n} wounded, critical first.', '每輪治療最多 {n} 名，危急優先。']
};

export default function HospitalWard({ language, now, busy, onTreat, week, sfx }) {
  const zh = language === 'zh';
  const t = (key, vars = {}) => TEXT[key][zh ? 1 : 0].replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
  const hospital = hospitalStore.useStore();
  const squad = useSquad();
  const list = triage(hospital, now);
  const groups = list.reduce((acc, item) => {
    (acc[item.topic] ||= []).push(item);
    return acc;
  }, {});
  const kits = Math.min(squad.items.medkit || 0, medkitsLeft(week));

  const heal = id => {
    if (!spendMedkit(week)) return;
    hospitalStore.set(state => discharge(state, [id]).state);
    sfx?.('order');
  };

  return (
    <div className="hp-ward">
      <div className="hp-head">
        <p>{t('intro')}</p>
        <div className="hp-head-actions">
          <button type="button" className="br-btn br-btn--gold" disabled={busy || !list.length} onClick={() => onTreat(list.slice(0, TREAT_LIMIT).map(item => item.id))}>
            <Stethoscope size={16} /> {t('treat', { n: Math.min(TREAT_LIMIT, list.length) })}
          </button>
          <span className="hp-rescued"><HeartPulse size={13} /> {t('rescued', { n: hospital.rescued })}</span>
        </div>
        {list.length > TREAT_LIMIT && <p className="hp-note">{t('limit', { n: TREAT_LIMIT })}</p>}
        {list.some(item => item.critical) && <p className="hp-note"><AlertTriangle size={12} /> {t('criticalNote')}</p>}
      </div>

      {list.length === 0 ? (
        <p className="hp-empty"><Cross size={28} /> {t('empty')}</p>
      ) : (
        <div className="hp-wards">
          {Object.entries(groups).map(([topic, items]) => (
            <section key={topic} className="hp-room">
              <header>
                <strong>{localizedTopic(topic, language)}</strong>
                <button type="button" className="br-btn br-btn--ghost" disabled={busy} onClick={() => onTreat(items.slice(0, TREAT_LIMIT).map(item => item.id))}>
                  {t('treatTopic')} {items.length}
                </button>
              </header>
              <ul>
                {items.map((item, i) => (
                  <Motion.li key={item.id} className={`hp-bed ${item.critical ? 'is-critical' : ''}`} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.03 }}>
                    <span className="hp-bed-icon"><Cross size={14} /></span>
                    <span className="hp-bed-text">{item.prompt || item.id}</span>
                    {item.critical && <em className="hp-critical">{t('critical')}</em>}
                    {item.wounds > 1 && <em className="hp-wounds">{t('wounds', { n: item.wounds })}</em>}
                    {kits > 0 && (
                      <button type="button" className="hp-kit" onClick={() => heal(item.id)} title={t('medkit', { n: kits })}>
                        <BriefcaseMedical size={13} />
                      </button>
                    )}
                  </Motion.li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
