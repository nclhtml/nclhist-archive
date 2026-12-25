import { CAMPAIGN_TOPICS, FEATURES, THEMES, featureLabel, topicLabel } from './i18n.js';

// Trial catalogue. Every medal is a rule over a stats object so it can later be
// evaluated against real knowledge-test attempts instead of mock data.

const TOPIC_MOTIF = {
  japan: 'sun',
  china: 'mountain',
  'hong-kong': 'anchor',
  ww1: 'shield',
  ww2: 'plane',
  'cold-war': 'rocket',
  cooperation: 'handshake',
  'question-type': 'puzzle'
};

const PALETTE = {
  veteran: ['#3b4a2a', '#d9b44a', '#3b4a2a'],
  orders: ['#7a1f1f', '#f4e4bc', '#7a1f1f'],
  theatres: ['#1d3557', '#e9c46a', '#1d3557'],
  explorer: ['#2a6f6f', '#f1faee', '#2a6f6f'],
  legendary: ['#4a148c', '#ffd54f', '#4a148c']
};

export const CATEGORIES = [
  { id: 'mastery', en: 'Topic Mastery', zh: '課題精通' },
  { id: 'marksman', en: 'Marksmanship', zh: '神射手' },
  { id: 'veteran', en: 'Campaign Veteran', zh: '戰役老兵' },
  { id: 'orders', en: 'Weekly Orders', zh: '每週命令' },
  { id: 'theatres', en: 'Theatres of War', zh: '戰區' },
  { id: 'explorer', en: 'Explorer', zh: '探索者' },
  { id: 'feats', en: 'Historic Feats', zh: '歷史壯舉' },
  { id: 'legendary', en: 'Legendary', zh: '傳奇挑戰' }
];

export const TIERS = ['bronze', 'silver', 'gold', 'legendary'];

const topicRibbon = id => {
  const color = CAMPAIGN_TOPICS.find(topic => topic.id === id)?.color || '#555';
  return [color, '#f4e4bc', color];
};

const named = (en, zh) => ({ en, zh });

function masteryMedals() {
  const steps = [
    [1, 'bronze', 'Recruit', '新兵'],
    [5, 'bronze', 'Field Agent', '前線探員'],
    [10, 'silver', 'Specialist', '專家'],
    [25, 'silver', 'Veteran', '老兵'],
    [50, 'gold', 'Commander', '指揮官'],
    [100, 'legendary', 'Legend', '傳奇']
  ];

  return CAMPAIGN_TOPICS.flatMap(topic =>
    steps.map(([n, tier, en, zh]) => ({
      id: `mastery-${topic.id}-${n}`,
      category: 'mastery',
      tier,
      motif: TOPIC_MOTIF[topic.id],
      ribbon: topicRibbon(topic.id),
      name: named(`${topic.en} ${en}`, `${topic.zh}${zh}`),
      rule: { kind: 'topicDrills', topic: topic.id, n }
    }))
  );
}

function marksmanMedals() {
  return CAMPAIGN_TOPICS.flatMap(topic => [
    {
      id: `marksman-${topic.id}-70`,
      tier: 'bronze',
      name: named(`${topic.en} Sharpshooter`, `${topic.zh}射擊手`),
      rule: { kind: 'topicAccuracy', topic: topic.id, pct: 70 }
    },
    {
      id: `marksman-${topic.id}-85`,
      tier: 'silver',
      name: named(`${topic.en} Marksman`, `${topic.zh}神射手`),
      rule: { kind: 'topicAccuracy', topic: topic.id, pct: 85 }
    },
    {
      id: `marksman-${topic.id}-100`,
      tier: 'gold',
      name: named(`${topic.en} Bullseye`, `${topic.zh}正中紅心`),
      rule: { kind: 'topicAccuracy', topic: topic.id, pct: 100 }
    },
    {
      id: `marksman-${topic.id}-perfect5`,
      tier: 'legendary',
      name: named(`${topic.en} Sniper Elite`, `${topic.zh}狙擊精英`),
      rule: { kind: 'topicPerfect', topic: topic.id, n: 5 }
    }
  ].map(medal => ({
    ...medal,
    category: 'marksman',
    motif: 'crosshair',
    ribbon: topicRibbon(topic.id)
  })));
}

