import React, { useRef } from 'react';

export default function DashboardTabs({ tabs, active, onChange, label }) {
  const buttonsRef = useRef({});

  const handleKeyDown = event => {
    const index = tabs.findIndex(tab => tab.id === active);
    const next = {
      ArrowRight: (index + 1) % tabs.length,
      ArrowLeft: (index - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1
    }[event.key];

    if (next === undefined) return;

    event.preventDefault();
    onChange(tabs[next].id);
    buttonsRef.current[tabs[next].id]?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label={label}
      onKeyDown={handleKeyDown}
      className="mb-4 grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-sm sm:grid-cols-4"
    >
      {tabs.map(tab => {
        const { id, label: text } = tab;
        const Icon = tab.icon;
        const selected = id === active;

        return (
          <button
            key={id}
            ref={element => { buttonsRef.current[id] = element; }}
            type="button"
            role="tab"
            id={`dashboard-tab-${id}`}
            aria-selected={selected}
            aria-controls="dashboard-panel"
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(id)}
            className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-3 text-sm font-bold transition-colors ${selected
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100'
              }`}
          >
            <Icon size={16} className="shrink-0" /> {text}
          </button>
        );
      })}
    </div>
  );
}
