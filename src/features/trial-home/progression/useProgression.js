import { useEffect, useSyncExternalStore } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../../../firebase.js';
import { useAuth } from '../../../main.jsx';
import { DEFAULT_TOPIC_TIER, hkNowString, unlockedTier } from './progressionModel.js';

const PREVIEW_KEY = 'trialHome.previewRole';

// One shared load of the access configuration for every trial room.
let state = {
  loaded: false,
  roles: [],
  tiers: [],
  tierAccess: {},
  topicTier: { ...DEFAULT_TOPIC_TIER },
  previewRole: globalThis.localStorage?.getItem(PREVIEW_KEY) || ''
};
let loading = null;
const listeners = new Set();
const emit = next => {
  state = { ...state, ...next };
  listeners.forEach(listener => listener());
};

function load() {
  if (loading) return loading;
  loading = Promise.all([
    getDoc(doc(db, 'system_settings', 'config')).catch(() => null),
    getDoc(doc(db, 'settings', 'trial_progression')).catch(() => null)
  ]).then(([config, progression]) => {
    const data = config?.data?.() || {};
    emit({
      loaded: true,
      roles: Array.isArray(data.roles) ? data.roles.filter(role => role !== 'admin') : [],
      tiers: Array.isArray(data.tiers) ? data.tiers.filter(tier => /^\d+$/.test(tier.id)) : [],
      tierAccess: data.tierAccess || {},
      topicTier: { ...DEFAULT_TOPIC_TIER, ...(progression?.data?.()?.topicTier || {}) }
    });
  });
  return loading;
}

export async function saveTopicTier(topicTier) {
  await setDoc(doc(db, 'settings', 'trial_progression'), { topicTier, updatedAt: Date.now() }, { merge: true });
  emit({ topicTier: { ...DEFAULT_TOPIC_TIER, ...topicTier } });
}

export function setPreviewRole(role) {
  try {
    if (role) globalThis.localStorage?.setItem(PREVIEW_KEY, role);
    else globalThis.localStorage?.removeItem(PREVIEW_KEY);
  } catch {
    // Preview only lasts for this visit.
  }
  emit({ previewRole: role });
}

const subscribe = listener => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const snapshot = () => state;

// The highest unlocked tier for the signed-in student. Administrators see
// everything, unless the superadmin is previewing a student role.
export default function useProgression() {
  const { user } = useAuth();
  const current = useSyncExternalStore(subscribe, snapshot, snapshot);
  useEffect(() => {
    load();
  }, []);
  const isSuper = Boolean(user?.isSuperAdmin);
  const previewing = isSuper && Boolean(current.previewRole);
  const role = previewing ? current.previewRole : user?.role;
  const everything = (user?.isAdmin && !previewing) || !current.loaded;
  const maxTier = everything ? Infinity : unlockedTier(current.tierAccess, role, hkNowString());
  return { ...current, role, isSuper, previewing, maxTier };
}
