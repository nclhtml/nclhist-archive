export function languageName(language) {
  return language === 'zh'
    ? '中文'
    : language === 'en'
      ? 'English'
      : 'Language not set';
}

export function plainClassName(name) {
  return String(name || '').replace(/\u200B/g, '');
}
