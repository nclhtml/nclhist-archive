export const TOPIC_LABEL = {
  china: ['China', '中國'], 'hong-kong': ['Hong Kong', '香港'], japan: ['Japan', '日本'],
  ww1: ['WWI', '一戰'], ww2: ['WWII', '二戰'], 'cold-war': ['Cold War', '冷戰'],
  'economic-cooperation': ['Econ. Coop.', '經濟合作'], 'social-cultural-cooperation': ['Soc. Coop.', '社會合作']
};

export const pickName = (value, language) => (language === 'zh' ? value.zh : value.en);

const BONUS_TEXT = {
  xpPct: [v => `+${v}% XP`, v => `經驗 +${v}%`],
  intelPct: [v => `+${v}% Intel`, v => `情報 +${v}%`],
  strike: [v => `${v}% cross-out chance`, v => `刪選項機會 ${v}%`],
  strikeAfterMiss: [v => `${v}% cross-out after a miss`, v => `答錯後刪選項 ${v}%`],
  comboGuard: [v => `${v}× combo save`, v => `連擊保護 ×${v}`],
  comboXp: [v => `+${v} XP per combo answer`, v => `連擊每題經驗 +${v}`],
  streakXp: [v => `+${v} XP every 5 in a row`, v => `每連對 5 題經驗 +${v}`],
  dropPct: [v => `+${v}% letter find chance`, v => `尋獲招募信 +${v}%`]
};

export function bonusLines(effects, language) {
  return Object.entries(BONUS_TEXT)
    .map(([key, text]) => [Math.round(effects[key] || 0), text[language === 'zh' ? 1 : 0]])
    .filter(([value]) => value > 0)
    .map(([value, format]) => format(value));
}

export function effectLine(kind, value, language) {
  const text = BONUS_TEXT[kind];
  return text ? text[language === 'zh' ? 1 : 0](Math.round(value)) : '';
}
