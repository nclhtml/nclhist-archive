// Hotspot positions are percentages of each painted scene, measured from the
// generated artwork. `r` is the spotlight radius as a % of scene width.
// `side` places the label relative to the marker.

export const ROOM_OBJECTS = {
  knowledge: {
    en: 'Briefing board',
    zh: '簡報黑板',
    descEn: 'Pick a topic or a mixed operation and run 20-question missions.',
    descZh: '選擇課題或混合行動，進行 20 題任務。'
  },
  search: {
    en: 'Archive cabinets',
    zh: '檔案櫃',
    descEn: 'Search DSE past papers, sources and marking schemes.',
    descZh: '搜尋 DSE 歷屆試題、資料及評分準則。'
  },
  games: {
    en: 'Strategy table',
    zh: '戰略沙盤',
    descEn: 'Play interactive history simulations and exercises.',
    descZh: '進行互動歷史模擬遊戲及練習。'
  },
  dashboard: {
    en: 'Officer’s desk',
    zh: '軍官書桌',
    descEn: 'Open your service record: marks, progress and checklists.',
    descZh: '翻開你的服役紀錄：分數、進度及清單。'
  },
  list: {
    en: 'Evidence board',
    zh: '證據板',
    descEn: 'Your saved questions and lists, pinned for revision.',
    descZh: '你已儲存的題目及清單，方便溫習。'
  },
  trend: {
    en: 'Radar console',
    zh: '雷達控制台',
    descEn: 'Track which DSE topics appear year after year.',
    descZh: '追蹤 DSE 各課題歷年出題趨勢。'
  },
  honour: {
    en: 'Medal cabinet',
    zh: '勳章陳列櫃',
    descEn: 'Browse the Hall of Honour and collect 200 historic medals.',
    descZh: '瀏覽榮譽殿堂，收集 200 枚歷史勳章。'
  },
  orders: {
    en: 'Red telephone',
    zh: '紅色電話',
    descEn: 'HQ is on the line with this week’s orders and any urgent orders from your teacher.',
    descZh: '總部來電，傳達本週命令及老師的緊急命令。'
  }
};

export const SCENES = {
  wide: {
    src: 'war-room-wide.webp',
    aspect: 1.5,
    hotspots: {
      knowledge: { x: 39, y: 27, r: 17, side: 'below' },
      list: { x: 66, y: 27, r: 11, side: 'below' },
      search: { x: 11, y: 38, r: 11, side: 'right' },
      trend: { x: 85.8, y: 34.7, r: 7, side: 'below' },
      honour: { x: 95, y: 52, r: 7, side: 'left' },
      games: { x: 50, y: 52, r: 20, side: 'below' },
      orders: { x: 60.5, y: 64, r: 7, side: 'right' },
      dashboard: { x: 13, y: 76, r: 12, side: 'right' }
    },
    radar: { x: 85.8, y: 34.7, r: 3.9 },
    lamps: [
      { x: 45.5, y: 6, r: 10 },
      { x: 28.5, y: 10, r: 7 },
      { x: 62, y: 10, r: 7 },
      { x: 6, y: 54, r: 8, color: 'rgba(120, 255, 140, 0.35)' }
    ]
  },
  tall: {
    src: 'war-room-tall.webp',
    aspect: 1024 / 1536,
    hotspots: {
      knowledge: { x: 33.7, y: 15.5, r: 18, side: 'below' },
      list: { x: 64.5, y: 14.5, r: 15, side: 'below' },
      search: { x: 8, y: 33, r: 10, side: 'right' },
      trend: { x: 93, y: 24, r: 9, side: 'below-left' },
      games: { x: 46, y: 39, r: 24, side: 'below' },
      orders: { x: 38, y: 53, r: 10, side: 'right' },
      honour: { x: 92, y: 65, r: 10, side: 'left' },
      dashboard: { x: 20, y: 77, r: 18, side: 'right' }
    },
    radar: { x: 94.2, y: 23.8, r: 6.4 },
    lamps: [
      { x: 44, y: 7.5, r: 16 },
      { x: 61.5, y: 7.5, r: 10 },
      { x: 88, y: 11, r: 8 },
      { x: 9, y: 57, r: 14, color: 'rgba(120, 255, 140, 0.3)' }
    ]
  }
};

export const HOTSPOT_ORDER = ['knowledge', 'orders', 'search', 'games', 'dashboard', 'list', 'trend', 'honour'];

// Painted scene keeps its aspect ratio; it covers the viewport but never crops
// more than ~15% so edge hotspots stay visible.
export function fitScene(width, height, aspect, maxCrop = 1.15) {
  if (!width || !height) return { width: 0, height: 0 };
  const contain = Math.min(width, height * aspect);
  const cover = Math.max(width, height * aspect);
  const sceneWidth = Math.min(cover, contain * maxCrop);
  return { width: sceneWidth, height: sceneWidth / aspect };
}
