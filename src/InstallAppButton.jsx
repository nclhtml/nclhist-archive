import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Share, SquarePlus, X } from 'lucide-react';
import useInstallPrompt from './useInstallPrompt.js';

const TEXT = {
  install: ['Install app', '安裝應用程式'],
  iosTitle: ['Add to Home Screen', '加入主畫面'],
  iosStep1: ['Tap the Share button in Safari’s toolbar.', '按 Safari 工具列的「分享」按鈕。'],
  iosStep2: ['Choose “Add to Home Screen”, then tap Add.', '選擇「加入主畫面」，再按「加入」。'],
  iosNote: ['Apple only allows installing from Safari’s Share menu, so this cannot be done with one button on iPhone.', 'Apple 只容許經 Safari 的分享選單安裝，所以 iPhone 無法一鍵完成。'],
  iosSafari: ['If you are not in Safari, open this page in Safari first.', '如你並非使用 Safari，請先用 Safari 開啟此頁。'],
  close: ['Close', '關閉']
};

// Shows nothing once installed or when the browser cannot install the site.
export default function InstallAppButton({ language = 'en', className = '', compact = false }) {
  const { installed, canPrompt, ios, install } = useInstallPrompt();
  const [guide, setGuide] = useState(false);
  const t = key => TEXT[key][language === 'zh' ? 1 : 0];

  if (installed || (!canPrompt && !ios)) return null;

  return (
    <>
      <button
        type="button"
        className={className}
        onClick={() => (canPrompt ? install() : setGuide(true))}
        title={t('install')}
        aria-label={t('install')}
      >
        <Download size={16} />
        {!compact && <span>{t('install')}</span>}
      </button>

      {guide && createPortal(
        <div className="install-guide" role="dialog" aria-modal="true" aria-label={t('iosTitle')} onClick={() => setGuide(false)}>
          <div className="install-guide-card" onClick={event => event.stopPropagation()}>
            <button type="button" className="install-guide-close" onClick={() => setGuide(false)} aria-label={t('close')}>
              <X size={18} />
            </button>
            <img src="/icons/icon-192.png" alt="" width="64" height="64" />
            <h2>{t('iosTitle')}</h2>
            <ol>
              <li><span className="install-guide-icon"><Share size={18} /></span>{t('iosStep1')}</li>
              <li><span className="install-guide-icon"><SquarePlus size={18} /></span>{t('iosStep2')}</li>
            </ol>
            <p>{t('iosSafari')}</p>
            <p>{t('iosNote')}</p>
          </div>
          <div className="install-guide-arrow" aria-hidden="true">⬇</div>
        </div>,
        document.body
      )}
    </>
  );
}
