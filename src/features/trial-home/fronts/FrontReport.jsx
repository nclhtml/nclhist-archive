import React from 'react';
import { motion as Motion } from 'framer-motion';
import { Ban, Cross, Flag, Shield } from 'lucide-react';
import { localizedTopic } from '../../knowledge-test/quizLanguage.js';

// Debrief: each touched sector animates from its old line to the new one.
export default function FrontReport({ outcome, language }) {
  if (!outcome || (!outcome.changes.length && !outcome.rescued && !outcome.admitted)) return null;
  const zh = language === 'zh';
  return (
    <section className="fr-report" aria-label={zh ? '戰線報告' : 'Front report'}>
      <span className="br-kicker">{zh ? '戰線報告' : 'Front report'}</span>
      {outcome.changes.map((change, i) => {
        const delta = Math.round(change.after - change.before);
        return (
          <div key={change.id} className={`fr-report-row ${delta >= 0 ? 'is-up' : 'is-down'}`}>
            <span className="fr-report-name">{localizedTopic(change.id, language)}</span>
            <span className="fr-report-bar">
              <Motion.span className="fr-report-fill" initial={{ width: `${change.before}%` }} animate={{ width: `${change.after}%` }} transition={{ delay: 0.4 + i * 0.25, duration: 1.1, ease: 'easeOut' }} />
              <Motion.span className="fr-report-flag" initial={{ left: `${change.before}%` }} animate={{ left: `${change.after}%` }} transition={{ delay: 0.4 + i * 0.25, duration: 1.1, ease: 'easeOut' }}>
                <Flag size={12} />
              </Motion.span>
            </span>
            <Motion.strong initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.2 + i * 0.25 }}>
              {delta >= 0 ? `+${delta}` : delta}
            </Motion.strong>
            {change.defended && delta > 0 && <em className="fr-report-tag"><Shield size={10} /> {zh ? '成功防守' : 'Defended'}</em>}
            {change.firstCapture && (
              <Motion.em className="fr-report-tag is-capture" initial={{ scale: 2, opacity: 0, rotate: -15 }} animate={{ scale: 1, opacity: 1, rotate: -6 }} transition={{ delay: 1.6 + i * 0.25, type: 'spring' }}>
                <Flag size={10} /> {zh ? '攻佔！' : 'CAPTURED!'}
              </Motion.em>
            )}
            {change.blocked && <em className="fr-report-tag is-blocked"><Ban size={10} /> {zh ? '先治療傷兵' : 'Treat wounded first'}</em>}
          </div>
        );
      })}
      {(outcome.rescued > 0 || outcome.admitted > 0) && (
        <p className="fr-report-hospital">
          <Cross size={12} />
          {outcome.rescued > 0 && <span>{zh ? `救回 ${outcome.rescued} 名傷兵` : `${outcome.rescued} wounded rescued`}</span>}
          {outcome.admitted > 0 && <span>{zh ? `${outcome.admitted} 名新傷兵送往野戰醫院` : `${outcome.admitted} new casualties sent to the field hospital`}</span>}
        </p>
      )}
    </section>
  );
}
