import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ListChecks, UserCheck } from 'lucide-react';

import {
  buildClassChecklist,
  buildStudentChecklist,
  DBQ_NUMBERS,
  ESSAY_NUMBERS,
  getCell,
  getDseYears,
  getQuestionKey,
  UNKNOWN_ESSAY
} from '../../dseChecklist.js';
import { formatAssessmentMark } from '../../assessmentScoring.js';

const STATUS_VIEW = {
  attempted: { symbol: '✓', label: 'Attempted', style: 'bg-emerald-100 text-emerald-800' },
  missing: { symbol: '✗', label: 'Not handed in / absent', style: 'bg-rose-100 text-rose-800' },
  pending: { symbol: '…', label: 'Not marked yet', style: 'bg-slate-200 text-slate-700' }
};

const ESSAY_ROWS = [...ESSAY_NUMBERS, UNKNOWN_ESSAY];

const describeWorks = cell => [...new Set(cell.works)].filter(Boolean).join(', ');

const SELF_STYLE = 'border-2 border-violet-500 bg-white text-violet-700';

const describeCell = (cell, t) => [
  `${t(STATUS_VIEW[cell.status].label)}: ${describeWorks(cell)}`,
  cell.lowScore &&
    `${t('Below half marks, worth reviewing or trying again')} (${formatAssessmentMark(cell.lowScore.mark)} / ${formatAssessmentMark(cell.lowScore.fullMark)})`
].filter(Boolean).join('\n');

function ReviewMark({ t }) {
  return (
    <span className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-[11px] font-extrabold leading-none text-slate-900">
      <span aria-hidden="true">!</span>
      <span className="sr-only">{t('Below half marks, worth reviewing or trying again')}</span>
    </span>
  );
}

// Result from the teacher's records. number is set for essays only.
function RecordedMark({ cell, number, t }) {
  const view = STATUS_VIEW[cell.status];
  const shape = number
    ? 'rounded-md px-1.5 py-0.5 text-xs whitespace-nowrap'
    : 'min-h-8 min-w-8 flex-col justify-center rounded-lg px-1.5 py-0.5';

  return (
    <span
      title={describeCell(cell, t)}
      className={`inline-flex items-center font-bold ${shape} ${view.style}`}
    >
      <span className="inline-flex items-center">
        <span aria-hidden="true">{view.symbol}</span>
        <span className="sr-only">{t(view.label)}</span>
        {number && <span className="ml-1">{number === UNKNOWN_ESSAY ? '?' : `Q${number}`}</span>}
        {cell.lowScore && <ReviewMark t={t} />}
      </span>
      {cell.parts && (
        <span className="text-[11px] leading-tight">{cell.parts.join(' ')}</span>
      )}
    </span>
  );
}

function SelfMark({ number, label }) {
  return (
    <span
      title={label}
      className={`inline-flex items-center justify-center gap-1 whitespace-nowrap font-bold ${SELF_STYLE} ${number
        ? 'rounded-md px-1 py-0.5 text-xs'
        : 'h-8 w-8 rounded-lg'
        }`}
    >
      <UserCheck size={number ? 13 : 17} aria-hidden="true" />
      {number && `Q${number}`}
      <span className="sr-only">{label}</span>
    </span>
  );
}

function SelfCheckButton({ checked, name, number, onClick }) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      aria-label={name}
      title={name}
      onClick={onClick}
      className={`inline-flex h-9 items-center justify-center gap-1 rounded-lg text-xs font-bold transition-colors ${number ? 'w-14' : 'w-9'} ${checked
        ? SELF_STYLE
        : 'border-2 border-dashed border-slate-300 bg-white text-slate-500 hover:border-violet-400'
        }`}
    >
      {checked && <UserCheck size={number ? 14 : 17} aria-hidden="true" />}
      {number && `Q${number}`}
    </button>
  );
}

function ClassCount({ cell, classSize, prefix = '', t }) {
  const pending = cell.count === 0;
  const value = prefix ? cell.count : `${cell.count}/${classSize}`;

  return (
    <span
      title={describeWorks(cell)}
      className={`whitespace-nowrap rounded-md px-1.5 py-0.5 text-xs font-bold ${pending
        ? STATUS_VIEW.pending.style
        : 'bg-blue-100 text-blue-800'
        }`}
    >
      {prefix}
      {pending ? '…' : value}
      {pending && <span className="sr-only"> {t('Assigned, no marks yet')}</span>}
    </span>
  );
}

