import React from 'react';
import { useNavigate } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { LogOut } from 'lucide-react';
import InstallAppButton from '../../InstallAppButton.jsx';
import WarRoomHome from './WarRoomHome.jsx';
import { RotateNotice } from './gameControls.jsx';
import { useGameScreen } from './gameHooks.js';
import useCampaign from './useCampaign.js';
import useKnowledgeHome from './useKnowledgeHome.js';
import { assignedOrders } from './knowledgeLink.js';
import './trial-home.css';
import './war-room.css';
import './briefing.css';
import './rooms.css';

export default function TrialHome() {
  useGameScreen();
  const base = useCampaign();
  const { home } = useKnowledgeHome();
  const navigate = useNavigate();
  const campaign = { ...base, assigned: assignedOrders(home?.assignments) };

  const controls = (
    <div className="th-switch-row">
      <InstallAppButton language={campaign.language} className="th-install-btn" />
      <button
        type="button"
        className="th-exit-btn"
        onClick={() => navigate('/')}
        title={campaign.tr('exitSite')}
        aria-label={campaign.tr('exitSite')}
      >
        <LogOut size={14} />
      </button>
    </div>
  );

  return (
    <MotionConfig reducedMotion="user">
      <WarRoomHome campaign={campaign} topControls={controls} />
      <RotateNotice language={campaign.language} />
    </MotionConfig>
  );
}
