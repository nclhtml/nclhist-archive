// Topic ids mirror src/features/knowledge-test/api.js TOPICS so this trial can
// later be evaluated against real knowledge-test attempts.
export const CAMPAIGN_TOPICS = [
  { id: 'japan', theme: 'A', en: 'Japan', zh: '日本', color: '#c0392b' },
  { id: 'china', theme: 'A', en: 'China', zh: '中國', color: '#d4a017' },
  { id: 'hong-kong', theme: 'A', en: 'Hong Kong', zh: '香港', color: '#1f8a70' },
  { id: 'ww1', theme: 'B', en: 'World War I', zh: '第一次世界大戰', color: '#8d6e63' },
  { id: 'ww2', theme: 'B', en: 'World War II', zh: '第二次世界大戰', color: '#556b2f' },
  { id: 'cold-war', theme: 'B', en: 'Cold War', zh: '冷戰', color: '#2e5c8a' },
  { id: 'economic-cooperation', theme: 'B', en: 'International Economic Cooperation', zh: '國際經濟合作', color: '#6a4c93' },
  { id: 'social-cultural-cooperation', theme: 'B', en: 'International Social and Cultural Cooperation', zh: '國際社會及文化合作', color: '#2a7f8a' },
  { id: 'question-type', theme: 'SKILLS', en: 'Question Type Recognition', zh: '題型辨識', color: '#b5651d' }
];

export const THEMES = {
  A: { en: 'Theme A · Asia', zh: '甲部 · 亞洲' },
  B: { en: 'Theme B · World', zh: '乙部 · 世界' },
  SKILLS: { en: 'Skills', zh: '技巧' }
};

export const FEATURES = [
  { id: 'knowledge', to: '/trial-home/briefing', en: 'Knowledge Test', zh: '知識測驗', codeEn: 'Training Drills', codeZh: '訓練演習' },
  { id: 'search', to: '/trial-home/search', en: 'DSE Search', zh: 'DSE 搜尋', codeEn: 'Archive Intelligence', codeZh: '檔案情報' },
  { id: 'games', to: '/trial-home/simulations', en: 'Interactive Games', zh: '互動遊戲', codeEn: 'Field Simulations', codeZh: '實地模擬' },
  { id: 'dashboard', to: '/trial-home/record', en: 'Student Dashboard', zh: '學生儀表板', codeEn: 'Service Record', codeZh: '服役紀錄' },
  { id: 'list', to: '/trial-home/notes', en: 'Saved Lists', zh: '已儲存清單', codeEn: 'Field Notes', codeZh: '戰地筆記' },
  { id: 'trend', to: '/trial-home/intel', en: 'DSE Trend Analysis', zh: 'DSE 趨勢分析', codeEn: 'Intelligence Reports', codeZh: '情報報告' },
  { id: 'honour', to: null, en: 'Achievement Library', zh: '成就圖鑑', codeEn: 'Hall of Honour', codeZh: '榮譽殿堂' }
];

export function featureLabel(id, language) {
  const feature = FEATURES.find(item => item.id === id);
  if (!feature) return id;
  return language === 'zh' ? feature.zh : feature.en;
}

export function topicLabel(id, language) {
  const topic = CAMPAIGN_TOPICS.find(item => item.id === id);
  if (!topic) return id;
  return language === 'zh' ? topic.zh : topic.en;
}

