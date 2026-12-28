import { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../firebase.js';
import { useAuth } from '../../main.jsx';
import { loadAccessibleArchives } from '../../archiveAccessClient.js';

// Shared across rooms: once loaded, the archive shows instantly on every later
// visit while a fresh copy loads quietly in the background.
const cache = new Map();
const inflight = new Map();

function fetchArchiveData(email, withProgress) {
  const id = `${email}|${withProgress}`;
  if (!inflight.has(id)) {
    const job = (async () => {
      const archives = await loadAccessibleArchives({ effectiveEmail: email });
      let progress = {};
      if (withProgress) {
        const snap = await getDoc(doc(db, 'user_progress', email));
        progress = snap.exists() ? snap.data() : {};
      }
      const value = { archives, progress };
      cache.set(id, value);
      return value;
    })().finally(() => inflight.delete(id));
    inflight.set(id, job);
  }
  return inflight.get(id);
}

// Lets the war room warm the cache before a room is opened.
export function prefetchArchiveData(email, withProgress = true) {
  const clean = String(email || '').toLowerCase().trim();
  if (clean && !cache.has(`${clean}|${withProgress}`)) fetchArchiveData(clean, withProgress).catch(() => {});
}

// Same sources as the classic List and DSE Trend pages: the server-permitted
// archive catalogue, plus (optionally) the student's saved progress.
export default function useArchiveData({ withProgress = false } = {}) {
  const { user, authLoading } = useAuth();
  const email = String(user?.email || '').toLowerCase().trim();
  const key = !authLoading && email && user?.isAuthorized ? `${email}|${user?.role || ''}` : null;
  const cacheId = `${email}|${withProgress}`;
  const [state, setState] = useState(() => {
    const cached = key ? cache.get(cacheId) : null;
    return cached ? { key: `${key}|0`, ...cached, error: '' } : { key: null, archives: [], progress: {}, error: '' };
  });
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!key) return undefined;
    let cancelled = false;
    fetchArchiveData(email, withProgress)
      .then(value => { if (!cancelled) setState({ key: `${key}|${reload}`, ...value, error: '' }); })
      .catch(problem => {
        if (cancelled) return;
        setState(current => (current.key?.startsWith(`${key}|`) && current.archives.length
          ? current
          : { key: `${key}|${reload}`, archives: [], progress: {}, error: problem.message || 'Could not load the archive.' }));
      });
    return () => { cancelled = true; };
  }, [key, email, withProgress, reload]);

  // A cached copy for this account counts as loaded, even while refreshing.
  const current = state.key?.startsWith(`${key}|`) ? state : null;

  return {
    signedOut: !authLoading && !user?.isAuthorized,
    loading: Boolean(key) && !current,
    archives: current?.archives || [],
    progress: current?.progress || {},
    error: current?.error || '',
    retry: () => setReload(value => value + 1)
  };
}
