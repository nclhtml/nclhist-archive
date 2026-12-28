import { useSyncExternalStore } from 'react';

// Superadmin testing switch: recruiting is free and the wallet shows ∞.
// Saved balances are left untouched, so turning it off restores them.
const KEY = 'trialHome.cheat.unlimited';
let enabled = globalThis.localStorage?.getItem(KEY) === '1';
const listeners = new Set();

export const isUnlimited = () => enabled;

export function setUnlimited(next) {
  enabled = Boolean(next);
  try {
    if (enabled) globalThis.localStorage?.setItem(KEY, '1');
    else globalThis.localStorage?.removeItem(KEY);
  } catch {
    // Lasts for this visit only.
  }
  listeners.forEach(listener => listener());
}

const subscribe = listener => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export default function useUnlimited() {
  return useSyncExternalStore(subscribe, isUnlimited, isUnlimited);
}