function ladder(category, key, motif, steps) {
  return steps.map(([n, tier, en, zh]) => ({
    id: `${category}-${key}-${n}`,
    category,
    tier,
    motif,
    ribbon: PALETTE[category],
    name: named(en, zh),
    rule: { kind: 'stat', key, n }
  }));
}

function veteranMedals() {
  return [
    ...ladder('veteran', 'totalDrills', 'swords', [
      [10, 'bronze', 'Boots on the Ground', '踏上戰場'],
      [25, 'bronze', 'Seasoned Campaigner', '久經沙場'],
      [50, 'silver', 'Battle-Hardened', '身經百戰'],
      [100, 'silver', 'Centurion', '百夫長'],
      [250, 'gold', 'Iron Division', '鋼鐵師團'],
      [500, 'gold', 'Grand Army', '大軍團'],
      [1000, 'legendary', 'Thousand-Drill Legion', '千測軍團']
    ]),
    ...ladder('veteran', 'questions', 'scroll', [
      [100, 'bronze', 'Hundred Answers', '百題之始'],
      [250, 'bronze', 'Quartermaster of Facts', '史實軍需官'],
      [500, 'silver', 'Five Hundred Answers', '五百答'],
      [1000, 'silver', 'Thousand Answers', '千題斬'],
      [2500, 'gold', 'Scholar-General', '儒將'],
      [5000, 'gold', 'Living Archive', '活檔案'],
      [10000, 'legendary', 'Ten-Thousand Answers', '萬題宗師']
    ]),
    ...ladder('veteran', 'level', 'star', [
      [5, 'bronze', 'Promoted', '首次晉升'],
      [10, 'bronze', 'Rising Officer', '新晉軍官'],
      [20, 'silver', 'Staff Officer', '參謀軍官'],
      [30, 'silver', 'High Command', '最高司令部'],
      [40, 'gold', 'General Staff', '總參謀部'],
      [50, 'legendary', "Marshal's Baton", '元帥權杖']
    ])
  ];
}

function ordersMedals() {
  return [
    ...ladder('orders', 'ordersCompleted', 'scroll', [
      [1, 'bronze', 'First Orders', '第一道命令'],
      [5, 'bronze', 'Reliable Soldier', '可靠士兵'],
      [10, 'silver', 'Dependable', '值得信賴'],
      [25, 'silver', 'Order of Merit', '功績勳章'],
      [50, 'gold', 'Distinguished Service', '傑出服役'],
      [100, 'legendary', 'Hundred Orders', '百令必達']
    ]),
    ...ladder('orders', 'perfectWeeks', 'medal', [
      [1, 'bronze', 'Clean Sweep', '全數完成'],
      [3, 'silver', 'Triple Sweep', '三週全勝'],
      [5, 'silver', 'Five-Star Week', '五星之週'],
      [10, 'gold', 'Decorated Campaign', '戰功彪炳'],
      [20, 'legendary', 'Season of Glory', '榮耀季度']
    ]),
    ...ladder('orders', 'weeklyStreak', 'flame', [
      [2, 'bronze', 'Back-to-Back', '連戰連捷'],
      [4, 'bronze', 'Month of Duty', '一月執勤'],
      [8, 'silver', 'Two-Month Tour', '兩月巡防'],
      [12, 'silver', 'Full Term', '整個學期'],
      [20, 'gold', 'Long Service', '長期服役'],
      [30, 'legendary', 'Unbroken Line of Duty', '從未缺勤']
    ])
  ];
}

