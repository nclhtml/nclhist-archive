import React from 'react';
import { Apple, Crown, FileSearch, HeartPulse, Sparkles } from 'lucide-react';
import { DECOR_BY_ID } from './catalog.js';
import Avatar from '../Avatar.jsx';
import { SQUAD_ASSET } from '../squad/config.js';
import './recruit.css';

const STICKER_TEXT = {
  'sticker-secret': ['TOP SECRET', '絕密'],
  'sticker-approved': ['APPROVED', '批准'],
  'sticker-airmail': ['AIR MAIL', '航空'],
  'sticker-victory': ['V', 'V'],
  'sticker-dove': ['☮', '☮'],
  'sticker-holly': ['❦', '❦']
};

export function Sticker({ id, language }) {
  return <span className={`rc-sticker rc-sticker--${id}`}>{(STICKER_TEXT[id] || ['?', '?'])[language === 'zh' ? 1 : 0]}</span>;
}

// A small preview tile for any decoration, item or skin.
export function PrizeSwatch({ kind, id, language, size = 64 }) {
  if (kind === 'skin') {
    return <span className="rc-swatch rc-swatch--skin" style={{ width: size, height: size * 1.4, backgroundImage: `url(${SQUAD_ASSET}cards/${id}.webp)` }} />;
  }
  if (kind === 'item') {
    const Icon = id === 'rations' ? Apple : id === 'report' ? FileSearch : HeartPulse;
    return <span className={`rc-swatch rc-swatch--item rc-item--${id}`} style={{ width: size, height: size }}><Icon size={size * 0.45} /></span>;
  }
  const item = DECOR_BY_ID[id];
  if (!item) return null;
  const style = { width: size, height: size };
  if (item.type === 'frame') return <span className={`rc-swatch rc-frame rc-frame--${id}`} style={style}><span className="rc-frame-face" /></span>;
  if (item.type === 'background') return <span className={`rc-swatch rc-bg rc-bg--${id}`} style={style} />;
  if (item.type === 'sticker') return <span className="rc-swatch rc-swatch--sticker" style={style}><Sticker id={id} language={language} /></span>;
  if (item.type === 'hat') return <span className="rc-swatch rc-swatch--hat" style={style}><span className={`sq-hat sq-hat--${id} is-preview`} /></span>;
  return (
    <span className="rc-swatch rc-swatch--title" style={{ minWidth: size, height: size * 0.5 }}>
      <Crown size={12} /> {language === 'zh' ? item.zh : item.en}
    </span>
  );
}

export function RareSpark() {
  return <Sparkles className="rc-spark" size={14} />;
}

// An avatar wearing an equipped profile frame (from the Recruitment Office).
export function FramedAvatar({ value, frame, size }) {
  return (
    <span className={`rc-framed ${frame ? `is-${frame}` : ''}`} style={{ width: size, height: size }}>
      <Avatar value={value} size={size} />
    </span>
  );
}

// Equipped title, shown under a player's name.
export function TitlePlate({ id, language }) {
  const item = DECOR_BY_ID[id];
  if (!item) return null;
  return <span className="rc-title-plate"><Crown size={11} /> {language === 'zh' ? item.zh : item.en}</span>;
}
