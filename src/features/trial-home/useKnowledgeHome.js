import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../../firebase.js';
import { useAuth } from '../../main.jsx';
import { knowledgeApi, setKnowledgeInspectionEmail } from '../knowledge-test/api.js';

// Last home per account, so the briefing board opens instantly on later visits
// while a fresh copy loads in the background.
const homeCache = new Map();

// Loads the real Knowledge Test home with the same account checks as the
// classic page, including read-only inspection while impersonating.
export default function useKnowledgeHome() {
  const { user, realUser, authLoading } = useAuth();
  const [authUid, setAuthUid] = useState(() => auth.currentUser?.uid || null);
  const [state, setState] = useState({ key: null, home: null, error: '' });

  useLayoutEffect(() => {
    setKnowledgeInspectionEmail(user?.isImpersonating ? user.email : '');
    return () => setKnowledgeInspectionEmail('');
  }, [user?.isImpersonating, user?.email]);

  useEffect(() => onAuthStateChanged(auth, current => setAuthUid(current?.uid || null)), []);

  const ready = Boolean(
    !authLoading &&
    authUid &&
    realUser?.isAuthorized &&
    String(auth.currentUser?.email || '').toLowerCase().trim() ===
      String(realUser?.email || '').toLowerCase().trim()
  );

  // Results are tied to the account they were loaded for, so a stale
  // response never shows after switching accounts.
  const key = ready ? `${authUid}|${user?.email || ''}|${Boolean(user?.isImpersonating)}` : null;
  const cached = key ? homeCache.get(key) : null;
  const current = state.key === key ? state : { home: cached || null, error: '' };

  const refresh = useCallback(async () => {
    const result = await knowledgeApi('home');
    homeCache.set(key, result);
    setState({ key, home: result, error: '' });
    return result;
  }, [key]);

  useEffect(() => {
    if (!key) return undefined;
    let active = true;
    knowledgeApi('home')
      .then(result => {
        homeCache.set(key, result);
        if (active) setState({ key, home: result, error: '' });
      })
      .catch(problem => {
        if (active) setState({ key, home: null, error: problem.message || 'Could not load the Knowledge Test.' });
      });
    return () => { active = false; };
  }, [key]);

  return {
    home: current.home,
    error: current.error,
    loading: Boolean(key) && !current.home && !current.error,
    refresh,
    ready,
    readOnly: Boolean(user?.isImpersonating || current.home?.actor?.readOnly)
  };
}
