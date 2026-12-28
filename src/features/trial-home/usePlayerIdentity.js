import { useCallback, useEffect, useRef, useState } from 'react';
import { collection, doc, getDoc, getDocs, limit, orderBy, query, setDoc } from 'firebase/firestore';
import { auth, db } from '../../firebase.js';
import { useAuth } from '../../main.jsx';
import { cleanText, defaultName, MOTTO_MAX, NAME_MAX, publicCard, sortLeaderboard } from './profileModel.js';
import useSquad from './squad/useSquad.js';

// Trial decorations that other players can see: an avatar frame and a title.
const withDecor = (card, equip) => ({
  ...card,
  ...(equip?.frame ? { frame: equip.frame } : {}),
  ...(equip?.title ? { title: equip.title } : {})
});

const CACHE_KEY = 'trialHome.identity.v1';
const COLLECTION = 'trial_profiles';

function readCache() {
  try {
    return JSON.parse(globalThis.localStorage?.getItem(CACHE_KEY) || 'null');
  } catch {
    return null;
  }
}

// The player's public card (name, motto, avatar) plus the leaderboard.
// Level, XP and medals still come from the trial's browser-only progress.
export default function usePlayerIdentity(profile) {
  const { user, realUser } = useAuth();
  const uid = auth.currentUser?.uid || null;
  const canWrite = Boolean(uid && realUser?.isAuthorized && !user?.isImpersonating);
  const fallbackName = defaultName(realUser?.displayName, realUser?.email);

  const [identity, setIdentity] = useState(() => readCache() || { name: fallbackName, motto: '', avatar: 'shield|#556b2f' });
  const [loadedFor, setLoadedFor] = useState(null);
  const lastPublished = useRef('');
  const { equip } = useSquad();

  useEffect(() => {
    if (!uid) return undefined;
    let active = true;
    getDoc(doc(db, COLLECTION, uid))
      .then(snap => {
        if (!active) return;
        if (snap.exists()) {
          const data = snap.data();
          const next = { name: data.name || fallbackName, motto: data.motto || '', avatar: data.avatar || 'shield|#556b2f' };
          setIdentity(next);
          globalThis.localStorage?.setItem(CACHE_KEY, JSON.stringify(next));
        }
        setLoadedFor(uid);
      })
      .catch(() => { if (active) setLoadedFor(uid); });
    return () => { active = false; };
  }, [uid, fallbackName]);

  const card = withDecor(publicCard(identity, profile), equip);
  const cardKey = JSON.stringify(card);

  // Keep the public card in step with level, XP and medals.
  useEffect(() => {
    if (!canWrite || loadedFor !== uid || lastPublished.current === cardKey) return undefined;
    const timer = window.setTimeout(() => {
      setDoc(doc(db, COLLECTION, uid), { ...JSON.parse(cardKey), updatedAt: Date.now() })
        .then(() => { lastPublished.current = cardKey; })
        .catch(problem => console.warn('Trial profile was not published:', problem));
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [canWrite, loadedFor, uid, cardKey]);

  const saveIdentity = useCallback(async next => {
    const cleaned = {
      name: cleanText(next.name, NAME_MAX) || fallbackName,
      motto: cleanText(next.motto, MOTTO_MAX),
      avatar: next.avatar
    };
    setIdentity(cleaned);
    globalThis.localStorage?.setItem(CACHE_KEY, JSON.stringify(cleaned));
    if (!canWrite) return;
    const published = withDecor(publicCard(cleaned, profile), equip);
    await setDoc(doc(db, COLLECTION, uid), { ...published, updatedAt: Date.now() });
    lastPublished.current = JSON.stringify(published);
  }, [canWrite, uid, profile, fallbackName, equip]);

  const loadLeaderboard = useCallback(async () => {
    const snap = await getDocs(query(collection(db, COLLECTION), orderBy('xp', 'desc'), limit(100)));
    return sortLeaderboard(snap.docs.map(entry => ({ ...entry.data(), id: entry.id, isMe: entry.id === uid })));
  }, [uid]);

  const decor = { background: equip?.background || null, stickers: equip?.stickers || [] };
  return { identity, card, decor, saveIdentity, loadLeaderboard, canWrite };
}
