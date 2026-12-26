import { useEffect, useState } from 'react';

export function isStandalone() {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.navigator.standalone
  );
}

export function isIos() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  // iPadOS reports itself as a Mac but has touch.
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

// Install support differs by platform:
// - Chrome/Edge/Samsung (Android, desktop): a saved beforeinstallprompt event
//   opens the native install dialog in one tap.
// - iPhone/iPad: Apple offers no install API, only Share → Add to Home Screen,
//   so the caller shows instructions instead.
export default function useInstallPrompt() {
  const [prompt, setPrompt] = useState(() => (typeof window === 'undefined' ? null : window.__installPrompt || null));
  const [installed, setInstalled] = useState(isStandalone);

  useEffect(() => {
    const sync = () => {
      setPrompt(window.__installPrompt || null);
      setInstalled(isStandalone());
    };
    window.addEventListener('installpromptready', sync);
    window.addEventListener('appinstalled', sync);
    return () => {
      window.removeEventListener('installpromptready', sync);
      window.removeEventListener('appinstalled', sync);
    };
  }, []);

  const install = async () => {
    if (!prompt) return 'unavailable';
    prompt.prompt();
    const choice = await prompt.userChoice.catch(() => null);
    // A prompt event can only be used once.
    window.__installPrompt = null;
    setPrompt(null);
    return choice?.outcome || 'dismissed';
  };

  return {
    installed,
    canPrompt: Boolean(prompt),
    ios: isIos(),
    install
  };
}
