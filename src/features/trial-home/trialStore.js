import { useSyncExternalStore } from 'react';

// A tiny localStorage-backed store for trial systems that are shared between rooms.
export function createTrialStore(key, initial, migrate = value => value) {
  let state;
  try {
    state = migrate(JSON.parse(globalThis.localStorage?.getItem(key) || 'null')) || initial();
  } catch {
    state = initial();
  }
  const listeners = new Set();

  const get = () => state;
  const set = next => {
    state = typeof next === 'function' ? next(state) : next;
    try {
      globalThis.localStorage?.setItem(key, JSON.stringify(state));
    } catch {
      // The trial keeps working in memory.
    }
    listeners.forEach(listener => listener());
  };
  const subscribe = listener => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  const useStore = () => useSyncExternalStore(subscribe, get, get);

  return { get, set, useStore };
}
