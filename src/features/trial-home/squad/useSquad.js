import { useSyncExternalStore } from 'react';
import { BANNERS, DECOR_BY_ID, ITEMS_BY_ID, MERIT_PRICE, SKINS_BY_ID } from '../recruit/catalog.js';
import { COST, collect, drawOne, drawTen } from '../recruit/pool.js';
import { CARDS_BY_ID } from './cards.js';
import { SQUAD_SIZE } from './skills.js';
import { isUnlimited } from '../cheat.js';

// One store for the trial collection: cards, squads, decorations, items and currencies.
const KEY = 'trialHome.squad.v1';
export const DECK_COUNT = 3;
const MEDKITS_PER_WEEK = 3;

const emptyEquip = () => ({ frame: null, title: null, background: null, stickers: [], hat: null, skins: {} });

function initial() {
  return {
    version: 3,
    owned: { 'churchill-3': { copies: 1, at: Date.now() } },
    decks: Array.from({ length: DECK_COUNT }, (_, i) => ({ members: i === 0 ? ['churchill-3'] : [] })),
    active: 0,
    letters: 10,
    merit: 0,
    pity: 0,
    pulls: 0,
    decor: {},
    items: {},
    skins: {},
    equip: emptyEquip(),
    armed: { rations: false },
    medkitWeek: null,
    medkitsUsed: 0
  };
}

// v1: one squad with a separate leader. v2: decks, card levels and Valour.
// Cards that are not (or no longer) released are dropped from saves.
function migrate(saved) {
  if (saved?.version === 3) {
    const owned = Object.fromEntries(Object.entries(saved.owned || {}).filter(([id]) => CARDS_BY_ID[id]));
    return { ...saved, owned, decks: (saved.decks || []).map(deck => ({ members: (deck.members || []).filter(id => owned[id]) })) };
  }
  if (saved?.version !== 1 && saved?.version !== 2) return null;
  const decks = saved.version === 1
    ? Array.from({ length: DECK_COUNT }, (_, i) => ({
      members: i === 0 ? [saved.leader, ...(saved.squad || []).filter(id => id !== saved.leader)].filter(Boolean) : []
    }))
    : saved.decks;
  const owned = Object.fromEntries(Object.entries(saved.owned || {})
    .filter(([id]) => CARDS_BY_ID[id])
    .map(([id, entry]) => [id, { copies: entry.copies || 1, at: entry.at || Date.now() }]));
  return {
    ...initial(),
    owned,
    decks: decks.map(deck => ({ members: deck.members.filter(id => owned[id]) })),
    active: saved.active || 0,
    letters: saved.letters || 0,
    merit: Math.round((saved.valour || 0) / 2),
    pity: saved.pity || 0,
    pulls: saved.pulls || 0
  };
}

function load() {
  try {
    const next = migrate(JSON.parse(globalThis.localStorage?.getItem(KEY) || 'null'));
    if (next) return next;
  } catch {
    // Fall through to a fresh collection.
  }
  return initial();
}

let state = load();
const listeners = new Set();

function set(next) {
  state = next;
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(next));
  } catch {
    // The trial keeps working in memory.
  }
  listeners.forEach(listener => listener());
}

const subscribe = listener => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

// The active squad in the shape the skill rules expect.
let cached = null;
let cachedFor = null;
export function getSquadState() {
  if (cachedFor !== state) {
    const members = state.decks[state.active]?.members || [];
    cached = { ...state, squad: members, leader: members[0] || null };
    cachedFor = state;
  }
  return cached;
}

function setMembers(members) {
  const decks = state.decks.map((deck, i) => (i === state.active ? { ...deck, members } : deck));
  set({ ...state, decks });
}

export function grantLetters(n) {
  if (n > 0) set({ ...state, letters: state.letters + n });
}

// Pulls with letters, or with Intel through `payIntel(amount) => boolean`.
export function recruit(count, payWith, payIntel, bannerId = BANNERS[0].id) {
  const free = isUnlimited();
  if (free) {
    // Superadmin cheat: nothing is spent.
  } else if (payWith === 'letters') {
    if (state.letters < count) return null;
  } else if (!payIntel?.(count === 10 ? COST.tenIntel : COST.intel)) {
    return null;
  }

  const drawn = count === 10 ? drawTen(state.pity, bannerId) : (() => {
    const one = drawOne(state.pity, bannerId);
    return { results: [one], pity: one.pity };
  })();
  const { state: collected, results } = collect(state, drawn.results);
  set({
    ...collected,
    letters: payWith === 'letters' && !free ? collected.letters - count : collected.letters,
    pity: drawn.pity,
    pulls: state.pulls + count
  });
  return results;
}

