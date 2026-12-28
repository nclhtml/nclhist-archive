import React, { useEffect, useState } from 'react';
import './loading-bar.css';

// A progress bar for loading screens. Without a real `progress` value it
// climbs quickly, then slows as it nears the end, so it never looks stuck.
export default function LoadingBar({ label, progress = null, fullScreen = false }) {
  const [simulated, setSimulated] = useState(8);
  useEffect(() => {
    if (progress !== null) return undefined;
    const id = window.setInterval(() => setSimulated(value => value + (94 - value) * 0.09), 120);
    return () => window.clearInterval(id);
  }, [progress]);
  const value = Math.round(progress ?? simulated);

  return (
    <div className={`lb-wrap ${fullScreen ? 'is-full' : ''}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} aria-label={label}>
      <div className="lb-box">
        {label && <p className="lb-label">{label}</p>}
        <div className="lb-track"><span style={{ width: `${value}%` }} /></div>
        <p className="lb-pct">{value}%</p>
      </div>
    </div>
  );
}
