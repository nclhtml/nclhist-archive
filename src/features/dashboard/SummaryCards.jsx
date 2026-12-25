import React from 'react';

// cards: [{ label, value, detail, onClick? }]
export default function SummaryCards({ cards }) {
  return (
    <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
      {cards.map(({ label, value, detail, onClick }) => {
        const Tag = onClick ? 'button' : 'div';

        return (
          <Tag
            key={label}
            {...(onClick ? { type: 'button', onClick } : {})}
            className={`flex min-w-0 flex-col items-start justify-start rounded-xl border border-slate-200 bg-white p-3 text-left shadow-sm md:p-4 ${onClick
              ? 'transition-colors hover:border-blue-400 hover:bg-blue-50'
              : ''
              }`}
          >
            <span className="block text-xs font-bold text-slate-500">{label}</span>
            <span className="mt-1 block break-words text-xl font-extrabold text-slate-800 md:text-2xl">
              {value}
            </span>
            {detail && (
              <span className="mt-0.5 block break-words text-xs text-slate-600">
                {detail}
              </span>
            )}
          </Tag>
        );
      })}
    </div>
  );
}
