import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Phone } from 'lucide-react';
import { RotateNotice, RoomTabs } from './gameControls.jsx';
import { CampaignOverlays, PlayerHud } from './CampaignUI.jsx';
import { useGameScreen } from './gameHooks.js';
import { ASSET } from './useCampaign.js';
import './responsive.css';

// Full-screen room: solid top bar, optional tabs, a body that never scrolls.
export default function RoomShell({
  campaign,
  background,
  kicker,
  title,
  tabs,
  tab,
  onTab,
  hideTop = false,
  hideHud = false,
  scroll = false,
  showPhone = false,
  phoneAlert = false,
  className = '',
  children
}) {
  useGameScreen();
  const navigate = useNavigate();
  const { language, tr, sfx } = campaign;

  return (
    <div className={`th-root gs-screen ${className}`}>
      <div className="gs-bg" style={{ backgroundImage: `url(${ASSET}${background})` }} aria-hidden="true" />

      {!hideTop && (
        <header className="gs-top">
          <button
            type="button"
            className="gs-back"
            onClick={() => { sfx('tap'); navigate('/trial-home'); }}
            aria-label={language === 'zh' ? '返回作戰室' : 'Back to the war room'}
          >
            <ArrowLeft size={18} />
          </button>
          <div className="gs-title">
            <span className="br-kicker">{kicker || tr('trialRibbon')}</span>
            <h1>{title}</h1>
          </div>
          {showPhone && (
            <button type="button" className="br-icon br-phone" onClick={() => campaign.openPanel('orders')} aria-label={tr('weeklyOrders')}>
              <Phone size={18} />
              {phoneAlert && <span className="br-phone-dot" aria-hidden="true" />}
            </button>
          )}
          <PlayerHud campaign={campaign} compact className={`gs-hud ${hideHud ? 'is-hidden' : ''}`} />
        </header>
      )}

      {!hideTop && tabs && <RoomTabs tabs={tabs} active={tab} onChange={id => { sfx('tap'); onTab(id); }} label={title} />}

      <main className={`gs-body ${scroll ? 'is-scroll' : ''}`}>{children}</main>

      <CampaignOverlays campaign={campaign} />
      <RotateNotice language={language} />
    </div>
  );
}
