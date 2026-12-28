import React from 'react';
import { createPortal } from 'react-dom';
import { Download, Eye, Lock, X } from 'lucide-react';
import { FitGrid } from './gameControls.jsx';
import LoadingBar from './LoadingBar.jsx';

const TEXT = {
  p1: ['Paper 1 · DBQ', '卷一 · 資料題'],
  p2: ['Paper 2 · Essay', '卷二 · 論述題'],
  view: ['View', '檢視'],
  download: ['Download', '下載'],
  locked: ['Not available', '暫不提供'],
  none: ['No DSE papers are available to this account.', '此帳戶暫時沒有可用的 DSE 試卷。'],
  loading: ['Unpacking the files…', '正在打開檔案…'],
  retry: ['Retry', '重試'],
  signIn: ['Sign in to download papers.', '請先登入以下載試卷。'],
  close: ['Close', '關閉']
};

const PAPERS = [['Paper 1 (DBQ)', 'p1'], ['Paper 2 (Essay)', 'p2']];

// DSE past papers as manila folders: each year holds Paper 1 and Paper 2,
// each with View and Download of the combined paper.
export default function PaperDesk({ data, language, sfx }) {
  const t = key => TEXT[key][language === 'zh' ? 1 : 0];

  if (data.status === 'loading') return <LoadingBar label={t('loading')} />;
  if (data.status === 'signedOut') return <p className="br-empty">{t('signIn')}</p>;
  if (data.status === 'error') {
    return (
      <div className="br-empty">
        <p>{data.error}</p>
        <button type="button" className="br-btn" onClick={data.retry}>{t('retry')}</button>
      </div>
    );
  }

  return (
    <>
      <FitGrid
        items={data.hasAccess ? data.years : []}
        resetKey="papers"
        language={language}
        options={{ minWidth: 160, rowHeight: 196, gap: 14, maxCols: 4 }}
        empty={<p className="br-empty">{t('none')}</p>}
        renderItem={year => (
          <div key={year} className="fn-folder pd-year">
            <span className="br-folder-tab">DSE</span>
            <strong>{year}</strong>
            {PAPERS.map(([paperType, key]) => {
              const available = data.availability(year, paperType);
              const working = data.progress?.year === year && data.progress?.paperType === paperType;
              return (
                <div key={paperType} className="pd-paper">
                  <span className="pd-paper-name">{t(key)}</span>
                  {available.ready ? (
                    <span className="pd-actions">
                      <button
                        type="button"
                        disabled={data.busy}
                        onClick={() => { sfx('open'); data.run(year, paperType, 'view'); }}
                        aria-label={`${year} ${t(key)} ${t('view')}`}
                      >
                        <Eye size={15} /> <span>{t('view')}</span>
                      </button>
                      <button
                        type="button"
                        disabled={data.busy}
                        onClick={() => { sfx('tap'); data.run(year, paperType, 'download'); }}
                        aria-label={`${year} ${t(key)} ${t('download')}`}
                      >
                        <Download size={15} /> <span>{t('download')}</span>
                      </button>
                    </span>
                  ) : (
                    <span className="pd-locked" title={available.reason}><Lock size={12} /> {t('locked')}</span>
                  )}
                  {working && (
                    <span className="pd-progress" role="status">
                      <i style={{ width: `${data.progress.percent}%` }} />
                      <em>{data.progress.text}</em>
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      />

      {data.preview && createPortal(
        <div className="pd-preview" role="dialog" aria-modal="true">
          <button type="button" className="pd-preview-close" onClick={data.closePreview} aria-label={t('close')}>
            <X size={20} />
          </button>
          <div className="pd-preview-body">{data.preview}</div>
        </div>,
        document.body
      )}
    </>
  );
}
