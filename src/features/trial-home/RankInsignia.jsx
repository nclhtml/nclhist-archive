import React from 'react';

export default function RankInsignia({ index, size = 34 }) {
  const shapes = [];
  if (index === 0) {
    shapes.push(<circle key="c" cx="20" cy="20" r="7" fill="none" stroke="currentColor" strokeWidth="3" />);
  } else if (index <= 3) {
    for (let i = 0; i < index; i += 1) {
      const y = 12 + i * 7;
      shapes.push(<polyline key={i} points={`8,${y + 6} 20,${y} 32,${y + 6}`} fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinejoin="round" />);
    }
  } else if (index <= 5) {
    for (let i = 0; i < index - 3; i += 1) {
      shapes.push(<rect key={i} x={index === 4 ? 16 : 10 + i * 13} y="8" width="7" height="24" rx="1.5" fill="currentColor" />);
    }
  } else {
    const stars = index - 5;
    for (let i = 0; i < stars; i += 1) {
      const cx = 20 + (i - (stars - 1) / 2) * 9;
      shapes.push(<text key={i} x={cx} y="26" textAnchor="middle" fontSize="13" fill="currentColor">★</text>);
    }
  }
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} className="th-insignia" aria-hidden="true">
      {shapes}
    </svg>
  );
}
