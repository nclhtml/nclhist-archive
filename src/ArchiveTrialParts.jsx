import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpDown, Check, ChevronDown, SlidersHorizontal, Star, X } from 'lucide-react';

const TEXT = {
  filters: ['Filters', '篩選'],
  clear: ['Clear all', '全部清除'],
  done: ['Show {n} results', '顯示 {n} 項結果'],
  sort: ['Sort', '排序'],
  none: ['No options', '沒有選項'],
  questions: ['{n} questions', '{n} 題'],
  matched: ['{n} matched', '{n} 題符合'],
  show: ['Show questions', '顯示題目'],
  hide: ['Hide questions', '隱藏題目'],
  star: ['Star / To-Do Later', '加星號 / 稍後再做'],
  markDone: ['Mark as Done', '標示為完成']
};

const tx = (language, key, vars = {}) =>
  TEXT[key][language === 'zh' ? 1 : 0].replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');

const optionValue = option => (typeof option === 'object' ? option.value : option);
const optionLabel = option => (typeof option === 'object' ? option.label : option);

// Filter groups as compact buttons; each opens a sheet of tappable chips.
// Selected values show as removable chips so students always see what is on.
export function TrialFilterBar({ groups, filters, setFilters, labelOf, resultCount, onReset, sort, onSort, sortOptions, language, t }) {
  const [open, setOpen] = useState(null);
  const group = groups.find(item => item.key === open);
  const active = groups.flatMap(item => filters[item.key].map(value => ({ key: item.key, value, option: item.options.find(o => optionValue(o) === value) })));

  const toggle = (key, value) => {
    const current = filters[key];
    setFilters({ ...filters, [key]: current.includes(value) ? current.filter(v => v !== value) : [...current, value] });
  };

  return (
    <div className="at-filters">
      <div className="at-filter-grid">
        {groups.map(item => {
          const count = filters[item.key].length;
          return (
            <button
              type="button"
              key={item.key}
              className={`at-filter-btn ${count ? 'is-on' : ''}`}
              disabled={item.disabled}
              title={item.disabled ? item.helper : undefined}
              onClick={() => setOpen(item.key)}
            >
              <span>{item.short || t(item.title)}</span>
              {count ? <em>{count}</em> : <ChevronDown size={12} />}
            </button>
          );
        })}
        <label className="at-filter-btn at-sort">
          <ArrowUpDown size={12} aria-hidden="true" />
          <select value={sort} onChange={event => onSort(event.target.value)} aria-label={tx(language, 'sort')}>
            {sortOptions.map(option => <option key={option.value} value={option.value}>{t(option.label)}</option>)}
          </select>
        </label>
      </div>

      {active.length > 0 && (
        <div className="at-active">
          {active.map(({ key, value, option }) => (
            <button type="button" key={`${key}-${value}`} className="at-chip is-active" onClick={() => toggle(key, value)}>
              {labelOf(value, option ? optionLabel(option) : value)}
              <X size={12} />
            </button>
          ))}
          <button type="button" className="at-clear" onClick={onReset}>{tx(language, 'clear')}</button>
        </div>
      )}

      {group && createPortal(
        <div className="at-sheet-wrap" onClick={() => setOpen(null)}>
          <section className="at-sheet" role="dialog" aria-modal="true" aria-label={t(group.title)} onClick={event => event.stopPropagation()}>
            <header>
              <SlidersHorizontal size={16} />
              <h2>{t(group.title)}</h2>
              <button type="button" onClick={() => setOpen(null)} aria-label="Close"><X size={18} /></button>
            </header>
            <div className="at-sheet-body">
              {(group.sections || [{ options: group.options }]).map((section, index) => (
                <div key={section.title || index}>
                  {section.title && <h3>{t(section.title)}</h3>}
                  <div className="at-chips">
                    {section.options.map(option => {
                      const value = optionValue(option);
                      const on = filters[group.key].includes(value);
                      return (
                        <button type="button" key={value} className={`at-chip ${on ? 'is-active' : ''}`} aria-pressed={on} onClick={() => toggle(group.key, value)}>
                          {on && <Check size={12} />}
                          {labelOf(value, optionLabel(option))}
                        </button>
                      );
                    })}
                    {section.options.length === 0 && <span className="at-none">{tx(language, 'none')}</span>}
                  </div>
                </div>
              ))}
            </div>
            <footer>
              {filters[group.key].length > 0 && (
                <button type="button" className="at-clear" onClick={() => setFilters({ ...filters, [group.key]: [] })}>
                  {tx(language, 'clear')}
                </button>
              )}
              <button type="button" className="at-done" onClick={() => setOpen(null)}>
                {tx(language, 'done', { n: resultCount })}
              </button>
            </footer>
          </section>
        </div>,
        document.body
      )}
    </div>
  );
}

