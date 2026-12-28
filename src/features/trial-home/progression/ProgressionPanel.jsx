import React, { useState } from 'react';
import { motion as Motion } from 'framer-motion';
import { ChevronLeft, Eye, ListTree, Save } from 'lucide-react';
import { localizedTopic } from '../../knowledge-test/quizLanguage.js';
import { DEFAULT_TOPIC_TIER, tierOf } from './progressionModel.js';
import useProgression, { saveTopicTier, setPreviewRole } from './useProgression.js';
import './progression.css';

const TOPICS = Object.keys(DEFAULT_TOPIC_TIER);

// Superadmin-only: which access tier opens each knowledge-test topic, and a
// "preview as role" switch to see the war room the way a student would.
export default function ProgressionPanel({ language, onClose }) {
  const progression = useProgression();
  const zh = language === 'zh';
  const [draft, setDraft] = useState(() => Object.fromEntries(TOPICS.map(id => [id, tierOf(progression.topicTier, id)])));
  const [status, setStatus] = useState('');
  const tiers = progression.tiers.length
    ? progression.tiers
    : Array.from({ length: 10 }, (_, i) => ({ id: String(i + 1), name: `Tier ${i + 1}` }));
  const tierName = id => tiers.find(tier => tier.id === String(id))?.name || `Tier ${id}`;

  const save = async () => {
    setStatus('saving');
    try {
      await saveTopicTier(draft);
      setStatus('saved');
    } catch {
      setStatus('error');
    }
  };

  return (
    <Motion.div className="th-vault pg-panel" role="dialog" aria-modal="true" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <header className="pg-head">
        <button type="button" className="th-btn th-btn--ghost th-btn--small" onClick={onClose}><ChevronLeft size={16} /> {zh ? '返回' : 'Back'}</button>
        <h2><ListTree size={18} /> {zh ? '課題進度（試行）' : 'Topic progression (trial)'}</h2>
      </header>
      <p className="pg-note">
        {zh
          ? '每個課題會在所屬階段為學生的身分解鎖時開放（使用網站現有的階段開放日期）。每週任務亦只會使用已開放課題。'
          : 'Each topic opens when its tier unlocks for the student\u2019s role, using the tier dates already set for the archive. Weekly orders only use open topics.'}
      </p>

      <div className="pg-grid">
        {TOPICS.map(id => (
          <label key={id} className="pg-row">
            <span>{localizedTopic(id, language)}</span>
            <select value={draft[id]} onChange={event => { setDraft({ ...draft, [id]: Number(event.target.value) }); setStatus(''); }}>
              {tiers.map(tier => <option key={tier.id} value={Number(tier.id)}>{tier.name}</option>)}
            </select>
          </label>
        ))}
      </div>

      <div className="pg-actions">
        <button type="button" className="th-btn th-btn--gold" disabled={status === 'saving'} onClick={save}>
          <Save size={16} /> {zh ? '儲存' : 'Save'}
        </button>
        <span className={`pg-status is-${status}`}>
          {status === 'saved' ? (zh ? '已儲存' : 'Saved') : status === 'error' ? (zh ? '未能儲存' : 'Could not save') : ''}
        </span>
      </div>

      <div className="pg-preview">
        <label className="pg-row">
          <span><Eye size={14} /> {zh ? '以學生身分預覽' : 'Preview as role'}</span>
          <select value={progression.previewRole} onChange={event => setPreviewRole(event.target.value)}>
            <option value="">{zh ? '不預覽（全部開放）' : 'Off (everything open)'}</option>
            {progression.roles.map(role => <option key={role} value={role}>{role}</option>)}
          </select>
        </label>
        {progression.previewing && (
          <p className="pg-note">
            {progression.maxTier
              ? (zh ? `此身分現時已解鎖至：${tierName(progression.maxTier)}` : `This role has currently unlocked up to: ${tierName(progression.maxTier)}`)
              : (zh ? '此身分尚未解鎖任何階段。' : 'This role has no tiers unlocked yet.')}
          </p>
        )}
      </div>
    </Motion.div>
  );
}
