import React from 'react';
import { BarChart2 } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';

import { formatAssessmentMark } from '../../assessmentScoring.js';

const CATEGORIES = ['Assignments', 'Quizzes', 'Uniform Test', 'Exam'];

const shorten = text => (text.length > 18 ? `${text.slice(0, 17)}…` : text);

function GraphTooltip({ active, payload, metric, isAdmin, t }) {
  const point = active ? payload?.[0]?.payload : null;
  const value = point?.[metric];

  if (value === null || value === undefined) return null;

  return (
    <div className="max-w-xs rounded-lg border border-slate-200 bg-white p-3 text-sm shadow-lg">
      <div className="font-bold text-slate-800">{point.name}</div>
      <div className="mt-1 text-xs text-slate-500">
        {[t(point.category), point.term, point.date].filter(Boolean).join(' · ')}
      </div>
      <div className="mt-2 font-semibold text-blue-700">
        {metric === 'percentage'
          ? `${t('Score')}: ${formatAssessmentMark(value)}%`
          : `${t('Percentile')}: ${formatAssessmentMark(value)}`}
      </div>
      {point.total !== null && (
        <div className="mt-1 text-slate-700">
          {isAdmin ? t('Class average') : t('Mark')}
          {': '}
          {formatAssessmentMark(point.total)}
          {' / '}
          {formatAssessmentMark(point.fullMark)}
        </div>
      )}
    </div>
  );
}

export default function PerformanceGraph({
  data,
  metric,
  onMetricChange,
  categories,
  onCategoriesChange,
  excludeNoMarks,
  onExcludeNoMarksChange,
  isAdmin,
  comparisonText,
  t
}) {
  const names = new Map(data.map(point => [point.assessmentId, point.name]));
  const isPercentile = metric === 'percentile';

  const toggleCategory = category =>
    onCategoriesChange(
      categories.includes(category)
        ? categories.filter(entry => entry !== category)
        : [...categories, category]
    );

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:p-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-bold text-slate-800">
          <BarChart2 className="text-blue-600" size={20} />
          {t('Performance Overview')}
        </h2>

        {isAdmin ? (
          <span className="text-sm font-bold text-blue-700">
            {t('Class Average (%)')}
          </span>
        ) : (
          <div
            role="group"
            aria-label={t('Show results as')}
            className="inline-flex rounded-lg border border-slate-300 p-0.5"
          >
            {[
              ['percentage', t('Score (%)')],
              ['percentile', t('Percentile')]
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={metric === value}
                onClick={() => onMetricChange(value)}
                className={`min-h-[40px] rounded-md px-3 text-sm font-bold ${metric === value
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
                  }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        {CATEGORIES.map(category => {
          const selected = categories.includes(category);

          return (
            <button
              key={category}
              type="button"
              aria-pressed={selected}
              onClick={() => toggleCategory(category)}
              className={`min-h-[36px] rounded-full border px-3 text-xs font-bold transition-colors ${selected
                ? 'border-blue-600 bg-blue-50 text-blue-700'
                : 'border-slate-300 bg-white text-slate-500 hover:border-slate-400'
                }`}
            >
              {selected ? '✓ ' : ''}{t(category)}
            </button>
          );
        })}

        <label className="flex min-h-[36px] cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-600">
          <input
            type="checkbox"
            checked={excludeNoMarks}
            onChange={event => onExcludeNoMarksChange(event.target.checked)}
            className="h-4 w-4 accent-blue-600"
          />
          {t('Exclude missing marks')}
        </label>
      </div>

      {isPercentile && !isAdmin && (
        <p className="mb-3 text-xs text-slate-600">{comparisonText}</p>
      )}

      <div className="h-72 w-full md:h-80">
        {data.length === 0 ? (
          <div className="flex h-full items-center justify-center text-center text-slate-500">
            {t('No data available for the selected categories.')}
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 20, bottom: 8, left: 8 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
              <XAxis
                dataKey="assessmentId"
                type="category"
                allowDuplicatedCategory={false}
                tickFormatter={id => shorten(names.get(id) || '')}
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickMargin={8}
                angle={-25}
                textAnchor="end"
                height={70}
                minTickGap={12}
                padding={{ left: 36, right: 8 }}
              />
              <YAxis
                domain={[0, 100]}
                width={44}
                tick={{ fontSize: 12, fill: '#64748b' }}
                tickFormatter={value => `${value}${isPercentile ? '' : '%'}`}
              />
              {isPercentile && (
                <ReferenceLine
                  y={50}
                  stroke="#94a3b8"
                  strokeDasharray="6 4"
                  label={{
                    value: t('Middle'),
                    position: 'insideBottomRight',
                    fontSize: 11,
                    fill: '#64748b'
                  }}
                />
              )}
              <Tooltip
                filterNull
                content={<GraphTooltip metric={metric} isAdmin={isAdmin} t={t} />}
              />
              <Line
                type="linear"
                dataKey={metric}
                stroke="#2563eb"
                strokeWidth={3}
                connectNulls={false}
                isAnimationActive={false}
                dot={{ r: 4, fill: '#2563eb', strokeWidth: 2, stroke: '#fff' }}
                activeDot={{ r: 6, fill: '#1d4ed8', strokeWidth: 0 }}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
}