const STRINGS = {
  trialRibbon: { en: 'TRIAL · Superadmin preview', zh: '試行版 · 只限超級管理員預覽' },
  hqTitle: { en: 'Campaign HQ', zh: '戰役總部' },
  greeting: { en: 'Welcome back, {name}', zh: '歡迎回來，{name}' },
  commander: { en: 'Commander', zh: '指揮官' },
  level: { en: 'Lv', zh: '等級' },
  xp: { en: 'XP', zh: '經驗' },
  intel: { en: 'Intel', zh: '情報' },
  weekStreak: { en: '{n}-week streak', zh: '連續 {n} 週' },
  soundOn: { en: 'Sound on', zh: '開啟音效' },
  soundOff: { en: 'Sound off', zh: '關閉音效' },
  weeklyOrders: { en: 'Weekly Orders', zh: '每週命令' },
  weeklyOrdersSub: { en: 'New orders every Monday', zh: '每週一發佈新命令' },
  resetsIn: { en: 'Resets in {time}', zh: '{time}後重置' },
  ordersDone: { en: '{done}/{total} orders', zh: '已完成 {done}/{total}' },
  questRefills: { en: 'Finish one for a new order · {n} left this week', zh: '完成一項即補發新命令 · 本週尚餘 {n} 項' },
  questsExhausted: { en: 'All orders done — new ones arrive on Monday', zh: '全部命令已完成，下週一再發佈' },
  nextGoal: { en: 'Next objective', zh: '下一個目標' },
  toNextRank: { en: '{xp} XP to {rank}', zh: '再取得 {xp} 經驗晉升{rank}' },
  closestMedal: { en: 'Closest medal: {name} ({pct}%)', zh: '最接近的勳章：{name}（{pct}%）' },
  missionDeck: { en: 'Choose your mission', zh: '選擇任務' },
  hallOfHonour: { en: 'Hall of Honour', zh: '榮譽殿堂' },
  medalsCollected: { en: '{n} / {total} medals', zh: '已收集 {n} / {total} 枚勳章' },
  viewAll: { en: 'Open the vault', zh: '進入寶庫' },
  latestMedals: { en: 'Latest decorations', zh: '最新勳章' },
  deploy: { en: 'Deploy', zh: '出發' },
  reward: { en: 'Reward', zh: '獎勵' },
  claimCrate: { en: 'Open supply crate', zh: '打開補給箱' },
  crateLocked: { en: 'Finish 3 orders to unlock the supply crate', zh: '完成 3 項命令以解鎖補給箱' },
  crateOpened: { en: 'Crate opened this week', zh: '本週補給箱已打開' },
  rarity_common: { en: 'Common', zh: '普通' },
  rarity_rare: { en: 'Rare', zh: '稀有' },
  rarity_epic: { en: 'Epic', zh: '史詩' },
  rarity_legendary: { en: 'Legendary', zh: '傳說' },
  crateReward: { en: '{rarity} supplies: +{intel} Intel, +{xp} XP', zh: '{rarity}補給：+{intel} 情報、+{xp} 經驗' },
  hypothesis: {
    en: 'Hypothesis only: completed weekly orders could later count as a daily-marks item in Marks. Not connected to the marking system.',
    zh: '僅為構想：完成每週命令日後或可計入分數系統的平時分。現時並未連接評分系統。'
  },
  simConsole: { en: 'Simulation console (trial only)', zh: '模擬控制台（只限試行）' },
  simTopic: { en: 'Topic', zh: '課題' },
  simAccuracy: { en: 'Accuracy', zh: '準確率' },
  simRun: { en: 'Simulate a drill', zh: '模擬一次測驗' },
  simNextWeek: { en: 'Skip to next week', zh: '跳到下一週' },
  simReset: { en: 'Reset trial data', zh: '重設試行數據' },
  simMixed: { en: 'Mixed-topic drill', zh: '混合課題測驗' },
  close: { en: 'Close', zh: '關閉' },
  back: { en: 'Back to HQ', zh: '返回總部' },
  all: { en: 'All', zh: '全部' },
  earned: { en: 'Earned', zh: '已獲得' },
  locked: { en: 'Locked', zh: '未解鎖' },
  secret: { en: 'Secret medal', zh: '秘密勳章' },
  secretHint: { en: 'Keep exploring to reveal this decoration.', zh: '繼續探索以揭開這枚勳章。' },
  earnedOn: { en: 'Awarded {date}', zh: '於 {date} 頒授' },
  progress: { en: 'Progress', zh: '進度' },
  levelUp: { en: 'Promotion!', zh: '晉升！' },
  levelUpBody: { en: 'You reached level {level} · {rank}', zh: '你已達到等級 {level} · {rank}' },
  medalUnlocked: { en: 'Medal unlocked', zh: '解鎖勳章' },
  orderComplete: { en: 'Order complete', zh: '命令完成' },
  tier_bronze: { en: 'Bronze', zh: '銅' },
  tier_silver: { en: 'Silver', zh: '銀' },
  tier_gold: { en: 'Gold', zh: '金' },
  tier_legendary: { en: 'Legendary', zh: '傳說' },
  accessDenied: { en: 'This trial page is only available to the superadmin.', zh: '此試行頁面只限超級管理員使用。' },
  newBadge: { en: 'NEW', zh: '新任務' },
  roomHintHover: { en: 'Hover over an object to inspect it · click to enter', zh: '將滑鼠移到物件上查看 · 點擊進入' },
  roomHintTouch: { en: 'Tap an object in the room to inspect it', zh: '點選房間內的物件以查看' },
  enter: { en: 'Enter', zh: '進入' },
  openOrders: { en: 'Open orders', zh: '查看命令' },
  showTracker: { en: 'Show weekly orders', zh: '顯示每週命令' },
  hideTracker: { en: 'Hide weekly orders', zh: '隱藏每週命令' },
  urgentOrders: { en: 'Urgent orders', zh: '緊急命令' },
  urgentNote: {
    en: 'Assigned by your teacher. Complete these through their own Deploy button; ordinary drills do not count.',
    zh: '由老師指派。請按相應的「立即出發」完成；一般練習不會計入。'
  },
  urgentStamp: { en: 'URGENT', zh: '緊急' },
  assignedStamp: { en: 'ASSIGNED', zh: '指派' },
  overdueNote: { en: 'Overdue — late work still counts', zh: '已逾期 — 遲交仍會計算' },
  dueIn: { en: 'Due in {time}', zh: '{time}後截止' },
  deployNow: { en: 'Deploy now', zh: '立即出發' },
  urgentCount: { en: '{n} urgent', zh: '{n} 項緊急' },
  exitSite: { en: 'Leave the game and open the website', zh: '離開遊戲並返回網站' },
  portraitUnlocked: { en: 'New portrait unlocked', zh: '解鎖新肖像' },
  shop: { en: 'Quartermaster', zh: '軍需處' },
  prevCategory: { en: 'Previous category', zh: '上一類別' },
  nextCategory: { en: 'Next category', zh: '下一類別' },
  ok: { en: 'Excellent', zh: '好極了' }
};

export function translate(language, key, vars = {}) {
  const entry = STRINGS[key];
  const template = entry ? (entry[language] || entry.en) : key;
  return template.replace(/\{(\w+)\}/g, (_, name) =>
    vars[name] === undefined ? `{${name}}` : String(vars[name])
  );
}
