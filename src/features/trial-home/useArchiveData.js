import { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../firebase.js';
import { useAuth } from '../../main.jsx';
import { loadAccessibleArchives } from '../../archiveAccessClient.js';

// Same sources as the classic List and DSE Trend pages: the server-permitted
// archive catalogue, plus (optionally) the student's saved progress.
export default function useArchiveData({ withProgress = false } = {}) {
  const { user, authLoading } = useAuth();
  const email = String(user?.email || '').toLowerCase().trim();
  const key = !authLoading && email && user?.isAuthorized ? `${email}|${user?.role || ''}` : null;
  const [state, setState] = useState({ key: null, archives: [], progress: {}, error: '' });
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!key) return undefined;
    let cancelled = false;

    (async () => {
      try {
        const archives = await loadAccessibleArchives({ effectiveEmail: email });
        let progress = {};
        if (withProgress) {
          const snap = await getDoc(doc(db, 'user_progress', email));
          progress = snap.exists() ? snap.data() : {};
        }
        if (!cancelled) setState({ key: `${key}|${reload}`, archives, progress, error: '' });
      } catch (problem) {
        if (!cancelled) setState({ key: `${key}|${reload}`, archives: [], progress: {}, error: problem.message || 'Could not load the archive.' });
      }
    })();

    return () => { cancelled = true; };
  }, [key, email, withProgress, reload]);

  const current = state.key === `${key}|${reload}` ? state : null;

  return {
    signedOut: !authLoading && !user?.isAuthorized,
    loading: Boolean(key) && !current,
    archives: current?.archives || [],
    progress: current?.progress || {},
    error: current?.error || '',
    retry: () => setReload(value => value + 1)
  };
}
