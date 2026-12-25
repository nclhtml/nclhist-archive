import React from 'react';
import { BookOpen, Loader2, Star } from 'lucide-react';

import { isPaperGroup } from '../../topicPercentile.js';

const LEVELS = [
  { from: 75, label: 'Well above the middle', bar: 'bg-emerald-600', text: 'text-emerald-700' },
  { from: 55, label: 'Above the middle', bar: 'bg-teal-500', text: 'text-teal-700' },
  { from: 45, label: 'Around the middle', bar: 'bg-blue-500', text: 'text-blue-700' },
  { from: 25, label: 'Below the middle', bar: 'bg-amber-500', text: 'text-amber-700' },
  { from: -Infinity, label: 'Well below the middle', bar: 'bg-rose-500', text: 'text-rose-700' }
];

const CLASS_LEVEL = { label: '', bar: 'bg-blue-600', text: 'text-blue-700' };

function TopicRow({ stat, isAdmin, tag, t }) {
  const level = isAdmin
    ? CLASS_LEVEL
    : LEVELS.find(entry => stat.value >= entry.from);

  return (
    <li className="px-4 py-3 md:px-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="font-bold text-slate-800">
          {t(stat.topic)}
          {tag && (
            <span className={`ml-2 rounded-full px-2 py-0.5 text-xs ${tag.style}`}>
              {tag.label}
            </span>
          )}
        </span>

        <span className={`text-lg font-extrabold ${level.text}`}>
          {isAdmin ? `${stat.value.toFixed(1)}%` : stat.value.toFixed(0)}
        </span>
      </div>

      <div className="relative mt-1.5 h-2.5 rounded-full bg-slate-200" aria-hidden="true">
        <div
          className={`h-full rounded-full ${level.bar}`}
          style={{ width: `${Math.min(100, Math.max(0, stat.value))}%` }}
        />
        {!isAdmin && (
          <span className="absolute -bottom-1 -top-1 left-1/2 w-0.5 bg-slate-500" />
        )}
      </div>

      <div className="mt-1.5 flex flex-wrap justify-between gap-2 text-xs text-slate-600">
        <span>{t(level.label)}</span>
        <span>{t('Works counted')}: {stat.count}</span>
      </div>
    </li>
  );
}

export default function TopicPerformance({
  stats,
  isAdmin,
  comparisonText,
  onRecommend,
  recommending,
  t
}) {
  const topics = stats.filter(stat => !isPaperGroup(stat.topic));
  const papers = stats
    .filter(stat => isPaperGroup(stat.topic))
    .sort((a, b) => a.topic.localeCompare(b.topic));

  const getTag = index => {
    if (topics.length < 2) return null;

    if (index === 0) {
      return { label: t('Strongest'), style: 'bg-emerald-100 text-emerald-800' };
    }

    return index === topics.length - 1
      ? { label: t('Weakest'), style: 'bg-rose-100 text-rose-800' }
      : null;
  };

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4 md:px-6">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-800">
            <BookOpen className="text-blue-600" size={20} />
            {t('Performance by Topic')}
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            {isAdmin
              ? t('Class average score in each topic.')
              : comparisonText}
          </p>
        </div>

        {!isAdmin && stats.length > 0 && (
          <button
            type="button"
            disabled={recommending}
            onClick={onRecommend}
            className="flex min-h-[40px] items-center gap-2 rounded-lg bg-amber-500 px-3 text-sm font-bold text-white hover:bg-amber-600 disabled:opacity-50"
          >
            {recommending
              ? <Loader2 size={16} className="animate-spin" />
              : <Star size={16} className="fill-current" />}
            {recommending ? t('Loading...') : t('Get Recommendations')}
          </button>
        )}
      </div>

      {stats.length === 0 ? (
        <p className="p-8 text-center text-slate-500">
          {t('No topic results yet. They appear once marked work is linked to a topic.')}
        </p>
      ) : (
        <>
          <ul className="divide-y divide-slate-100">
            {topics.map((stat, index) => (
              <TopicRow
                key={stat.topic}
                stat={stat}
                isAdmin={isAdmin}
                tag={getTag(index)}
                t={t}
              />
            ))}
          </ul>

          {papers.length > 0 && (
            <>
              <h3 className="border-y border-slate-200 bg-slate-50 px-4 py-2 text-sm font-bold text-slate-600 md:px-6">
                {t('Paper Breakdown')}
              </h3>
              <ul className="divide-y divide-slate-100">
                {papers.map(stat => (
                  <TopicRow key={stat.topic} stat={stat} isAdmin={isAdmin} t={t} />
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </section>
  );
}
