import React from 'react';
import { useNavigate } from 'react-router-dom';
import AdvancedHistoryArchive from '../../App.jsx';
import { RotateNotice } from './gameControls.jsx';
import { useLanguage } from '../../LanguageContext.jsx';

// The classic search, re-skinned and tightened, with a way back to the room.
export default function ArchiveSearchRoom() {
  const navigate = useNavigate();
  const { language } = useLanguage();
  return (
    <>
      <AdvancedHistoryArchive trialMode onExitTrial={() => navigate('/trial-home')} />
      <RotateNotice language={language} />
    </>
  );
}