function theatreMedals() {
  const themeSteps = [
    [1, 'bronze', 'Scout', '偵察兵'],
    [5, 'silver', 'Ranger', '遊騎兵'],
    [10, 'gold', 'Expert', '專家'],
    [25, 'legendary', 'Master', '大師']
  ];
  const theatre = (theme, en, zh) => themeSteps.map(([n, tier, rankEn, rankZh]) => ({
    id: `theatres-${theme}-${n}`,
    category: 'theatres',
    tier,
    motif: 'globe',
    ribbon: PALETTE.theatres,
    name: named(`${en} ${rankEn}`, `${zh}${rankZh}`),
    rule: { kind: 'allTopics', theme, n }
  }));

  const world = [
    [1, 'bronze', 'World Tour', '環球之旅'],
    [5, 'silver', 'Well-Travelled', '見多識廣'],
    [10, 'silver', 'Global Strategist', '全球戰略家'],
    [25, 'gold', 'Every Front', '每一條戰線'],
    [50, 'legendary', 'Supreme Allied Commander', '盟軍最高統帥']
  ].map(([n, tier, en, zh]) => ({
    id: `theatres-all-${n}`,
    category: 'theatres',
    tier,
    motif: 'globe',
    ribbon: PALETTE.theatres,
    name: named(en, zh),
    rule: { kind: 'allTopics', n }
  }));

  return [
    ...theatre('A', 'Asian Theatre', '亞洲戰區'),
    ...theatre('B', 'World Theatre', '世界戰區'),
    ...world
  ];
}

function explorerMedals() {
  const visitNames = {
    knowledge: ['Drill Sergeant', '操練教官'],
    search: ['Archive Explorer', '檔案探險家'],
    games: ['Field Simulator', '實地模擬員'],
    dashboard: ['Self-Assessed', '自我檢閱'],
    list: ['Note Taker', '筆記官'],
    trend: ['Trend Watcher', '趨勢觀察員'],
    honour: ['Hall Visitor', '殿堂訪客']
  };

  const visits = FEATURES.map(feature => ({
    id: `explorer-visit-${feature.id}`,
    category: 'explorer',
    tier: 'bronze',
    motif: 'compass',
    ribbon: PALETTE.explorer,
    name: named(...visitNames[feature.id]),
    rule: { kind: 'visit', feature: feature.id }
  }));

  return [
    ...visits,
    {
      id: 'explorer-visit-all',
      category: 'explorer',
      tier: 'silver',
      motif: 'compass',
      ribbon: PALETTE.explorer,
      name: named('Grand Tour of HQ', '總部巡禮'),
      rule: { kind: 'visitAll' }
    },
    ...ladder('explorer', 'cratesOpened', 'package', [
      [1, 'bronze', 'Supply Run', '補給行動'],
      [10, 'silver', 'Quartermaster', '軍需官'],
      [25, 'gold', 'Logistics Chief', '後勤主管'],
      [50, 'legendary', 'Arsenal of Democracy', '民主兵工廠']
    ]),
    ...ladder('explorer', 'intelEarned', 'gem', [
      [100, 'bronze', 'Informant', '線人'],
      [500, 'silver', 'Intelligence Officer', '情報官'],
      [1000, 'gold', 'Spymaster', '間諜首領'],
      [5000, 'legendary', 'Station Chief', '情報站長']
    ])
  ];
}

const drills = (topic, n) => ({ kind: 'topicDrills', topic, n });
const acc = (topic, pct) => ({ kind: 'topicAccuracy', topic, pct });
const perfect = (topic, n) => ({ kind: 'topicPerfect', topic, n });
const all = (...rules) => ({ kind: 'all', rules });

