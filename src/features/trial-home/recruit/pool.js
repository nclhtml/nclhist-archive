import { CARDS_BY_ID, cardsOfStars } from '../squad/cards.js';
import { BANNERS, DECOR, DUPLICATE_MERIT, ITEMS } from './catalog.js';

// Prize slot odds. A "top" result is a 5★ card or, on event banners, the event skin.
export const RATES = { top: 0.01, card4: 0.09, card3: 0.25, decor: 0.40, item: 0.25 };
export const PITY = 100;
export const COST = { letters: 1, intel: 150, tenIntel: 1350 };

const pickFrom = (list, random) => list[Math.floor(random() * list.length)];

export function rollSlot(random = Math.random) {
  let roll = random();
  for (const [slot, rate] of Object.entries(RATES)) {
    if (roll < rate) return slot;
    roll -= rate;
  }
  return 'item';
}

function topPrize(banner, random) {
  if (banner?.skin && random() < 0.5) return { kind: 'skin', id: banner.skin, stars: 5 };
  const featured = (banner?.featured || []).filter(id => CARDS_BY_ID[id]?.stars === 5);
  const id = featured.length && random() < 0.5 ? pickFrom(featured, random) : pickFrom(cardsOfStars(5), random).id;
  return { kind: 'card', id, stars: 5 };
}

function decorPrize(banner, random, rareOnly = false) {
  const rare = rareOnly || random() < 0.25;
  // Event decorations only drop on their event's banner, where they are twice as likely.
  const pool = DECOR.filter(item => item.rare === rare && (!item.event || item.event === banner?.event));
  const weighted = pool.flatMap(item => (item.event ? [item, item] : [item]));
  const item = pickFrom(weighted, random);
  return { kind: 'decor', id: item.id, stars: rare ? 4 : 3 };
}

// One draw. `pity` counts draws since the last top prize; the 100th is guaranteed.
export function drawOne(pity, bannerId, random = Math.random, needHigh = false) {
  const banner = BANNERS.find(item => item.id === bannerId) || BANNERS[0];
  let slot = pity + 1 >= PITY ? 'top' : rollSlot(random);
  if (needHigh && !['top', 'card4'].includes(slot)) slot = random() < 0.6 ? 'card4' : 'decorRare';

  let prize;
  if (slot === 'top') prize = topPrize(banner, random);
  else if (slot === 'card4') prize = { kind: 'card', id: pickFrom(cardsOfStars(4), random).id, stars: 4 };
  else if (slot === 'card3') prize = { kind: 'card', id: pickFrom(cardsOfStars(3), random).id, stars: 3 };
  else if (slot === 'decor') prize = decorPrize(banner, random);
  else if (slot === 'decorRare') prize = decorPrize(banner, random, true);
  else prize = { kind: 'item', id: pickFrom(ITEMS, random).id, stars: 3 };

  return { ...prize, pity: slot === 'top' ? 0 : pity + 1 };
}

// Ten draws; at least one is a 4★ card, a rare decoration or better.
export function drawTen(pity, bannerId, random = Math.random) {
  const results = [];
  let current = pity;
  for (let i = 0; i < 10; i += 1) {
    const needHigh = i === 9 && results.every(item => item.stars < 4);
    const result = drawOne(current, bannerId, random, needHigh);
    current = result.pity;
    results.push(result);
  }
  return { results, pity: current };
}

// Adds prizes to the inventory; duplicates of cards, skins and decorations become Merit.
export function collect(state, results) {
  const owned = { ...state.owned };
  const decor = { ...state.decor };
  const skins = { ...state.skins };
  const items = { ...state.items };
  let merit = state.merit;
  const marked = results.map(result => {
    let gain = 0;
    if (result.kind === 'card') {
      if (owned[result.id]) {
        gain = DUPLICATE_MERIT[`card${result.stars}`];
        owned[result.id] = { ...owned[result.id], copies: owned[result.id].copies + 1 };
      } else {
        owned[result.id] = { copies: 1, at: Date.now() };
      }
    } else if (result.kind === 'skin') {
      if (skins[result.id]) gain = DUPLICATE_MERIT.skin;
      skins[result.id] = true;
    } else if (result.kind === 'decor') {
      if (decor[result.id]) gain = result.stars >= 4 ? DUPLICATE_MERIT.decorRare : DUPLICATE_MERIT.decor;
      decor[result.id] = true;
    } else {
      items[result.id] = (items[result.id] || 0) + 1;
    }
    merit += gain;
    return { ...result, duplicate: gain > 0, merit: gain };
  });
  return { state: { ...state, owned, decor, skins, items, merit }, results: marked };
}
