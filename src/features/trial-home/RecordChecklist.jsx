import React, { useMemo, useState } from 'react';
import { Check, UserCheck } from 'lucide-react';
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

const SYMBOL = { attempted: '✓', missing: '✗', pending: '…' };
const LABEL = {
  attempted: 'Attempted',
  missing: 'Not handed in / absent',
  pending: 'Not marked yet'
};

// The classic checklist turned 90°: years down the side, Q1–Q4 (or Q1–Q7)
// across the top, so a whole paper fits one portrait screen.
export default function RecordChecklist({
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
  const [paper, setPaper] = useState('dbq');
  const [selfChecking, setSelfChecking] = useState(false);
  const years = useMemo(() => [...getDseYears(newestYear)].reverse(), [newestYear]);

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

  const hasUnknown = years.some(year => getCell(cells, year, 'essay', UNKNOWN_ESSAY));
  const numbers = paper === 'dbq' ? DBQ_NUMBERS : [...ESSAY_NUMBERS, ...(hasUnknown ? [UNKNOWN_ESSAY] : [])];
  const classSize = classStudentIds?.length || 0;
  const checked = new Set(selfChecks);
  const canSelfCheck = !isAdmin && !isImpersonating;
  const editing = canSelfCheck && selfChecking;
  const selfLabel = isImpersonating ? t('Checked by the student') : t('Checked by you');

  const attemptedIn = p => years.reduce((sum, year) =>
    sum + (p === 'dbq' ? DBQ_NUMBERS : ESSAY_NUMBERS).filter(n => getCell(cells, year, p, n)?.status === 'attempted').length, 0);
  const totalIn = p => years.length * (p === 'dbq' ? DBQ_NUMBERS : ESSAY_NUMBERS).length;

  const renderCell = (year, number) => {
    const cell = getCell(cells, year, paper, number);
    const key = getQuestionKey(year, paper, number);
    const open = cell?.status !== 'attempted';
    const self = open && number !== UNKNOWN_ESSAY && checked.has(key);
    const name = `${year} ${paper === 'dbq' ? 'DBQ' : t('Essay')} Q${number}`;

    if (isAdmin) {
      return (
        <span className={`rc-cell ${cell ? (cell.count ? 'is-class' : 'is-pending') : ''}`} title={name}>
          {cell ? (cell.count ? `${cell.count}/${classSize}` : '…') : ''}
        </span>
      );
    }

    if (editing && open && number !== UNKNOWN_ESSAY) {
      return (
        <button
          type="button"
          className={`rc-cell rc-self-btn ${self ? 'is-self' : ''} ${cell ? `is-${cell.status}` : ''}`}
          aria-pressed={self}
          aria-label={`${name}: ${selfLabel}`}
          onClick={() => onToggleSelfCheck(key)}
        >
          {self ? <UserCheck size={14} /> : cell ? SYMBOL[cell.status] : ''}
        </button>
      );
    }

    const title = cell
      ? [
        `${name} · ${t(LABEL[cell.status])}`,
        ...[...new Set(cell.works)].filter(Boolean),
        cell.lowScore && `${t('Below half marks, worth reviewing or trying again')} (${formatAssessmentMark(cell.lowScore.mark)} / ${formatAssessmentMark(cell.lowScore.fullMark)})`
      ].filter(Boolean).join('\n')
      : self ? `${name} · ${selfLabel}` : name;

    return (
      <span className={`rc-cell ${cell ? `is-${cell.status}` : ''} ${self ? 'is-self' : ''}`} title={title}>
        {cell ? SYMBOL[cell.status] : self ? <UserCheck size={14} /> : ''}
        {cell?.lowScore && <i className="rc-low" aria-label={t('Below half marks, worth reviewing or trying again')}>!</i>}
      </span>
    );
  };

  return (
    <div className="rc">
      <div className="rc-head">
        <div className="th-segment" role="radiogroup">
          {[['dbq', `${t('Paper 1 (DBQ)')}`], ['essay', `${t('Paper 2 (Essay)')}`]].map(([id, label]) => (
            <button type="button" key={id} role="radio" aria-checked={paper === id} className={paper === id ? 'is-active' : ''} onClick={() => setPaper(id)}>
              {label}
            </button>
          ))}
        </div>
        {canSelfCheck && (
          <button type="button" className={`rc-edit ${editing ? 'is-on' : ''}`} aria-pressed={editing} onClick={() => setSelfChecking(!selfChecking)}>
            {editing ? <Check size={14} /> : <UserCheck size={14} />}
            {editing ? t('Finish self-check') : t('Self-check')}
          </button>
        )}
      </div>

      {!isAdmin && (
        <p className="rc-tally">
          <strong>{attemptedIn(paper)}</strong> / {totalIn(paper)} {paper === 'dbq' ? t('DBQs attempted') : t('Essays attempted')}
        </p>
      )}
      {editing && <p className="rc-hint">{t('Tap the questions you have done on your own. Each tap is saved straight away. Tap again to remove it.')}</p>}
      {selfCheckFailed && <p className="rc-hint is-error" role="alert">{t('Your last self-check could not be saved. Please try again.')}</p>}

      <div
        className="rc-grid"
        style={{
          gridTemplateColumns: `44px repeat(${numbers.length}, minmax(0, 1fr))`,
          gridTemplateRows: `auto repeat(${years.length}, minmax(0, 1fr))`
        }}
        role="table"
        aria-label={t('DSE Checklist')}
      >
        <span />
        {numbers.map(number => <span key={number} className="rc-q">{number === UNKNOWN_ESSAY ? '?' : `Q${number}`}</span>)}
        {years.map(year => (
          <React.Fragment key={year}>
            <span className="rc-year">{year}</span>
            {numbers.map(number => <React.Fragment key={number}>{renderCell(year, number)}</React.Fragment>)}
          </React.Fragment>
        ))}
      </div>

      <ul className="rc-legend">
        {isAdmin ? (
          <>
            <li><span className="rc-cell is-class">12/30</span>{t('Students attempted / class size')}</li>
            <li><span className="rc-cell is-pending">…</span>{t('Assigned, no marks yet')}</li>
          </>
        ) : (
          <>
            {Object.keys(SYMBOL).map(status => (
              <li key={status}><span className={`rc-cell is-${status}`}>{SYMBOL[status]}</span>{t(LABEL[status])}</li>
            ))}
            <li><span className="rc-cell is-self"><UserCheck size={11} /></span>{selfLabel}</li>
            <li><span className="rc-cell is-attempted">✓<i className="rc-low">!</i></span>{t('Below half marks, worth reviewing or trying again')}</li>
          </>
        )}
      </ul>
    </div>
  );
}