const FEATS = [
  ['black-ships', 'japan', 'bronze', drills('japan', 3), 'Black Ships Arrive', '黑船來航', 'Perry’s ships forced Japan’s doors open in 1853.', '1853 年培理艦隊叩開日本國門。'],
  ['meiji', 'japan', 'silver', all(drills('japan', 8), acc('japan', 85)), 'Meiji Reformer', '明治維新者', 'Rich country, strong army.', '富國強兵。'],
  ['taisho', 'japan', 'silver', drills('japan', 15), 'Taishō Democrat', '大正民主', 'A brief spring of party politics.', '政黨政治的短暫春天。'],
  ['economic-miracle', 'japan', 'gold', all(drills('japan', 30), acc('japan', 90)), 'Economic Miracle', '經濟奇蹟', 'From ruins to the world’s second-largest economy.', '由廢墟躍升為世界第二大經濟體。'],
  ['hundred-days', 'china', 'bronze', drills('china', 3), 'Hundred Days’ Reform', '百日維新', '1898: a hundred days to remake an empire.', '1898 年，用一百日改造帝國。'],
  ['xinhai', 'china', 'silver', drills('china', 11), 'Revolution of 1911', '辛亥革命', 'Two thousand years of imperial rule ends.', '終結二千年帝制。'],
  ['may-fourth', 'china', 'silver', all(drills('china', 4), perfect('china', 1)), 'May Fourth Spirit', '五四精神', 'Science and democracy, 1919.', '1919 年，德先生與賽先生。'],
  ['long-march', 'china', 'gold', drills('china', 40), 'The Long March', '長征', 'Twelve thousand kilometres of endurance.', '一萬二千公里的堅持。'],
  ['reform-opening', 'china', 'gold', all(drills('china', 30), acc('china', 90)), 'Reform and Opening-up', '改革開放', '1978: crossing the river by feeling the stones.', '1978 年，摸著石頭過河。'],
  ['pearl-orient', 'hong-kong', 'bronze', drills('hong-kong', 5), 'Pearl of the Orient', '東方之珠', 'A barren rock becomes a great harbour.', '荒島蛻變成繁華海港。'],
  ['lion-rock', 'hong-kong', 'silver', all(drills('hong-kong', 15), acc('hong-kong', 80)), 'Lion Rock Spirit', '獅子山精神', 'Hard work under one sky.', '同舟共濟，拼搏向前。'],
  ['handover', 'hong-kong', 'gold', perfect('hong-kong', 3), 'Return of 1997', '九七回歸', '1 July 1997, a new chapter.', '1997 年 7 月 1 日，翻開新一頁。'],
  ['world-city', 'hong-kong', 'gold', drills('hong-kong', 40), 'Asia’s World City', '亞洲國際都會', 'Where East meets West.', '中西交匯之地。'],
  ['sarajevo', 'ww1', 'bronze', drills('ww1', 2), 'Shot at Sarajevo', '薩拉熱窩槍聲', 'The spark of 28 June 1914.', '1914 年 6 月 28 日的火花。'],
  ['christmas-truce', 'ww1', 'silver', perfect('ww1', 1), 'Christmas Truce', '聖誕休戰', 'Football in No Man’s Land, 1914.', '1914 年，無人地帶上的足球賽。'],
  ['over-the-top', 'ww1', 'silver', drills('ww1', 15), 'Over the Top', '越過戰壕', 'Courage in the trenches.', '戰壕中的勇氣。'],
  ['armistice', 'ww1', 'silver', drills('ww1', 11), 'The Eleventh Hour', '十一時停戰', '11 a.m., 11 November 1918.', '1918 年 11 月 11 日上午 11 時。'],
  ['fourteen-points', 'ww1', 'gold', all(drills('ww1', 14), acc('ww1', 85)), 'Fourteen Points', '十四點和平原則', 'Wilson’s blueprint for peace.', '威爾遜的和平藍圖。'],
  ['blitz', 'ww2', 'bronze', drills('ww2', 3), 'Blitz Survivor', '倫敦大轟炸倖存者', 'Keep calm and carry on.', '保持冷靜，繼續前進。'],
  ['d-day', 'ww2', 'bronze', all(drills('ww2', 6), acc('ww2', 70)), 'D-Day', '諾曼第登陸', '6 June 1944, the longest day.', '1944 年 6 月 6 日，最長的一日。'],
  ['midway', 'ww2', 'silver', all(drills('ww2', 12), acc('ww2', 85)), 'Turning Point at Midway', '中途島轉捩點', 'Five minutes that changed the Pacific War.', '改變太平洋戰爭的五分鐘。'],
  ['bletchley', 'ww2', 'gold', perfect('ww2', 3), 'Codebreaker of Bletchley', '布萊切利解碼員', 'Enigma cracked.', '破解恩尼格瑪。'],
  ['ve-day', 'ww2', 'gold', drills('ww2', 45), 'Victory in Europe', '歐戰勝利', '8 May 1945.', '1945 年 5 月 8 日。'],
  ['iron-curtain', 'cold-war', 'bronze', drills('cold-war', 3), 'Iron Curtain', '鐵幕', 'From Stettin to Trieste.', '從斯德丁到的里雅斯特。'],
  ['berlin-airlift', 'cold-war', 'silver', drills('cold-war', 12), 'Berlin Airlift', '柏林空運', '277,000 flights to feed a city.', '27.7 萬架次航班養活一座城市。'],
  ['space-race', 'cold-war', 'silver', all(drills('cold-war', 8), acc('cold-war', 90)), 'Space Race', '太空競賽', 'From Sputnik to the Moon.', '由人造衛星到登月。'],
  ['thirteen-days', 'cold-war', 'gold', all(drills('cold-war', 13), perfect('cold-war', 1)), 'Thirteen Days', '十三天', 'October 1962, eyeball to eyeball.', '1962 年 10 月，針鋒相對。'],
  ['fall-wall', 'cold-war', 'gold', all(drills('cold-war', 30), acc('cold-war', 90)), 'Fall of the Wall', '柏林圍牆倒下', '9 November 1989.', '1989 年 11 月 9 日。'],
  ['league', 'cooperation', 'bronze', drills('cooperation', 3), 'League of Nations', '國際聯盟', 'The first attempt at collective security.', '集體安全的首次嘗試。'],
  ['un-charter', 'cooperation', 'silver', drills('cooperation', 10), 'United Nations Charter', '聯合國憲章', 'San Francisco, 1945.', '1945 年，三藩市。'],
  ['marshall-plan', 'cooperation', 'silver', all(drills('cooperation', 8), acc('cooperation', 85)), 'Marshall Plan', '馬歇爾計劃', 'Rebuilding Europe.', '重建歐洲。'],
  ['asean-way', 'cooperation', 'silver', perfect('cooperation', 2), 'The ASEAN Way', '東盟方式', 'Consensus and consultation.', '協商與共識。'],
  ['european-union', 'cooperation', 'gold', all(drills('cooperation', 25), acc('cooperation', 90)), 'European Union', '歐洲聯盟', 'United in diversity.', '多元一體。'],
  ['know-terrain', 'question-type', 'bronze', drills('question-type', 5), 'Know the Terrain', '知己知彼', 'Read the question before you charge.', '衝鋒前先讀懂題目。'],
  ['tactician', 'question-type', 'gold', all(drills('question-type', 20), acc('question-type', 90)), 'Master Tactician', '戰術大師', 'Every question type, mapped.', '每種題型瞭如指掌。'],
  ['two-wars', 'ww1', 'silver', all(drills('ww1', 10), drills('ww2', 10)), 'Two World Wars', '兩次大戰', 'From the Marne to Normandy.', '由馬恩河到諾曼第。'],
  ['empire-republic', 'china', 'silver', all(drills('japan', 10), drills('china', 10)), 'Empire to Republic', '從帝國到共和', 'Two paths to modernisation.', '兩條現代化之路。'],
  ['cold-peace', 'cold-war', 'silver', all(drills('cold-war', 10), drills('cooperation', 10)), 'Cold Peace', '冷和平', 'Rivals at the same table.', '對手同坐一桌。'],
  ['east-west', 'cooperation', 'gold', all({ kind: 'allTopics', theme: 'A', n: 10 }, { kind: 'allTopics', theme: 'B', n: 10 }), 'East Meets West', '東西交匯', 'Masters of both themes.', '兩大範疇皆精通。'],
  ['grand-strategist', 'cooperation', 'gold', { kind: 'allTopics', n: 20 }, 'Grand Strategist', '大戰略家', 'Twenty drills on every front.', '每條戰線二十次測驗。']
];

