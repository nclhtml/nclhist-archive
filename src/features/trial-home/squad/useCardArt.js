import { SQUAD_ASSET } from './config.js';
import useSquad from './useSquad.js';

// Art for a card, using an equipped event skin if there is one.
export default function useCardArt(cardId) {
  const skin = useSquad().equip?.skins?.[cardId];
  return `${SQUAD_ASSET}cards/${skin || cardId}.webp`;
}
