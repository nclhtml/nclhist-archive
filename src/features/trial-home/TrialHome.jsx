import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { LayoutGrid, LogOut, Map } from 'lucide-react';
import DeckHome from './DeckHome.jsx';
import WarRoomHome from './WarRoomHome.jsx';
import useCampaign from './useCampaign.js';
import useKnowledgeHome from './useKnowledgeHome.js';
import { assignedOrders } from './knowledgeLink.js';
import './trial-home.css';
import './war-room.css';
import './briefing.css';

const LAYOUT_KEY = 'trialHome.layout';
const LAYOUTS = ['room', 'deck'];

function initialLayout() {
  const fromUrl = new URLSearchParams(window.location.search).get('layout');
  if (LAYOUTS.includes(fromUrl)) return fromUrl;
  try {
    const stored = window.localStorage.getItem(LAYOUT_KEY);
    if (LAYOUTS.includes(stored)) return stored;
  } catch {
    // Fall through to the default layout.
  }
  return 'room';
}

function LayoutSwitch({ layout, onChange, tr }) {
  return (
    <div className="th-layout-switch" role="radiogroup" aria-label={tr('layoutLabel')}>
      <button
        type="button"
        role="radio"
        aria-checked={layout === 'room'}
        className={layout === 'room' ? 'is-active' : ''}
        onClick={() => onChange('room')}
      >
        <Map size={14} /> {tr('layoutRoom')}
      </button>
      <button
        type="button"
        role="radio"
        aria-checked={layout === 'deck'}
        className={layout === 'deck' ? 'is-active' : ''}
        onClick={() => onChange('deck')}
      >
        <LayoutGrid size={14} /> {tr('layoutDeck')}
      </button>
    </div>
  );
}

// Both trial layouts share one campaign state, so switching keeps progress.
export default function TrialHome() {
  const base = useCampaign();
  const { home } = useKnowledgeHome();
  const campaign = {
    ...base,
    assigned: assignedOrders(home?.assignments)
  };
  const [layout, setLayout] = useState(initialLayout);
  const navigate = useNavigate();

  const changeLayout = next => {
    campaign.sfx('tap');
    setLayout(next);
    try {
      window.localStorage.setItem(LAYOUT_KEY, next);
    } catch {
      // Not persisted; the switch still works for this visit.
    }
  };

  const layoutSwitch = (
    <div className="th-switch-row">
      <LayoutSwitch layout={layout} onChange={changeLayout} tr={campaign.tr} />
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
  const Layout = layout === 'room' ? WarRoomHome : DeckHome;

  return (
    <MotionConfig reducedMotion="user">
      <Layout campaign={campaign} layoutSwitch={layoutSwitch} />
    </MotionConfig>
  );
}