function featMedals() {
  return FEATS.map(([key, topic, tier, rule, en, zh, flavourEn, flavourZh]) => ({
    id: `feat-${key}`,
    category: 'feats',
    tier,
    motif: TOPIC_MOTIF[topic],
    ribbon: topicRibbon(topic),
    name: named(en, zh),
    flavour: named(flavourEn, flavourZh),
    rule
  }));
}

const stat = (key, n) => ({ kind: 'stat', key, n });

const LEGENDS = [
  ['unbroken-line', stat('bestCorrectStreak', 30), true, 'Unbroken Line', '堅不可破', 'Thirty correct in a row.', '連續三十題全對。'],
  ['blitz-brilliance', stat('bestCorrectStreak', 50), true, 'Blitz of Brilliance', '智慧閃擊', 'Fifty correct in a row.', '連續五十題全對。'],
  ['total-victory', { kind: 'allPerfect' }, false, 'Total Victory', '全面勝利', 'A perfect score on every front.', '每條戰線都取得滿分。'],
  ['year-service', stat('weeklyStreak', 52), false, 'A Year of Service', '一年服役', 'Fifty-two weeks without missing orders.', '五十二週從未錯過命令。'],
  ['field-marshal', stat('level', 42), false, 'Field Marshal', '陸軍元帥', 'The highest rank in the campaign.', '戰役中的最高軍銜。'],
  ['grand-archivist', stat('medalsEarned', 100), false, 'Grand Archivist', '大檔案官', 'Half the Hall of Honour is yours.', '榮譽殿堂一半屬於你。'],
  ['living-legend', stat('medalsEarned', 199), true, 'Living Legend', '活傳奇', 'Every other medal in the vault.', '寶庫中所有其他勳章。'],
  ['centurion-perfection', stat('perfectDrills', 100), false, 'Centurion of Perfection', '完美百夫長', 'One hundred perfect drills.', '一百次滿分測驗。'],
  ['war-chest', stat('intelEarned', 20000), false, 'War Chest', '戰爭金庫', 'A mountain of intelligence.', '堆積如山的情報。'],
  ['jackpot', stat('legendaryCrates', 1), true, 'Legendary Requisition', '傳說補給', 'Fortune favours the bold.', '幸運眷顧勇者。'],
  ['iron-discipline', stat('perfectWeeks', 30), false, 'Iron Discipline', '鐵的紀律', 'Thirty perfect weeks.', '三十個完美之週。'],
  ['hundred-years', { kind: 'allTopics', n: 100 }, false, 'The Hundred Years’ War', '百年戰爭', 'One hundred drills on every topic.', '每個課題一百次測驗。'],
  ['comeback', stat('comebacks', 1), true, 'Comeback at Dunkirk', '敦克爾克式反擊', 'From retreat to triumph.', '由撤退到凱旋。'],
  ['combined-arms', stat('mixedDrills', 50), false, 'Combined Arms', '諸兵種協同', 'Fifty mixed-topic drills.', '五十次混合課題測驗。']
];

