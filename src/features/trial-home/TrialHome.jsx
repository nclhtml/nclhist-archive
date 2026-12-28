import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, MotionConfig } from 'framer-motion';
import { CalendarCheck, Home, Infinity as InfinityIcon, KeyRound, ListTree, LogOut, Mail, Settings, Swords } from 'lucide-react';
import InstallAppButton from '../../InstallAppButton.jsx';
import WarRoomHome from './WarRoomHome.jsx';
import { RotateNotice } from './gameControls.jsx';
import { useGameScreen } from './gameHooks.js';
import useCampaign from './useCampaign.js';
import useKnowledgeHome from './useKnowledgeHome.js';
import { assignedOrders } from './knowledgeLink.js';
import { SQUAD_ENABLED } from './squad/config.js';
import SquadPanel from './squad/SquadPanel.jsx';
import RecruitOffice from './recruit/RecruitOffice.jsx';
import useSquad from './squad/useSquad.js';
import { PROGRESSION_ENABLED } from './progression/progressionModel.js';
import useProgression from './progression/useProgression.js';
import ProgressionPanel from './progression/ProgressionPanel.jsx';
import { useAuth } from '../../main.jsx';
import { preloadRooms } from './roomLoaders.js';
import { prefetchArchiveData } from './useArchiveData.js';
import useUnlimited, { setUnlimited } from './cheat.js';
import './trial-home.css';
import './responsive.css';
import './war-room.css';
import './briefing.css';
import './rooms.css';

export default function TrialHome() {
  useGameScreen();
  const base = useCampaign();
  const { home } = useKnowledgeHome();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [tab, setTab] = useState(() => (SQUAD_ENABLED && ['squad', 'recruit'].includes(location.state?.tab) ? location.state.tab : 'main'));
  const squadLetters = useSquad().letters;
  const progression = useProgression();
  const [progressOpen, setProgressOpen] = useState(false);
  const unlimited = useUnlimited();
  const { user } = useAuth();
  const prefetchEmail = user?.isAuthorized ? user.email : '';

  // Once the room has settled, quietly load every other room and the archive
  // so opening them later is instant.
  useEffect(() => {
    const run = () => {
      preloadRooms();
      if (prefetchEmail) {
        prefetchArchiveData(prefetchEmail, true);
        prefetchArchiveData(prefetchEmail, false);
      }
    };
    const id = window.requestIdleCallback ? window.requestIdleCallback(run, { timeout: 2500 }) : window.setTimeout(run, 1500);
    return () => (window.cancelIdleCallback ? window.cancelIdleCallback(id) : window.clearTimeout(id));
  }, [prefetchEmail]);
  const openTab = next => {
    if (next !== tab) base.sfx(next === 'main' ? 'tap' : 'open');
    if (base.panel) base.setPanel(null);
    setTab(next);
  };
  const campaign = { ...base, assigned: assignedOrders(home?.assignments), openRecruit: () => openTab('recruit') };

  const zh = campaign.language === 'zh';
  const dailyReady = !campaign.daily.claimedToday;
  const controls = (
    <div className="wr-orbs">
      <button
        type="button"
        className={`wr-orb wr-orb--daily ${dailyReady ? 'is-ready' : ''}`}
        onClick={() => campaign.openPanel('daily')}
        aria-label={zh ? '每日報到' : 'Daily check-in'}
      >
        <span className="wr-orb-face"><CalendarCheck size={20} /></span>
        {dailyReady && <i className="wr-orb-dot" aria-hidden="true" />}
        <span className="wr-orb-label">{zh ? '報到' : 'Daily'}</span>
      </button>
      <InstallAppButton language={campaign.language} className="wr-orb wr-orb--install" compact />
      <div className="wr-settings">
        <button
          type="button"
          className={`wr-orb ${menuOpen ? 'is-on' : ''}`}
          aria-expanded={menuOpen}
          aria-label={zh ? '設定' : 'Settings'}
          onClick={() => setMenuOpen(open => !open)}
        >
          <span className="wr-orb-face"><Settings size={20} /></span>
          <span className="wr-orb-label">{zh ? '設定' : 'Settings'}</span>
        </button>
        {menuOpen && (
          <>
            <div className="wr-menu-scrim" onClick={() => setMenuOpen(false)} aria-hidden="true" />
            <div className="wr-menu" role="menu">
              <span className="wr-menu-tag">{campaign.tr('trialRibbon')}</span>
              {PROGRESSION_ENABLED && progression.isSuper && (
                <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); setProgressOpen(true); }}>
                  <ListTree size={16} /> {zh ? '課題進度（試行）' : 'Topic progression (trial)'}
                </button>
              )}
              {progression.isSuper && (
                <button type="button" role="menuitemcheckbox" aria-checked={unlimited} className={unlimited ? 'is-on' : ''} onClick={() => setUnlimited(!unlimited)}>
                  <InfinityIcon size={16} /> {zh ? '作弊：無限情報及招募信' : 'Cheat: unlimited Intel & letters'}
                  <span className="wr-menu-switch">{unlimited ? 'ON' : 'OFF'}</span>
                </button>
              )}
              <button type="button" role="menuitem" onClick={() => navigate('/trial-home/login')}>
                <KeyRound size={16} /> {zh ? '登入頁預覽' : 'Sign-in preview'}
              </button>
              <button type="button" role="menuitem" onClick={() => navigate('/')}>
                <LogOut size={16} /> {campaign.tr('exitSite')}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className={SQUAD_ENABLED ? 'th-has-tabbar' : ''} style={{ display: 'contents' }}>
        <WarRoomHome campaign={campaign} topControls={controls} />
        {SQUAD_ENABLED && (
          <AnimatePresence>
            {tab === 'squad' && <SquadPanel key="squad" campaign={campaign} onClose={() => setTab('main')} onRecruit={() => openTab('recruit')} />}
          </AnimatePresence>
        )}
        {SQUAD_ENABLED && (
          <AnimatePresence>
            {tab === 'recruit' && <RecruitOffice key="recruit" campaign={campaign} initialTab="recruit" onClose={() => setTab('main')} />}
          </AnimatePresence>
        )}
        {SQUAD_ENABLED && !campaign.panel && (
          <nav className="th-tabbar" aria-label={zh ? '主選單' : 'Main menu'}>
            {[
              { id: 'main', icon: <Home size={20} />, label: zh ? '作戰室' : 'War Room' },
              { id: 'squad', icon: <Swords size={20} />, label: zh ? '小隊' : 'Squad' },
              { id: 'recruit', icon: <Mail size={20} />, label: zh ? '招募' : 'Recruit', dot: squadLetters > 0 }
            ].map(item => (
              <button
                type="button"
                key={item.id}
                className={tab === item.id ? 'is-on' : ''}
                aria-current={tab === item.id ? 'page' : undefined}
                onClick={() => openTab(item.id)}
              >
                <span className="th-tabbar-icon">{item.icon}{item.dot && <i aria-hidden="true" />}</span>
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
        )}
      </div>
      <AnimatePresence>
        {progressOpen && <ProgressionPanel key="progression" language={campaign.language} onClose={() => setProgressOpen(false)} />}
      </AnimatePresence>
      <RotateNotice language={campaign.language} />
    </MotionConfig>
  );
}
