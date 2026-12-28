// Which historical medal design and ribbon each achievement wears.
// Topic medals follow the country or era of the topic; the rest follow their category.

const TOPIC_DESIGN = {
  japan: 'japan',
  china: 'china',
  'hong-kong': 'hong-kong',
  ww1: 'ww1',
  ww2: 'ww2',
  'cold-war': 'cold-war',
  'economic-cooperation': 'economic',
  'social-cultural-cooperation': 'social',
  'question-type': 'scholar'
};

// Ribbon stripes as [colour, relative width], left to right.
export const RIBBONS = {
  japan: [['#c8102e', 1], ['#f7f3ea', 6], ['#c8102e', 1]],
  china: [['#a3121c', 3], ['#e9b94a', 1], ['#a3121c', 3]],
  'hong-kong': [['#1b2a5c', 2], ['#f7f3ea', 0.4], ['#b3122e', 1.6], ['#f7f3ea', 0.4], ['#1b2a5c', 2]],
  ww1: [['#3c7a3a', 1], ['#c8102e', 0.25], ['#3c7a3a', 1], ['#c8102e', 0.25], ['#3c7a3a', 1], ['#c8102e', 0.25], ['#3c7a3a', 1]],
  ww2: [['#b3122e', 1.4], ['#f7f3ea', 0.3], ['#1b3b8c', 1.2], ['#f7f3ea', 0.3], ['#b3122e', 1.4]],
  'cold-war': [['#e9b94a', 0.4], ['#b3122e', 4], ['#e9b94a', 0.4]],
  economic: [['#1b3b8c', 2], ['#e9b94a', 0.5], ['#1b3b8c', 1], ['#e9b94a', 0.5], ['#1b3b8c', 2]],
  social: [['#5aa7df', 2], ['#f7f3ea', 0.5], ['#5aa7df', 1], ['#f7f3ea', 0.5], ['#5aa7df', 2]],
  scholar: [['#4b2a7a', 2], ['#e9b94a', 0.6], ['#4b2a7a', 2]],
  veteran: [['#4b5320', 2], ['#c8b27a', 0.6], ['#4b5320', 1], ['#c8b27a', 0.6], ['#4b5320', 2]],
  orders: [['#1b2a5c', 0.5], ['#9b111e', 4], ['#1b2a5c', 0.5]],
  theatres: [['#0f2a5c', 1], ['#b3122e', 1], ['#6fa8dc', 1]],
  explorer: [['#1f6f6f', 1.5], ['#f7f3ea', 0.5], ['#1f6f6f', 1], ['#f7f3ea', 0.5], ['#1f6f6f', 1.5]],
  feats: [['#8b1a1a', 1]],
  legendary: [['#e9b94a', 0.5], ['#4a148c', 3], ['#e9b94a', 0.5]]
};

export function medalDesign(achievement) {
  const topic = achievement.rule?.topic;
  if (topic && TOPIC_DESIGN[topic]) return TOPIC_DESIGN[topic];
  return RIBBONS[achievement.category] ? achievement.category : 'veteran';
}

// Twelve monthly commemoratives: completing every daily check-in in a month
// awards that month's medal. Each marks an event from the syllabus.
export const COMMEMORATIVES = [
  { month: 1, en: 'Paris Peace Conference', zh: '巴黎和會', year: 1919, ribbon: [['#1b3b8c', 1], ['#f7f3ea', 1], ['#c8102e', 1]] },
  { month: 2, en: 'Yalta Conference', zh: '雅爾達會議', year: 1945, ribbon: [['#5aa7df', 2], ['#f7f3ea', 1], ['#5aa7df', 2]] },
  { month: 3, en: 'Truman Doctrine', zh: '杜魯門主義', year: 1947, ribbon: [['#1b3b8c', 2], ['#c8102e', 1], ['#1b3b8c', 2]] },
  { month: 4, en: 'Marshall Plan', zh: '馬歇爾計劃', year: 1948, ribbon: [['#1b3b8c', 2], ['#e9b94a', 1], ['#1b3b8c', 2]] },
  { month: 5, en: 'May Fourth Movement', zh: '五四運動', year: 1919, ribbon: [['#a3121c', 2], ['#f7f3ea', 1], ['#a3121c', 2]] },
  { month: 6, en: 'Berlin Airlift', zh: '柏林空運', year: 1948, ribbon: [['#2c2c2c', 1], ['#c8102e', 1], ['#e9b94a', 1]] },
  { month: 7, en: 'Return of Hong Kong', zh: '香港回歸', year: 1997, ribbon: [['#1b2a5c', 2], ['#b3122e', 1], ['#1b2a5c', 2]] },
  { month: 8, en: 'Liberation of Hong Kong', zh: '香港重光', year: 1945, ribbon: [['#1f6f3a', 2], ['#e9b94a', 1], ['#1f6f3a', 2]] },
  { month: 9, en: 'Mukden Incident', zh: '九一八事變', year: 1931, ribbon: [['#c8102e', 1], ['#f7f3ea', 3], ['#c8102e', 1]] },
  { month: 10, en: 'Xinhai Revolution', zh: '辛亥革命', year: 1911, ribbon: [['#a3121c', 2], ['#1b3b8c', 1], ['#a3121c', 2]] },
  { month: 11, en: 'Armistice Day', zh: '一戰停戰日', year: 1918, ribbon: [['#c8102e', 3], ['#2c2c2c', 1], ['#c8102e', 3]] },
  { month: 12, en: 'Defence of Hong Kong', zh: '香港保衛戰', year: 1941, ribbon: [['#1b2a5c', 1], ['#c8102e', 1], ['#1b2a5c', 1], ['#c8102e', 1], ['#1b2a5c', 1]] }
];