function legendaryMedals() {
  return LEGENDS.map(([key, rule, secret, en, zh, flavourEn, flavourZh]) => ({
    id: `legend-${key}`,
    category: 'legendary',
    tier: 'legendary',
    motif: 'crown',
    ribbon: PALETTE.legendary,
    name: named(en, zh),
    flavour: named(flavourEn, flavourZh),
    rule,
    secret
  }));
}

export const ACHIEVEMENTS = [
  ...masteryMedals(),
  ...marksmanMedals(),
  ...veteranMedals(),
  ...ordersMedals(),
  ...theatreMedals(),
  ...explorerMedals(),
  ...featMedals(),
  ...legendaryMedals()
];

export const ACHIEVEMENTS_BY_ID = Object.fromEntries(
  ACHIEVEMENTS.map(achievement => [achievement.id, achievement])
);

function topicsFor(theme) {
  return CAMPAIGN_TOPICS.filter(topic => !theme || topic.theme === theme);
}

function ruleProgress(rule, stats) {
  switch (rule.kind) {
    case 'topicDrills':
      return [stats.drills?.[rule.topic] || 0, rule.n];
    case 'topicAccuracy':
      return [stats.bestAccuracy?.[rule.topic] || 0, rule.pct];
    case 'topicPerfect':
      return [stats.perfect?.[rule.topic] || 0, rule.n];
    case 'stat':
      return [stats[rule.key] || 0, rule.n];
    case 'visit':
      return [stats.visited?.[rule.feature] ? 1 : 0, 1];
    case 'visitAll':
      return [FEATURES.filter(f => stats.visited?.[f.id]).length, FEATURES.length];
    case 'allTopics':
      return [Math.min(...topicsFor(rule.theme).map(t => stats.drills?.[t.id] || 0)), rule.n];
    case 'allPerfect':
      return [CAMPAIGN_TOPICS.filter(t => (stats.perfect?.[t.id] || 0) > 0).length, CAMPAIGN_TOPICS.length];
    case 'all': {
      const ratio = Math.min(...rule.rules.map(inner => {
        const [value, target] = ruleProgress(inner, stats);
        return Math.min(1, value / target);
      }));
      return [Math.floor(ratio * 100), 100];
    }
    default:
      return [0, 1];
  }
}

