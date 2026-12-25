import React, { useId } from 'react';
import {
  Anchor,
  Compass,
  Crosshair,
  Crown,
  Flame,
  Gem,
  Globe,
  Handshake,
  Lock,
  Medal as MedalIcon,
  Mountain,
  Package,
  Plane,
  Puzzle,
  Rocket,
  ScrollText,
  Shield,
  Star,
  Sun,
  Swords
} from 'lucide-react';

const MOTIFS = {
  anchor: Anchor,
  compass: Compass,
  crosshair: Crosshair,
  crown: Crown,
  flame: Flame,
  gem: Gem,
  globe: Globe,
  handshake: Handshake,
  medal: MedalIcon,
  mountain: Mountain,
  package: Package,
  plane: Plane,
  puzzle: Puzzle,
  rocket: Rocket,
  scroll: ScrollText,
  shield: Shield,
  star: Star,
  sun: Sun,
  swords: Swords
};

const METALS = {
  bronze: { light: '#f0b27a', mid: '#cd7f32', dark: '#7a4a1e', ink: '#3d230c' },
  silver: { light: '#ffffff', mid: '#c0c7d0', dark: '#6b7480', ink: '#2c3440' },
  gold: { light: '#fff3b0', mid: '#e3b23c', dark: '#8a6416', ink: '#3f2c05' },
  legendary: { light: '#fffbe6', mid: '#ffcf40', dark: '#9c27b0', ink: '#2a0a3a' }
};

function starPoints(cx, cy, outer, inner, points) {
  const result = [];
  for (let i = 0; i < points * 2; i += 1) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = (Math.PI * i) / points - Math.PI / 2;
    result.push(`${cx + radius * Math.cos(angle)},${cy + radius * Math.sin(angle)}`);
  }
  return result.join(' ');
}

function Laurel({ color }) {
  const leaves = [];
  for (let i = 0; i < 7; i += 1) {
    const angle = 200 + i * 22;
    const rad = (angle * Math.PI) / 180;
    const x = 50 + 36 * Math.cos(rad);
    const y = 90 + 36 * Math.sin(rad);
    leaves.push(
      <ellipse key={`l${i}`} cx={x} cy={y} rx="3" ry="6.5" fill={color} transform={`rotate(${angle + 90} ${x} ${y})`} />,
      <ellipse key={`r${i}`} cx={100 - x} cy={y} rx="3" ry="6.5" fill={color} transform={`rotate(${-(angle + 90)} ${100 - x} ${y})`} />
    );
  }
  return <g opacity="0.95">{leaves}</g>;
}

export default function Medal({ achievement, earned = true, size = 72, className = '' }) {
  const uid = useId().replace(/:/g, '');
  const metal = METALS[achievement.tier] || METALS.bronze;
  const hidden = achievement.secret && !earned;
  const Motif = hidden ? null : earned ? MOTIFS[achievement.motif] || Star : Lock;
  const [r1, r2, r3] = achievement.ribbon;

  return (
    <svg
      viewBox="0 0 100 130"
      width={size}
      height={size * 1.3}
      className={`th-medal th-medal--${achievement.tier} ${earned ? 'is-earned' : 'is-locked'} ${className}`}
      role="img"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`m${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={metal.light} />
          <stop offset="45%" stopColor={metal.mid} />
          <stop offset="100%" stopColor={metal.dark} />
        </linearGradient>
        <radialGradient id={`g${uid}`}>
          <stop offset="0%" stopColor="#fff6c8" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#fff6c8" stopOpacity="0" />
        </radialGradient>
        <clipPath id={`c${uid}`}>
          <polygon points="26,0 74,0 66,56 34,56" />
        </clipPath>
      </defs>

      <g clipPath={`url(#c${uid})`}>
        <rect x="20" y="0" width="22" height="60" fill={r1} />
        <rect x="42" y="0" width="16" height="60" fill={r2} />
        <rect x="58" y="0" width="22" height="60" fill={r3} />
        <rect x="20" y="0" width="60" height="60" fill="url(#m${uid})" opacity="0.12" />
        <rect x="20" y="48" width="60" height="10" fill="#000" opacity="0.18" />
      </g>
      <rect x="40" y="54" width="20" height="7" rx="2" fill={`url(#m${uid})`} stroke={metal.dark} strokeWidth="0.8" />

      {achievement.tier === 'legendary' && (
        <>
          <circle cx="50" cy="92" r="40" fill={`url(#g${uid})`} className="th-medal-glow" />
          <polygon points={starPoints(50, 92, 38, 26, 16)} fill={`url(#m${uid})`} stroke={metal.dark} strokeWidth="0.8" />
        </>
      )}
      {achievement.tier === 'silver' && (
        <polygon points={starPoints(50, 92, 35, 29, 12)} fill={`url(#m${uid})`} stroke={metal.dark} strokeWidth="0.8" />
      )}
      {achievement.tier === 'gold' && <Laurel color={metal.mid} />}

      <circle cx="50" cy="92" r="27" fill={`url(#m${uid})`} stroke={metal.dark} strokeWidth="1.5" />
      <circle cx="50" cy="92" r="22" fill="none" stroke={metal.light} strokeOpacity="0.7" strokeWidth="1" strokeDasharray="2 2" />

      {Motif ? (
        <Motif x="35" y="77" width="30" height="30" color={metal.ink} strokeWidth={2.2} />
      ) : (
        <text x="50" y="101" textAnchor="middle" fontSize="26" fontWeight="700" fill={metal.ink}>?</text>
      )}

      {earned && <ellipse cx="40" cy="80" rx="9" ry="4" fill="#fff" opacity="0.35" transform="rotate(-30 40 80)" />}
    </svg>
  );
}
