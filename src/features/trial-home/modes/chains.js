// Cause & Consequence: build a chain from cards, then label each factor's type.
// Trains "Explain why…" and "To what extent…" reasoning for Paper 2.

export const FACTOR_TYPES = [
  { id: 'political', en: 'Political', zh: '政治' },
  { id: 'economic', en: 'Economic', zh: '經濟' },
  { id: 'social', en: 'Social', zh: '社會' },
  { id: 'military', en: 'Military', zh: '軍事' }
];

export const ROLES = [
  { id: 'cause', en: 'Cause', zh: '原因' },
  { id: 'event', en: 'Event', zh: '事件' },
  { id: 'consequence', en: 'Consequence', zh: '影響' }
];

// Each chain: three cards in order, each with a factor type, plus distractors.
export const CHAINS = [
  {
    id: 'versailles-hitler',
    topic: 'ww2',
    title: { en: 'From Versailles to Hitler', zh: '由凡爾賽到希特拉' },
    cards: [
      { text: { en: 'Treaty of Versailles (1919) blames Germany and imposes heavy reparations', zh: '《凡爾賽和約》（1919）歸咎德國並要求巨額賠款' }, type: 'political', alt: ['economic'] },
      { text: { en: 'Great Depression (1929) causes mass unemployment in Germany', zh: '經濟大衰退（1929）令德國大量失業' }, type: 'economic' },
      { text: { en: 'Hitler is appointed Chancellor (1933)', zh: '希特拉獲任命為總理（1933）' }, type: 'political' }
    ],
    distractors: [
      { en: 'The Marshall Plan rebuilds Western Europe', zh: '馬歇爾計劃重建西歐' },
      { en: 'Japan defeats Russia at Tsushima', zh: '日本在對馬海峽擊敗俄國' }
    ]
  },
  {
    id: 'perry-meiji',
    topic: 'japan',
    title: { en: 'Opening and modernising Japan', zh: '日本開國與近代化' },
    cards: [
      { text: { en: 'Commodore Perry’s warships force Japan to open its ports (1853–54)', zh: '培理的軍艦迫使日本開港（1853–54）' }, type: 'military', alt: ['political'] },
      { text: { en: 'The Meiji Restoration launches Western-style reforms (1868)', zh: '明治維新推行西化改革（1868）' }, type: 'political' },
      { text: { en: 'Japan defeats Russia in the Russo-Japanese War (1905)', zh: '日本在日俄戰爭中擊敗俄國（1905）' }, type: 'military' }
    ],
    distractors: [
      { en: 'The Xinhai Revolution overthrows the Qing', zh: '辛亥革命推翻清朝' },
      { en: 'The Berlin Wall is built', zh: '柏林圍牆建成' }
    ]
  },
  {
    id: 'cuba-hotline',
    topic: 'cold-war',
    title: { en: 'Thirteen days in 1962', zh: '1962 年的十三天' },
    cards: [
      { text: { en: 'The USSR secretly places nuclear missiles in Cuba (1962)', zh: '蘇聯秘密在古巴部署核導彈（1962）' }, type: 'military' },
      { text: { en: 'The USA blockades Cuba; the world nears nuclear war', zh: '美國封鎖古巴；世界瀕臨核戰' }, type: 'military' },
      { text: { en: 'A Washington–Moscow hotline is set up (1963)', zh: '華盛頓與莫斯科設立熱線（1963）' }, type: 'political' }
    ],
    distractors: [
      { en: 'The Treaty of Versailles is signed', zh: '《凡爾賽和約》簽訂' },
      { en: 'Hong Kong’s population rises sharply', zh: '香港人口急升' }
    ]
  },
  {
    id: 'qing-republic',
    topic: 'china',
    title: { en: 'The fall of the Qing', zh: '清朝覆亡' },
    cards: [
      { text: { en: 'Defeats by foreign powers and failed reforms weaken the Qing', zh: '屢敗於列強及改革失敗令清朝衰弱' }, type: 'political', alt: ['military'] },
      { text: { en: 'The Wuchang Uprising starts the Xinhai Revolution (1911)', zh: '武昌起義揭開辛亥革命序幕（1911）' }, type: 'military', alt: ['political'] },
      { text: { en: 'The Republic of China is founded and the last emperor abdicates (1912)', zh: '中華民國成立，末代皇帝退位（1912）' }, type: 'political' }
    ],
    distractors: [
      { en: 'Commodore Perry arrives in Japan', zh: '培理抵達日本' },
      { en: 'The UN is founded', zh: '聯合國成立' }
    ]
  },
  {
    id: 'refugees-industry',
    topic: 'hong-kong',
    title: { en: 'Hong Kong’s industrial take-off', zh: '香港工業起飛' },
    cards: [
      { text: { en: 'Communist victory in the Chinese Civil War (1949)', zh: '共產黨在國共內戰中勝出（1949）' }, type: 'political' },
      { text: { en: 'Refugees, capital and entrepreneurs flood into Hong Kong', zh: '難民、資金和企業家大量湧入香港' }, type: 'social', alt: ['economic'] },
      { text: { en: 'Light manufacturing industries boom in the 1950s–60s', zh: '1950–60 年代輕工業蓬勃發展' }, type: 'economic' }
    ],
    distractors: [
      { en: 'The Meiji Restoration begins', zh: '明治維新開始' },
      { en: 'The Cuban Missile Crisis', zh: '古巴導彈危機' }
    ]
  },
  {
    id: 'sarajevo-war',
    topic: 'ww1',
    title: { en: 'How a shot became a world war', zh: '一槍如何演變成世界大戰' },
    cards: [
      { text: { en: 'Archduke Franz Ferdinand is assassinated in Sarajevo (June 1914)', zh: '斐迪南大公在薩拉熱窩遇刺（1914 年 6 月）' }, type: 'political' },
      { text: { en: 'Austria-Hungary declares war on Serbia; alliances draw in the Great Powers', zh: '奧匈帝國向塞爾維亞宣戰；同盟體系把列強捲入' }, type: 'military', alt: ['political'] },
      { text: { en: 'The First World War breaks out across Europe (August 1914)', zh: '第一次世界大戰在歐洲全面爆發（1914 年 8 月）' }, type: 'military' }
    ],
    distractors: [
      { en: 'The Great Depression begins', zh: '經濟大衰退開始' },
      { en: 'Sun Yat-sen studies medicine in Hong Kong', zh: '孫中山在香港學醫' }
    ]
  },
  {
    id: 'ruin-recovery',
    topic: 'economic-cooperation',
    title: { en: 'Rebuilding Western Europe', zh: '重建西歐' },
    cards: [
      { text: { en: 'Western Europe is devastated and short of food and fuel after 1945', zh: '1945 年後西歐滿目瘡痍，糧食燃料短缺' }, type: 'economic' },
      { text: { en: 'The USA provides Marshall Plan aid through the OEEC (1948)', zh: '美國透過歐洲經濟合作組織提供馬歇爾計劃援助（1948）' }, type: 'economic' },
      { text: { en: 'Rapid recovery and closer economic cooperation in Western Europe', zh: '西歐迅速復甦，經濟合作更緊密' }, type: 'economic' }
    ],
    distractors: [
      { en: 'Japan opens its ports', zh: '日本開港' },
      { en: 'The Wuchang Uprising', zh: '武昌起義' }
    ]
  }
];