export function evaluateAchievement(achievement, stats) {
  const [raw, target] = ruleProgress(achievement.rule, stats);
  const value = Math.min(raw, target);
  return { value, target, ratio: target ? value / target : 0, done: raw >= target };
}

const STAT_TEXT = {
  totalDrills: ['Complete {n} drills in total', '合共完成 {n} 次測驗'],
  questions: ['Answer {n} MC questions', '回答 {n} 條選擇題'],
  level: ['Reach level {n}', '達到等級 {n}'],
  ordersCompleted: ['Complete {n} weekly orders', '完成 {n} 項每週命令'],
  perfectWeeks: ['Complete every order in {n} week(s)', '在 {n} 週內完成全部命令'],
  weeklyStreak: ['Keep a {n}-week streak', '保持連續 {n} 週完成命令'],
  cratesOpened: ['Open {n} supply crate(s)', '打開 {n} 個補給箱'],
  intelEarned: ['Earn {n} Intel', '賺取 {n} 情報'],
  bestCorrectStreak: ['Answer {n} questions correctly in a row', '連續答對 {n} 題'],
  medalsEarned: ['Earn {n} other medals', '獲得 {n} 枚其他勳章'],
  perfectDrills: ['Score 100% in {n} drills', '在 {n} 次測驗取得滿分'],
  legendaryCrates: ['Find legendary supplies in a crate', '在補給箱中找到傳說補給'],
  comebacks: ['Score 100% right after scoring below 50% on the same topic', '在同一課題低於 50% 後隨即取得滿分'],
  mixedDrills: ['Complete {n} mixed-topic drills', '完成 {n} 次混合課題測驗']
};

export function describeRule(rule, language) {
  const zh = language === 'zh';
  const topic = rule.topic ? topicLabel(rule.topic, language) : '';

  switch (rule.kind) {
    case 'topicDrills':
      return zh ? `完成 ${rule.n} 次「${topic}」知識測驗` : `Complete ${rule.n} ${topic} drill${rule.n > 1 ? 's' : ''}`;
    case 'topicAccuracy':
      return zh ? `在一次「${topic}」測驗取得 ${rule.pct}% 或以上` : `Score ${rule.pct}%+ in a ${topic} drill`;
    case 'topicPerfect':
      return zh ? `在 ${rule.n} 次「${topic}」測驗取得滿分` : `Score 100% in ${rule.n} ${topic} drill${rule.n > 1 ? 's' : ''}`;
    case 'stat': {
      const [en, zhText] = STAT_TEXT[rule.key] || [rule.key, rule.key];
      return (zh ? zhText : en).replace('{n}', rule.n.toLocaleString());
    }
    case 'visit':
      return zh ? `前往「${featureLabel(rule.feature, language)}」` : `Visit ${featureLabel(rule.feature, language)}`;
    case 'visitAll':
      return zh ? '前往總部的每一個功能' : 'Visit every HQ feature';
    case 'allTopics': {
      const scope = rule.theme ? THEMES[rule.theme][zh ? 'zh' : 'en'] : '';
      if (zh) return `在${scope ? `「${scope}」的` : ''}每個課題完成 ${rule.n} 次測驗`;
      return `Complete ${rule.n} drill${rule.n > 1 ? 's' : ''} on every ${scope ? `${scope} ` : ''}topic`;
    }
    case 'allPerfect':
      return zh ? '在每個課題最少取得一次滿分' : 'Score 100% at least once on every topic';
    case 'all':
      return rule.rules.map(inner => describeRule(inner, language)).join(zh ? '，並' : ' + ');
    default:
      return '';
  }
}