export default function DseChecklist({
  items,
  archives,
  studentId,
  classStudentIds,
  newestYear,
  isAdmin,
  isDummy,
  disclosedItems,
  selfChecks,
  onToggleSelfCheck,
  selfCheckFailed,
  isImpersonating,
  t
}) {
  const scrollRef = useRef(null);
  const [selfChecking, setSelfChecking] = useState(false);
  const years = useMemo(() => getDseYears(newestYear), [newestYear]);

  const cells = useMemo(() => (
    isAdmin
      ? buildClassChecklist({ items, archives, classStudentIds })
      : buildStudentChecklist({
        items,
        archives,
        studentId,
        classStudentIds,
        treatAsAttempted: isDummy,
        canShowScore: item => disclosedItems.includes(item)
      })
  ), [items, archives, studentId, classStudentIds, isAdmin, isDummy, disclosedItems]);

  // Narrow screens open at the newest papers.
  useEffect(() => {
    const element = scrollRef.current;
    if (element) element.scrollLeft = element.scrollWidth;
  }, [years]);

  const classSize = classStudentIds?.length || 0;
  const hasUnknownEssay = years.some(
    year => getCell(cells, year, 'essay', UNKNOWN_ESSAY)
  );

  const countAttempted = (paper, numbers) =>
    years.reduce((total, year) =>
      total + numbers.filter(number =>
        getCell(cells, year, paper, number)?.status === 'attempted'
      ).length, 0);

  const checkedKeys = new Set(selfChecks);
  const canSelfCheck = !isAdmin && !isImpersonating;
  const isEditing = canSelfCheck && selfChecking;
  const selfLabel = isImpersonating
    ? t('Checked by the student')
    : t('Checked by you');

  // A mark in the records takes over from the student's own check.
  const isOpenQuestion = (year, paper, number) =>
    getCell(cells, year, paper, number)?.status !== 'attempted';

  const isSelfChecked = (year, paper, number) =>
    isOpenQuestion(year, paper, number) &&
    checkedKeys.has(getQuestionKey(year, paper, number));

  const countSelfChecked = years.reduce((total, year) =>
    total +
    DBQ_NUMBERS.filter(number => isSelfChecked(year, 'dbq', number)).length +
    ESSAY_NUMBERS.filter(number => isSelfChecked(year, 'essay', number)).length,
  0);

  const renderSelfCheck = (year, paper, number) => {
    const checked = isSelfChecked(year, paper, number);
    const essayNumber = paper === 'essay' ? number : undefined;

    if (isEditing && isOpenQuestion(year, paper, number)) {
      const question = paper === 'essay' ? `${t('Essay')} Q${number}` : `DBQ Q${number}`;

      return (
        <SelfCheckButton
          checked={checked}
          name={`${year} ${question}: ${selfLabel}`}
          number={essayNumber}
          onClick={() => onToggleSelfCheck(getQuestionKey(year, paper, number))}
        />
      );
    }

    return checked ? <SelfMark number={essayNumber} label={selfLabel} /> : null;
  };

  const renderDbq = (year, number) => {
    const cell = getCell(cells, year, 'dbq', number);

    if (isAdmin) {
      return cell && <ClassCount cell={cell} classSize={classSize} t={t} />;
    }

    return (
      <div className="flex flex-wrap items-center justify-center gap-1">
        {cell && <RecordedMark cell={cell} t={t} />}
        {renderSelfCheck(year, 'dbq', number)}
      </div>
    );
  };

  const renderEssays = year => (
    <div className="flex flex-col items-center gap-1">
      {ESSAY_ROWS.map(number => {
        const cell = getCell(cells, year, 'essay', number);

        if (isAdmin) {
          return cell && (
            <ClassCount
              key={number}
              cell={cell}
              prefix={`${number === UNKNOWN_ESSAY ? '?' : `Q${number}`}: `}
              t={t}
            />
          );
        }

        return (
          <React.Fragment key={number}>
            {cell && <RecordedMark cell={cell} number={number} t={t} />}
            {number !== UNKNOWN_ESSAY && renderSelfCheck(year, 'essay', number)}
          </React.Fragment>
        );
      })}
    </div>
  );

  const rowHeader =
    'sticky left-0 z-10 border-r-2 border-slate-300 bg-slate-50 px-3 py-2 text-left text-sm font-bold text-slate-800 whitespace-nowrap';
  const cellStyle =
    'min-w-[62px] border-r border-slate-100 px-1 py-2 text-center';

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-200 p-4 md:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-800">
            <ListChecks className="text-blue-600" size={20} />
            {t('DSE Checklist')}
          </h2>

          {canSelfCheck && (
            <button
              type="button"
              aria-pressed={isEditing}
              onClick={() => setSelfChecking(!selfChecking)}
              className={`flex min-h-[40px] items-center gap-2 rounded-lg px-3 text-sm font-bold transition-colors ${isEditing
                ? 'bg-violet-700 text-white hover:bg-violet-800'
                : 'border border-violet-300 bg-violet-50 text-violet-800 hover:bg-violet-100'
                }`}
            >
              {isEditing ? <Check size={16} /> : <UserCheck size={16} />}
              {isEditing ? t('Finish self-check') : t('Self-check')}
            </button>
          )}
        </div>

        <p className="mt-1 text-sm text-slate-600">
          {isAdmin
            ? t('Number of students in this class with marks for each DSE question.')
            : t('DSE past paper questions you have done in class work, tests and exams.')}
        </p>

        {!isAdmin && (
          <p className="mt-2 text-sm font-bold text-slate-700">
            {t('DBQs attempted')}: {countAttempted('dbq', DBQ_NUMBERS)} / {years.length * DBQ_NUMBERS.length}
            {' · '}
            {t('Essays attempted')}: {countAttempted('essay', ESSAY_ROWS)}
            {' · '}
            {selfLabel}: {countSelfChecked}
          </p>
        )}

        {isEditing && (
          <p className="mt-3 rounded-lg border border-violet-200 bg-violet-50 p-3 text-sm text-violet-900">
            {t('Tap the questions you have done on your own. Each tap is saved straight away. Tap again to remove it.')}
          </p>
        )}

        {selfCheckFailed && (
          <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            {t('Your last self-check could not be saved. Please try again.')}
          </p>
        )}

        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-700">
          {isAdmin ? (
            <>
              <li>
                <span className="mr-1.5 rounded-md bg-blue-100 px-1.5 py-0.5 font-bold text-blue-800">
                  12/30
                </span>
                {t('Students attempted / class size')}
              </li>
              <li>
                <span className={`mr-1.5 rounded-md px-1.5 py-0.5 font-bold ${STATUS_VIEW.pending.style}`}>…</span>
                {t('Assigned, no marks yet')}
              </li>
            </>
          ) : (
            <>
              {Object.values(STATUS_VIEW).map(view => (
                <li key={view.label}>
                  <span className={`mr-1.5 rounded-md px-1.5 py-0.5 font-bold ${view.style}`}>
                    {view.symbol}
                  </span>
                  {t(view.label)}
                </li>
              ))}
              <li className="flex items-center">
                <span className={`mr-1.5 rounded-md px-1 py-0.5 ${SELF_STYLE}`}>
                  <UserCheck size={13} aria-hidden="true" />
                </span>
                {selfLabel}
              </li>
              <li className="flex items-center">
                <span className={`mr-1.5 inline-flex items-center rounded-md px-1.5 py-0.5 font-bold ${STATUS_VIEW.attempted.style}`}>
                  {STATUS_VIEW.attempted.symbol}
                  <span aria-hidden="true" className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-[11px] font-extrabold leading-none text-slate-900">!</span>
                </span>
                {t('Below half marks, worth reviewing or trying again')}
              </li>
            </>
          )}
          <li>
            <span className="mr-1.5 inline-block h-5 w-6 rounded-md border border-slate-300 align-middle" />
            {t('Not assigned')}
          </li>
        </ul>
      </div>

      <div
        ref={scrollRef}
        tabIndex={0}
        role="region"
        aria-label={t('DSE Checklist')}
        className="relative overflow-x-auto overscroll-x-contain"
      >
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b-2 border-slate-300 bg-slate-50">
              <th scope="col" className={rowHeader}>{t('Question')}</th>
              {years.map(year => (
                <th
                  key={year}
                  scope="col"
                  className="border-r border-slate-100 px-1 py-2 text-center text-sm font-bold text-slate-700"
                >
                  {year}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {DBQ_NUMBERS.map(number => (
              <tr key={number} className="border-b border-slate-200">
                <th scope="row" className={rowHeader}>DBQ Q{number}</th>
                {years.map(year => (
                  <td key={year} className={`${cellStyle} align-middle`}>
                    {renderDbq(year, number)}
                  </td>
                ))}
              </tr>
            ))}

            <tr className="border-t-2 border-slate-300">
              <th scope="row" className={rowHeader}>{t('Essay')}</th>
              {years.map(year => (
                <td key={year} className={`${cellStyle} align-top`}>
                  {renderEssays(year)}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>

      {hasUnknownEssay && (
        <p className="border-t border-slate-200 p-4 text-xs text-slate-600 md:px-6">
          {t('? means the work is linked to the whole essay paper, so the question number is not known.')}
        </p>
      )}
    </section>
  );
}
