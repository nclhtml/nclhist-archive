import React, { useRef } from 'react';
import { ChevronLeft, ChevronRight, Smartphone } from 'lucide-react';
import { usePagedFit } from './gameHooks.js';

export function RotateNotice({ language }) {
  return (
    <div className="rotate-notice" role="alert">
      <Smartphone size={48} />
      <strong>{language === 'zh' ? '請將手機轉回直向' : 'Please turn your phone upright'}</strong>
      <span>{language === 'zh' ? '遊戲只支援直向畫面。' : 'The game is designed for portrait mode.'}</span>
    </div>
  );
}

export function PageArrows({ current, last, onChange, language, className = '' }) {
  if (last === 0) return null;
  return (
    <div className={`gs-pager ${className}`}>
      <button type="button" disabled={current === 0} onClick={() => onChange(current - 1)} aria-label={language === 'zh' ? '上一頁' : 'Previous page'}>
        <ChevronLeft size={18} />
      </button>
      <span className="gs-pager-dots" aria-label={`${current + 1} / ${last + 1}`}>
        {Array.from({ length: last + 1 }, (_, i) => (
          <i key={i} className={i === current ? 'is-on' : ''} />
        ))}
      </span>
      <button type="button" disabled={current === last} onClick={() => onChange(current + 1)} aria-label={language === 'zh' ? '下一頁' : 'Next page'}>
        <ChevronRight size={18} />
      </button>
    </div>
  );
}

export function RoomTabs({ tabs, active, onChange, label }) {
  return (
    <nav className="gs-tabs" role="tablist" aria-label={label}>
      {tabs.map(tab => (
        <button
          type="button"
          role="tab"
          key={tab.id}
          aria-selected={active === tab.id}
          className={`${active === tab.id ? 'is-active' : ''} ${tab.alert ? 'is-alert' : ''}`}
          onClick={() => onChange(tab.id)}
        >
          {tab.icon}
          <span>{tab.label}</span>
          {tab.badge !== undefined && tab.badge !== null && <em>{tab.badge}</em>}
        </button>
      ))}
    </nav>
  );
}

// Renders only the tiles that fit in the available space, with page arrows.
export function FitGrid({ items, renderItem, options, resetKey, language, className = '', footer, empty }) {
  const ref = useRef(null);
  const page = usePagedFit(ref, items, options, resetKey);
  return (
    <div className={`gs-fit ${className}`}>
      <div className="gs-fit-area" ref={ref}>
        {page.ready && (items.length ? (
          <div
            className="gs-fit-grid"
            style={{ gridTemplateColumns: `repeat(${page.cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${page.rows}, minmax(0, 1fr))` }}
          >
            {page.items.map((item, index) => renderItem(item, index + page.current * page.cols * page.rows))}
          </div>
        ) : empty)}
      </div>
      <div className="gs-fit-foot">
        <PageArrows current={page.current} last={page.last} onChange={page.setPage} language={language} />
        {footer}
      </div>
    </div>
  );
}
