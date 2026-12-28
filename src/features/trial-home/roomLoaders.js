import React from 'react';

// Trial room modules. Loading them through here means a failed chunk fetch
// (a new deploy, or the dev server re-bundling) is retried before giving up,
// and the war room can quietly preload every room so entering one is instant.
const LOADERS = {
  home: () => import('./TrialHome.jsx'),
  briefing: () => import('./BriefingRoom.jsx'),
  notes: () => import('./FieldNotesRoom.jsx'),
  record: () => import('./ServiceRecordRoom.jsx'),
  search: () => import('./ArchiveSearchRoom.jsx'),
  simulations: () => import('./SimulationRoom.jsx'),
  login: () => import('./LoginTrial.jsx'),
  intel: () => import('./IntelligenceRoom.jsx')
};

const cache = new Map();
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

function load(name) {
  if (!cache.has(name)) {
    const attempt = async () => {
      let lastError;
      for (let tries = 0; tries < 3; tries += 1) {
        try {
          return await LOADERS[name]();
        } catch (error) {
          lastError = error;
          await wait(400 * (tries + 1));
        }
      }
      cache.delete(name);
      throw lastError;
    };
    cache.set(name, attempt());
  }
  return cache.get(name);
}

export function lazyRoom(name) {
  return React.lazy(() => load(name));
}

// Called from the war room once it has settled.
export function preloadRooms() {
  Object.keys(LOADERS).forEach(name => load(name).catch(() => {}));
}
