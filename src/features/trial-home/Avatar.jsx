import React from 'react';
import {
  Anchor, BookOpen, Castle, Compass, Crown, Feather, Flag, Flame, Globe, Landmark,
  Plane, ScrollText, Shield, Ship, Star, Swords
} from 'lucide-react';
import { parseAvatar } from './profileModel.js';
import { CARDS_BY_ID, CHARACTERS } from './squad/cards.js';
import { SQUAD_ASSET } from './squad/config.js';
import { faceCrop } from './squad/faces.js';

const ICONS = {
  shield: Shield, swords: Swords, anchor: Anchor, plane: Plane, crown: Crown, compass: Compass,
  feather: Feather, landmark: Landmark, castle: Castle, ship: Ship, flag: Flag, scroll: ScrollText,
  globe: Globe, star: Star, flame: Flame, book: BookOpen
};

const STAR_COLOR = { 3: '#8fb4d8', 4: '#c9a2ff', 5: '#ffd76a' };

// A value is either a recruited figure ("c:churchill-5") or an emblem ("crown|#8a2424").
export default function Avatar({ value, size = 40, className = '' }) {
  const text = String(value || '');
  const card = text.startsWith('c:') ? CARDS_BY_ID[text.slice(2)] : null;

  if (card) {
    const person = CHARACTERS[card.character];
    if (card.art) {
      return (
        <span
          className={`pl-avatar pl-avatar--card is-art ${className}`}
          style={{ width: size, height: size, '--rarity': STAR_COLOR[card.stars], '--avatar': person.color, backgroundImage: `url(${SQUAD_ASSET}cards/${card.id}.webp)`, ...faceCrop(card.id, size) }}
          aria-hidden="true"
        />
      );
    }
    return (
      <span
        className={`pl-avatar pl-avatar--card is-chibi ${className}`}
        style={{ width: size, height: size, '--rarity': STAR_COLOR[card.stars], '--avatar': person.color }}
        aria-hidden="true"
      >
        {person.chibi ? <img src={`${SQUAD_ASSET}chibi/${card.character}.webp`} alt="" draggable="false" /> : <b>{person.en.split(' ').map(word => word[0]).join('').slice(0, 2)}</b>}
      </span>
    );
  }

  const { icon, color } = parseAvatar(value);
  const Icon = ICONS[icon];
  return (
    <span className={`pl-avatar ${className}`} style={{ width: size, height: size, '--avatar': color }} aria-hidden="true">
      <Icon size={Math.round(size * 0.52)} strokeWidth={2} />
    </span>
  );
}
