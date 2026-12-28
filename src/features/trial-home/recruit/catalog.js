// Recruitment Office catalogue: decorations, small items, event skins and banners.
// Decorations are drawn in CSS (see recruit.css), so they need no image files.

// type: frame | title | background | sticker | hat
export const DECOR = [
  { id: 'frame-bronze', type: 'frame', rare: false, en: 'Bronze Laurel', zh: '銅桂冠' },
  { id: 'frame-gold', type: 'frame', rare: true, en: 'Gold Laurel', zh: '金桂冠' },
  { id: 'frame-holly', type: 'frame', rare: true, event: 'xmas', en: 'Holly Wreath', zh: '冬青花環' },

  { id: 'title-scholar', type: 'title', rare: false, en: 'Front-line Scholar', zh: '前線學者' },
  { id: 'title-iron', type: 'title', rare: true, en: 'The Iron Historian', zh: '鋼鐵史家' },
  { id: 'title-truce', type: 'title', rare: true, event: 'xmas', en: 'Christmas Truce Veteran', zh: '聖誕休戰老兵' },

  { id: 'bg-map', type: 'background', rare: true, en: 'Campaign Map', zh: '戰役地圖' },
  { id: 'bg-snow', type: 'background', rare: true, event: 'xmas', en: 'Silent Night', zh: '平安夜' },

  { id: 'sticker-secret', type: 'sticker', rare: false, en: 'TOP SECRET stamp', zh: '「絕密」印章' },
  { id: 'sticker-victory', type: 'sticker', rare: true, en: 'V for Victory', zh: '勝利 V 字' },
  { id: 'sticker-holly', type: 'sticker', rare: false, event: 'xmas', en: 'Holly sprig', zh: '冬青枝' },

  { id: 'hat-laurel', type: 'hat', rare: true, en: 'Laurel crown (chibis)', zh: '桂冠（Q 版角色）' },
  { id: 'hat-santa', type: 'hat', rare: true, event: 'xmas', en: 'Santa hat (chibis)', zh: '聖誕帽（Q 版角色）' }
];

export const DECOR_BY_ID = Object.fromEntries(DECOR.map(item => [item.id, item]));

export const DECOR_TYPES = [
  { id: 'frame', en: 'Frames', zh: '頭像框' },
  { id: 'title', en: 'Titles', zh: '稱號' },
  { id: 'background', en: 'Backgrounds', zh: '背景' },
  { id: 'sticker', en: 'Stickers', zh: '貼紙' },
  { id: 'hat', en: 'Chibi hats', zh: 'Q 版帽子' }
];

// Small items: each only helps while you are answering questions.
export const ITEMS = [
  { id: 'rations', en: 'Field Rations', zh: '野戰口糧', desc: { en: '+50% XP on your next mission.', zh: '下一次任務經驗 +50%。' } },
  { id: 'report', en: 'Intelligence Report', zh: '情報報告', desc: { en: 'Use during a mission for a hint on one question.', zh: '任務中使用，獲得一題提示。' } },
  { id: 'medkit', en: 'Medical Kit', zh: '急救包', desc: { en: 'Heals one casualty in the field hospital (max 3 per week).', zh: '在野戰醫院治療一名傷兵（每週最多 3 個）。' } }
];

export const ITEMS_BY_ID = Object.fromEntries(ITEMS.map(item => [item.id, item]));

// Event skins: alternate art and chibi for an existing card.
export const SKINS = [
  { id: 'gorbachev-xmas', card: 'gorbachev-5', event: 'xmas', en: 'Christmas Gorbachev', zh: '聖誕戈爾巴喬夫' }
];

export const SKINS_BY_ID = Object.fromEntries(SKINS.map(item => [item.id, item]));

// Banners. On an event banner, half of the 5★ slot goes to the event skin
// and event decorations are twice as likely.
export const BANNERS = [
  {
    id: 'christmas-truce', event: 'xmas', featured: ['gorbachev-5'], skin: 'gorbachev-xmas',
    art: ['gorbachev-xmas'],
    name: { en: 'Christmas Truce 1914', zh: '1914 聖誕休戰' },
    tag: { en: 'Limited event · Christmas Gorbachev', zh: '限定活動・聖誕戈爾巴喬夫' },
    accent: '#1f6f3a'
  },
  {
    id: 'finest-hour', featured: ['churchill-5', 'roosevelt-5'], art: ['churchill-5', 'roosevelt-5'],
    name: { en: 'Their Finest Hour', zh: '最光輝的時刻' },
    tag: { en: 'Rate up · WWII leaders', zh: '機率提升・二戰領袖' },
    accent: '#1b3b8c'
  },
  {
    id: 'great-war', featured: ['wilhelm-5', 'clemenceau-5'], art: ['wilhelm-5', 'clemenceau-5'],
    name: { en: 'The Guns of August', zh: '八月炮火' },
    tag: { en: 'Rate up · WWI leaders', zh: '機率提升・一戰領袖' },
    accent: '#5a3a1a'
  }
];

// Merit (from duplicates) can be spent on decorations and items.
export const MERIT_PRICE = { common: 40, rare: 150, item: 25 };
export const DUPLICATE_MERIT = { card3: 10, card4: 30, card5: 100, skin: 150, decor: 5, decorRare: 20 };

export function prizeName(kind, id, language) {
  const source = kind === 'decor' ? DECOR_BY_ID[id] : kind === 'item' ? ITEMS_BY_ID[id] : kind === 'skin' ? SKINS_BY_ID[id] : null;
  return source ? (language === 'zh' ? source.zh : source.en) : id;
}
