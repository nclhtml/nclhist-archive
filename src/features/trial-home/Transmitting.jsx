import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import { ASSET } from './useCampaign.js';

// "HQ" and "SOS"-free filler in Morse, scrolled on the paper tape.
const TAPE = '·−·· ·· ··· − · −· ·· −· −−·   ···· −−·−   ·−· · −·−· · ·· ···− ·· −· −−·   ';

export default function Transmitting({ active, label, delay = 350 }) {
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (!active) return undefined;
    const timer = window.setTimeout(() => setShown(true), delay);
    return () => {
      window.clearTimeout(timer);
      setShown(false);
    };
  }, [active, delay]);

  return (
    <AnimatePresence>
      {active && shown && (
        <Motion.div
          className="tx"
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 30, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20 }}
        >
          <div className="tx-device">
            <img src={`${ASSET}telegraph.webp`} alt="" className="tx-key" />
            <span className="tx-lamp" aria-hidden="true" />
          </div>
          <div className="tx-body">
            <span className="tx-label">{label}</span>
            <div className="tx-tape" aria-hidden="true">
              <span>{TAPE}{TAPE}</span>
            </div>
            <div className="tx-signal" aria-hidden="true">
              {[0, 1, 2, 3, 4].map(i => <i key={i} style={{ animationDelay: `${i * 0.12}s` }} />)}
            </div>
          </div>
        </Motion.div>
      )}
    </AnimatePresence>
  );
}