// A compact result card: title, a single line of facts and the first lines
// of the question. Admin-only facts and file details are left out.
export function TrialResultCard({ item, starred, done, onStar, onDone, onOpen, onOpenChild, snippet, tags, language, t, hasSearch }) {
  const [expanded, setExpanded] = useState(false);
  const { parent, child, isFullPaper } = item;
  const children = isFullPaper ? (hasSearch || !item.hasFullAccess ? item.matchedChildren : parent.subQuestions) : [];
  const showChildren = isFullPaper && (hasSearch || expanded);
  const p1 = String(parent.paperType || '').includes('1');

  return (
    <article className={`at-card ${done ? 'is-done' : ''}`}>
      <button type="button" className="at-card-main" onClick={onOpen}>
        <span className="at-card-facts">
          <span className={`at-paper ${p1 ? 'is-p1' : 'is-p2'}`}>{p1 ? 'P1' : 'P2'}</span>
          <span>{parent.year}</span>
          {parent.origin !== 'DSE Pastpaper' && <span>{t(parent.origin)}</span>}
          {!isFullPaper && child?.marks && <span>{t(`${child.marks} Marks`)}</span>}
          {isFullPaper && (
            <span>
              {tx(language, 'questions', { n: parent.subQuestions.length })}
              {hasSearch ? ` · ${tx(language, 'matched', { n: item.matchedChildrenCount })}` : ''}
            </span>
          )}
        </span>
        <strong className="at-card-title">
          {item.isExtraPractice && <em className="at-extra">{t('[Extra Practice]')}</em>}
          {parent.title}
          {!isFullPaper && <span className="at-q">Q{child.label}</span>}
        </strong>
        {!isFullPaper && <span className="at-snippet">{snippet(child)}</span>}
        {!isFullPaper && tags(child).length > 0 && (
          <span className="at-tags">{tags(child).slice(0, 3).map(tag => <i key={tag}>{tag}</i>)}</span>
        )}
      </button>

      <div className="at-card-actions">
        <button type="button" className={`at-icon ${starred ? 'is-star' : ''}`} aria-pressed={starred} aria-label={tx(language, 'star')} title={tx(language, 'star')} onClick={onStar}>
          <Star size={15} />
        </button>
        <button type="button" className={`at-icon ${done ? 'is-done' : ''}`} aria-pressed={done} aria-label={tx(language, 'markDone')} title={tx(language, 'markDone')} onClick={onDone}>
          <Check size={15} />
        </button>
      </div>

      {isFullPaper && !hasSearch && (
        <button type="button" className="at-expand" onClick={() => setExpanded(value => !value)} aria-expanded={expanded}>
          {expanded ? tx(language, 'hide') : tx(language, 'show')}
          <ChevronDown size={12} className={expanded ? 'is-up' : ''} />
        </button>
      )}

      {showChildren && (
        <ol className="at-subs">
          {children.map(sub => (
            <li key={sub.id}>
              <button type="button" onClick={() => onOpenChild(sub)}>
                <span className="at-q">Q{sub.label}</span>
                <span className="at-snippet">{snippet(sub)}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </article>
  );
}
