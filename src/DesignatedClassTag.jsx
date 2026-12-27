import React from 'react';

import { languageName, plainClassName } from './designatedClassLanguage.js';

// Class name with its fixed PDF language, shown wherever a class appears.
export function ClassTag({ className, language }) {
  const tone = language === 'zh'
    ? 'border-rose-200 bg-rose-50 text-rose-800'
    : language === 'en'
      ? 'border-sky-200 bg-sky-50 text-sky-800'
      : 'border-amber-300 bg-amber-100 text-amber-900';

  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-1">
      <span className="min-w-0 break-words">{plainClassName(className)}</span>

      <span
        title={`${plainClassName(className)} uses the ${languageName(language)} version`}
        className={`shrink-0 rounded border px-1 text-[9px] font-bold ${tone}`}
      >
        {language === 'zh' ? '中文' : language === 'en' ? 'EN' : 'No language'}
      </span>
    </span>
  );
}
