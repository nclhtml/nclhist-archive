import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { ClipboardList, Gamepad2, Play } from 'lucide-react';
import Exercises from '../../Exercises.jsx';
import RoomShell from './RoomShell.jsx';
import { FitGrid } from './gameControls.jsx';
import useCampaign, { ASSET } from './useCampaign.js';
import './trial-home.css';
import './briefing.css';
import './rooms.css';
import LoadingBar from './LoadingBar.jsx';

const TEXT = {
  title: ['Field Simulations', '實地模擬'],
  kicker: ['Strategy table', '戰略沙盤'],
  tabSims: ['Simulations', '歷史模擬'],
  tabAssigned: ['Assigned', '指派練習'],
  play: ['Enter', '進入'],
  open: ['Open', '開啟'],
  manage: ['View and manage', '檢視及管理'],
  publicTag: ['Open to all · no sign-in', '公開 · 毋須登入'],
  emptyAssigned: ['No exercises are assigned to you right now.', '暫時沒有指派給你的練習。'],
  signIn: ['Sign in to see exercises assigned to your class.', '請先登入以查看指派給你班別的練習。'],
  loading: ['Setting out the pieces…', '正在佈置沙盤…'],
  retry: ['Retry', '重試']
};

const SIMULATIONS = [
  {
    id: 'peace-table',
    to: '/peace-table',
    art: 'sim-peace-table.webp',
    year: '1919',
    en: { title: 'China at the Peace Table', role: 'Wellington Koo · Paris', blurb: 'Make four decisions at the Paris Peace Conference and receive a personalised conference record.' },
    zh: { title: '巴黎和會上的中國', role: '顧維鈞 · 巴黎', blurb: '在巴黎和會上作出四個決定，並取得專屬的會議紀錄。' }
  },
  {
    id: 'girl-next-door',
    to: '/girl-next-door',
    art: 'sim-girl-next-door.webp',
    year: '1932–1943',
    en: { title: 'The Girl Next Door', role: 'Anna · Berlin', blurb: 'Choose between friendship and fear in Nazi Berlin, then read the real stories behind it.' },
    zh: { title: '隔壁的女孩', role: '安娜 · 柏林', blurb: '在納粹時期的柏林，於友誼與恐懼之間抉擇，再閱讀背後的真實故事。' }
  }
];

function AssignedList({ data, language, t, onOpen }) {
  if (!data.signedIn) return <p className="br-empty">{t('signIn')}</p>;
  if (data.status === 'loading') return <LoadingBar label={t('loading')} />;
  if (data.status === 'error') {
    return (
      <div className="br-empty">
        <p>{data.error}</p>
        <button type="button" className="br-btn" onClick={data.retry}>{t('retry')}</button>
      </div>
    );
  }
  return (
    <FitGrid
      items={data.exercises}
      resetKey="assigned"
      language={language}
      options={{ minWidth: 160, rowHeight: 132, gap: 14, maxCols: 4 }}
      empty={<p className="br-empty">{t('emptyAssigned')}</p>}
      renderItem={exercise => (
        <button type="button" key={exercise.id} className="fn-folder sim-order" onClick={() => onOpen(exercise)}>
          <span className="br-folder-tab"><ClipboardList size={11} /></span>
          <strong>{exercise.title}</strong>
          <span className="sim-order-desc">{exercise.description}</span>
          <span className="sim-order-go">{data.isAdmin ? t('manage') : t('open')} →</span>
        </button>
      )}
    />
  );
}

export default function SimulationRoom() {
  const campaign = useCampaign();
  const { language, sfx } = campaign;
  const t = key => TEXT[key][language === 'zh' ? 1 : 0];
  const navigate = useNavigate();
  const [tab, setTab] = useState('sims');

  return (
    <MotionConfig reducedMotion="user">
      <RoomShell
        campaign={campaign}
        background="sand-table.webp"
        className="sim-root"
        kicker={t('kicker')}
        title={t('title')}
        hideHud
        tab={tab}
        onTab={setTab}
        tabs={[
          { id: 'sims', icon: <Gamepad2 size={14} />, label: t('tabSims') },
          { id: 'assigned', icon: <ClipboardList size={14} />, label: t('tabAssigned') }
        ]}
      >
        {tab === 'sims' ? (
          <div className="sim-list" style={{ gridTemplateRows: `repeat(${SIMULATIONS.length}, minmax(0, 1fr))` }}>
            {SIMULATIONS.map(sim => {
              const copy = language === 'zh' ? sim.zh : sim.en;
              return (
                <button type="button" key={sim.id} className="sim-card" onClick={() => { sfx('open'); navigate(sim.to); }}>
                  <img src={`${ASSET}${sim.art}`} alt="" />
                  <span className="sim-shade" aria-hidden="true" />
                  <span className="sim-year">{sim.year}</span>
                  <span className="sim-copy">
                    <span className="sim-tag">{t('publicTag')}</span>
                    <strong>{copy.title}</strong>
                    <em>{copy.role}</em>
                    <span className="sim-blurb">{copy.blurb}</span>
                  </span>
                  <span className="sim-play"><Play size={16} /> {t('play')}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <Exercises
            renderGame={data => (
              <AssignedList data={data} language={language} t={t} onOpen={exercise => { sfx('open'); navigate(`/exercise/${exercise.id}`); }} />
            )}
          />
        )}
      </RoomShell>
    </MotionConfig>
  );
}
