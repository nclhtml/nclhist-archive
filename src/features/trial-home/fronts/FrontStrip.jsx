import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import { Flag } from 'lucide-react';

// The in-mission front: each answer pushes the line forward or back with a shell burst.
export default function FrontStrip({ position, language, hospital = false }) {
  const zh = language === 'zh';
  const last = useRef(position);
  const [burst, setBurst] = useState(null);

  useEffect(() => {
    if (position === last.current) return undefined;
    const forward = position > last.current;
    last.current = position;
    const id = window.setTimeout(() => setBurst({ forward, at: Date.now() }), 0);
    const clear = window.setTimeout(() => setBurst(null), 1200);
    return () => {
      window.clearTimeout(id);
      window.clearTimeout(clear);
    };
  }, [position]);

  const clamped = Math.max(2, Math.min(98, position));
  return (
    <div className={`fr-strip ${hospital ? 'is-hospital' : ''}`} aria-label={zh ? `前線 ${Math.round(position)}%` : `Front line ${Math.round(position)}%`}>
      <Motion.span className="fr-strip-ours" animate={{ width: `${clamped}%` }} transition={{ type: 'spring', damping: 14, stiffness: 90 }} />
      <span className="fr-strip-wire" aria-hidden="true" />
      <Motion.span className="fr-strip-line" animate={{ left: `${clamped}%` }} transition={{ type: 'spring', damping: 14, stiffness: 90 }}>
        <Motion.span key={burst?.at || 'flag'} animate={burst ? { y: [0, -6, 0], rotate: burst.forward ? [0, -12, 0] : [0, 18, 0] } : {}} transition={{ duration: 0.5 }}>
          <Flag size={16} />
        </Motion.span>
      </Motion.span>
      <AnimatePresence>
        {burst && (
          <Motion.span key={burst.at} className={`fr-burst ${burst.forward ? 'is-forward' : 'is-back'}`} style={{ left: `${clamped}%` }}
            initial={{ scale: 0.2, opacity: 1 }} animate={{ scale: 1.6, opacity: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.7 }} />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {burst && (
          <Motion.span key={`t${burst.at}`} className={`fr-strip-call ${burst.forward ? 'is-forward' : 'is-back'}`}
            initial={{ y: 6, opacity: 0 }} animate={{ y: -2, opacity: 1 }} exit={{ opacity: 0 }}>
            {burst.forward ? (zh ? '推進！' : 'ADVANCE!') : (zh ? '被擊退！' : 'PUSHED BACK!')}
          </Motion.span>
        )}
      </AnimatePresence>
      <span className="fr-strip-label">{hospital ? (zh ? '傷兵康復進度' : 'Recovery') : `${Math.round(position)}%`}</span>
    </div>
  );
}