export function selectDeck(index) {
  if (index >= 0 && index < state.decks.length) set({ ...state, active: index });
}

// Put a card into a slot. If another version of the same person is already
// serving, the two swap places instead of both appearing.
export function placeCard(slot, cardId) {
  const card = CARDS_BY_ID[cardId];
  if (!card || !state.owned[cardId]) return false;
  const members = [...(state.decks[state.active]?.members || [])];
  const from = members.findIndex(id => CARDS_BY_ID[id]?.character === card.character);
  if (slot < members.length) {
    const displaced = members[slot];
    members[slot] = cardId;
    if (from !== -1 && from !== slot) members[from] = displaced;
  } else {
    if (from !== -1) members.splice(from, 1);
    members.push(cardId);
  }
  setMembers(members.slice(0, SQUAD_SIZE));
  return true;
}

export function removeCard(cardId) {
  setMembers((state.decks[state.active]?.members || []).filter(id => id !== cardId));
}

export function clearSquad() {
  setMembers([]);
}

// Move a member to slot 1 (leader) or slot 2 (sub-leader).
export function promote(cardId, slot) {
  const members = (state.decks[state.active]?.members || []).filter(id => id !== cardId);
  members.splice(Math.min(slot, members.length), 0, cardId);
  setMembers(members);
}

// Highest rarity first, one card per person, so a 5★ with an active skill leads.
export function autoFill() {
  const best = Object.keys(state.owned).filter(id => CARDS_BY_ID[id])
    .sort((a, b) => CARDS_BY_ID[b].stars - CARDS_BY_ID[a].stars);
  const members = [];
  best.forEach(id => {
    if (members.length < SQUAD_SIZE && !members.some(other => CARDS_BY_ID[other].character === CARDS_BY_ID[id].character)) members.push(id);
  });
  setMembers(members);
}

// ---------- Decorations ----------

export function equipDecor(id) {
  const item = DECOR_BY_ID[id];
  if (!item || !state.decor[id]) return;
  const equip = { ...emptyEquip(), ...state.equip };
  if (item.type === 'sticker') {
    const has = equip.stickers.includes(id);
    equip.stickers = has ? equip.stickers.filter(s => s !== id) : [...equip.stickers, id].slice(-3);
  } else {
    equip[item.type] = equip[item.type] === id ? null : id;
  }
  set({ ...state, equip });
}

export function toggleSkin(skinId) {
  const skin = SKINS_BY_ID[skinId];
  if (!skin || !state.skins[skinId]) return;
  const skins = { ...(state.equip?.skins || {}) };
  skins[skin.card] = skins[skin.card] === skinId ? null : skinId;
  set({ ...state, equip: { ...emptyEquip(), ...state.equip, skins } });
}

export function buyWithMerit(kind, id) {
  const price = kind === 'item' ? MERIT_PRICE.item : DECOR_BY_ID[id]?.rare ? MERIT_PRICE.rare : MERIT_PRICE.common;
  if (state.merit < price) return false;
  if (kind === 'item') {
    if (!ITEMS_BY_ID[id]) return false;
    set({ ...state, merit: state.merit - price, items: { ...state.items, [id]: (state.items[id] || 0) + 1 } });
    return true;
  }
  if (!DECOR_BY_ID[id] || state.decor[id] || DECOR_BY_ID[id].event) return false;
  set({ ...state, merit: state.merit - price, decor: { ...state.decor, [id]: true } });
  return true;
}

// ---------- Items ----------

export function spendItem(id) {
  if (!(state.items[id] > 0)) return false;
  set({ ...state, items: { ...state.items, [id]: state.items[id] - 1 } });
  return true;
}

export function armRations() {
  if (state.armed?.rations || !spendItem('rations')) return false;
  set({ ...state, armed: { ...state.armed, rations: true } });
  return true;
}

// Called once when a mission's rewards are paid; returns the extra XP percentage.
export function consumeRations() {
  if (!state.armed?.rations) return 0;
  set({ ...state, armed: { ...state.armed, rations: false } });
  return 50;
}

export function medkitsLeft(week) {
  return state.medkitWeek === week ? Math.max(0, MEDKITS_PER_WEEK - state.medkitsUsed) : MEDKITS_PER_WEEK;
}

export function spendMedkit(week) {
  if (medkitsLeft(week) <= 0 || !(state.items.medkit > 0)) return false;
  const used = state.medkitWeek === week ? state.medkitsUsed : 0;
  set({ ...state, items: { ...state.items, medkit: state.items.medkit - 1 }, medkitWeek: week, medkitsUsed: used + 1 });
  return true;
}

export function resetSquad() {
  set(initial());
}

export default function useSquad() {
  return useSyncExternalStore(subscribe, getSquadState, getSquadState);
}
