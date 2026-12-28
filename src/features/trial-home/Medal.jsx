import React, { useId } from 'react';
import { ASSET } from './useCampaign.js';
import { COMMEMORATIVES, RIBBONS, medalDesign } from './medalArt.js';

// Rank devices pinned to the ribbon, like real campaign stars and oak leaves.
const DEVICE = {
  bronze: { fill: '#b5763a', edge: '#5e3a16' },
  silver: { fill: '#e8ecf1', edge: '#6b7480' },
  gold: { fill: '#ffd76a', edge: '#8a6416' },
  legendary: { fill: '#ffd76a', edge: '#8a6416' }
};

function starPath(cx, cy, r) {
  const points = [];
  for (let i = 0; i < 10; i += 1) {
    const radius = i % 2 === 0 ? r : r * 0.45;
    const angle = (Math.PI * i) / 5 - Math.PI / 2;
    points.push(`${(cx + radius * Math.cos(angle)).toFixed(2)},${(cy + radius * Math.sin(angle)).toFixed(2)}`);
  }
  return `M${points.join('L')}Z`;
}

function Ribbon({ stripes, uid }) {
  const total = stripes.reduce((sum, [, width]) => sum + width, 0);
  const offsets = stripes.reduce((list, [, width]) => [...list, list[list.length - 1] + (width / total) * 44], [28]);
  return (
    <g>
      <defs>
        <pattern id={`weave${uid}`} width="1.6" height="1.6" patternUnits="userSpaceOnUse">
          <rect width="0.6" height="1.6" fill="#000" opacity="0.13" />
        </pattern>
        <linearGradient id={`fold${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.28" />
          <stop offset="0.25" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.8" stopColor="#000" stopOpacity="0.1" />
          <stop offset="1" stopColor="#000" stopOpacity="0.4" />
        </linearGradient>
        <clipPath id={`rib${uid}`}>
          <path d="M28 4 H72 V40 L50 48 L28 40 Z" />
        </clipPath>
      </defs>
      <g clipPath={`url(#rib${uid})`}>
        {stripes.map(([color, width], index) => (
          <rect key={index} x={offsets[index]} y="0" width={(width / total) * 44 + 0.2} height="50" fill={color} />
        ))}
        <rect x="28" y="0" width="44" height="50" fill={`url(#weave${uid})`} />
        <rect x="28" y="0" width="44" height="50" fill={`url(#fold${uid})`} />
        <path d="M28 40 L50 48 L72 40" fill="none" stroke="#000" strokeOpacity="0.3" strokeWidth="1" />
      </g>
      <rect x="25" y="1" width="50" height="5" rx="1.5" fill="#c9a24a" stroke="#6b4f16" strokeWidth="0.6" />
      <rect x="25" y="1.4" width="50" height="1.4" rx="0.7" fill="#fff3c4" opacity="0.6" />
    </g>
  );
}

function Device({ tier, uid }) {
  const color = DEVICE[tier] || DEVICE.bronze;
  if (tier === 'legendary') {
    return (
      <g>
        <path d="M37 27 C41 17 48 17 50 22 C52 17 59 17 63 27 C57 24 53 26 50 31 C47 26 43 24 37 27 Z" fill={`url(#dev${uid})`} stroke={color.edge} strokeWidth="0.6" />
        <path d={starPath(50, 22, 4.2)} fill="#fff6d6" stroke={color.edge} strokeWidth="0.5" />
      </g>
    );
  }
  const count = tier === 'gold' ? 2 : 1;
  return (
    <g>
      {Array.from({ length: count }, (_, index) => {
        const cx = count === 1 ? 50 : 43 + index * 14;
        return <path key={index} d={starPath(cx, 23, 5)} fill={`url(#dev${uid})`} stroke={color.edge} strokeWidth="0.6" />;
      })}
    </g>
  );
}

function MedalFrame({ stripes, art, tier, earned, hidden, size, className, glow, children }) {
  const uid = useId().replace(/:/g, '');
  const color = DEVICE[tier] || DEVICE.bronze;
  return (
    <svg
      viewBox="0 0 100 130"
      width={size}
      height={size * 1.3}
      className={`th-medal th-medal--${tier} ${earned ? 'is-earned' : 'is-locked'} ${className}`}
      role="img"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`dev${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff" />
          <stop offset="0.45" stopColor={color.fill} />
          <stop offset="1" stopColor={color.edge} />
        </linearGradient>
        <radialGradient id={`aura${uid}`}>
          <stop offset="0" stopColor="#ffe9a8" stopOpacity="0.85" />
          <stop offset="1" stopColor="#ffe9a8" stopOpacity="0" />
        </radialGradient>
      </defs>

      <Ribbon stripes={stripes} uid={uid} />
      {earned && <Device tier={tier} uid={uid} />}

      <ellipse cx="50" cy="50" rx="4.5" ry="3.6" fill="none" stroke="#c9a24a" strokeWidth="1.8" />
      <ellipse cx="50" cy="49.4" rx="4.5" ry="3.6" fill="none" stroke="#fff3c4" strokeOpacity="0.5" strokeWidth="0.6" />

      {glow && earned && <circle cx="50" cy="90" r="42" fill={`url(#aura${uid})`} className="th-medal-glow" />}
      {hidden ? (
        <g>
          <circle cx="50" cy="90" r="34" fill="#1d160c" stroke="#5a4423" strokeWidth="2" />
          <text x="50" y="100" textAnchor="middle" fontSize="28" fontWeight="700" fill="#8a7448">?</text>
        </g>
      ) : (
        <image href={art} x="12" y="53" width="76" height="76" preserveAspectRatio="xMidYMid meet" />
      )}
      {children}
    </svg>
  );
}

export default function Medal({ achievement, earned = true, size = 72, className = '' }) {
  const design = medalDesign(achievement);
  return (
    <MedalFrame
      stripes={RIBBONS[design]}
      art={`${ASSET}medals/${design}.webp`}
      tier={achievement.tier}
      earned={earned}
      hidden={achievement.secret && !earned}
      glow={achievement.tier === 'legendary'}
      size={size}
      className={className}
    />
  );
}

// The unique reward for checking in on every day of a month.
export function CommemorativeMedal({ month, year, earned = true, size = 72, className = '' }) {
  const info = COMMEMORATIVES.find(item => item.month === month) || COMMEMORATIVES[0];
  return (
    <MedalFrame
      stripes={info.ribbon}
      art={`${ASSET}medals/commemorative.webp`}
      tier="legendary"
      earned={earned}
      hidden={false}
      glow
      size={size}
      className={`th-medal--commemorative ${className}`}
    >
      <text x="50" y="94" textAnchor="middle" fontSize="13" fontWeight="800" fill="#ffe7a1" fontFamily="Georgia, serif">
        {info.year}
      </text>
      {year && (
        <text x="50" y="104" textAnchor="middle" fontSize="6" fontWeight="700" fill="#ffe7a1" fontFamily="Georgia, serif" letterSpacing="0.6">
          {`${year} · ${String(month).padStart(2, '0')}`}
        </text>
      )}
    </MedalFrame>
  );
}
