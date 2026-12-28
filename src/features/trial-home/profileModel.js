import { RANKS, levelInfo, rankForLevel, xpForLevel } from './mockProfile.js';
import { CARDS_BY_ID } from './squad/cards.js';

export const AVATAR_ICONS = [
  'shield', 'swords', 'anchor', 'plane', 'crown', 'compass', 'feather', 'landmark',
  'castle', 'ship', 'flag', 'scroll', 'globe', 'star', 'flame', 'book'
];

export const AVATAR_COLORS = ['#556b2f', '#8a2424', '#2e5c8a', '#b8860b', '#6a4c93', '#1f8a70', '#8d6e63', '#2a2a2a'];

// Everyone can wear these; the rest of the wardrobe is figures recruited for the squad.
export const GENERIC_AVATARS = [
  'shield|#556b2f', 'swords|#8a2424', 'anchor|#2e5c8a', 'plane|#6a4c93', 'compass|#b8860b', 'book|#1f8a70'
];

export const NAME_MAX = 24;
export const MOTTO_MAX = 120;

export function parseAvatar(value) {
  const [icon, color] = String(value || '').split('|');
  return {
    icon: AVATAR_ICONS.includes(icon) ? icon : AVATAR_ICONS[0],
    color: AVATAR_COLORS.includes(color) ? color : AVATAR_COLORS[0]
  };
}

// "c:<cardId>" wears a recruited figure; anything else falls back to an emblem.
export const cardAvatar = cardId => `c:${cardId}`;

export function avatarValue(value) {
  const text = String(value || '');
  if (text.startsWith('c:') && CARDS_BY_ID[text.slice(2)]) return text;
  const { icon, color } = parseAvatar(text);
  return `${icon}|${color}`;
}

// Collapses whitespace and strips control characters before saving.
export function cleanText(value, max) {
  return String(value || '')
    .replace(/\p{Cc}/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

export function defaultName(displayName, email) {
  return cleanText(String(displayName || email?.split('@')[0] || 'Commander').replace(/^\[DEBUG\]\s*/, ''), NAME_MAX) || 'Commander';
}

// Progress from the start of the current rank to the next rank.
export function rankProgress(xp) {
  const { level } = levelInfo(xp);
  const rank = rankForLevel(level);
  if (!rank.next) return { rank, ratio: 1, xpToNext: 0 };
  const from = xpForLevel(rank.minLevel);
  const to = xpForLevel(rank.next.minLevel);
  return { rank, ratio: Math.min(1, (xp - from) / (to - from)), xpToNext: to - xp };
}

export function publicCard(identity, profile) {
  const { level } = levelInfo(profile.xp);
  return {
    name: cleanText(identity.name, NAME_MAX) || 'Commander',
    motto: cleanText(identity.motto, MOTTO_MAX),
    avatar: avatarValue(identity.avatar),
    level,
    xp: Math.max(0, Math.floor(profile.xp)),
    rank: rankForLevel(level).index,
    medals: Object.keys(profile.earned || {}).length
  };
}

export function rankName(index, language) {
  const rank = RANKS[Math.max(0, Math.min(RANKS.length - 1, index || 0))];
  return language === 'zh' ? rank.zh : rank.en;
}

// Highest XP first; ties broken by medals, then name, so the order is stable.
export function sortLeaderboard(entries) {
  return [...entries].sort((a, b) =>
    (b.xp || 0) - (a.xp || 0) ||
    (b.medals || 0) - (a.medals || 0) ||
    String(a.name || '').localeCompare(String(b.name || ''))
  );
}
