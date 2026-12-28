// Characters and their cards, grouped into theme packs.
//   Pack B  Theme B · Modern World (WWI, WWII, Cold War) — released first
//   Pack A  Theme A · Modern Asia (China, Japan, Hong Kong) — hidden until release
// A character may have several cards (e.g. a young and an older version); they
// are the same person, so only one of them can join a squad at a time.
//
// Skill strength follows rarity:
//   3★  one small passive tied to the figure's topic
//   4★  one stronger passive (combo, cross-out or reward chance)
//   5★  a passive plus an ACTIVE skill the leader can fire once per mission

export const RELEASED_PACKS = ['B'];

export const PACKS = {
  B: { en: 'Theme B · Modern World', zh: '乙部 · 近代世界' },
  A: { en: 'Theme A · Modern Asia', zh: '甲部 · 近代亞洲' }
};

// chibi: a chibi sprite exists in /chibi; otherwise a silhouette stands in.
const ALL_CHARACTERS = {
  // Theme B
  churchill: { pack: 'B', en: 'Winston Churchill', zh: '邱吉爾', color: '#1b3b8c', life: '1874–1965', chibi: true },
  roosevelt: { pack: 'B', en: 'Franklin D. Roosevelt', zh: '羅斯福', color: '#24406e', life: '1882–1945', chibi: true },
  gorbachev: { pack: 'B', en: 'Mikhail Gorbachev', zh: '戈爾巴喬夫', color: '#8a1a1a', life: '1931–2022', chibi: true },
  wilhelm: { pack: 'B', en: 'Kaiser Wilhelm II', zh: '德皇威廉二世', color: '#2b3444', life: '1859–1941', chibi: true },
  clemenceau: { pack: 'B', en: 'Georges Clemenceau', zh: '克里孟梭', color: '#3a4a6b', life: '1841–1929', chibi: true },
  wilson: { pack: 'B', en: 'Woodrow Wilson', zh: '威爾遜', color: '#3c5a7a', life: '1856–1924', chibi: true },
  kennedy: { pack: 'B', en: 'John F. Kennedy', zh: '甘迺迪', color: '#2e5c8a', life: '1917–1963', chibi: true },
  truman: { pack: 'B', en: 'Harry S. Truman', zh: '杜魯門', color: '#34506e', life: '1884–1972' },
  eisenhower: { pack: 'B', en: 'Dwight D. Eisenhower', zh: '艾森豪威爾', color: '#56603a', life: '1890–1969' },
  degaulle: { pack: 'B', en: 'Charles de Gaulle', zh: '戴高樂', color: '#3b4f7a', life: '1890–1970' },
  lloydgeorge: { pack: 'B', en: 'David Lloyd George', zh: '勞合·喬治', color: '#2a3a5a', life: '1863–1945', chibi: true },
  khrushchev: { pack: 'B', en: 'Nikita Khrushchev', zh: '赫魯曉夫', color: '#7a2222', life: '1894–1971', chibi: true },
  reagan: { pack: 'B', en: 'Ronald Reagan', zh: '列根', color: '#26407a', life: '1911–2004', chibi: true },
  nixon: { pack: 'B', en: 'Richard Nixon', zh: '尼克遜', color: '#2f3f5f', life: '1913–1994', chibi: true },
  nicholas: { pack: 'B', en: 'Tsar Nicholas II', zh: '沙皇尼古拉二世', color: '#5a4a2a', life: '1868–1918' },
  franzferdinand: { pack: 'B', en: 'Archduke Franz Ferdinand', zh: '斐迪南大公', color: '#4a4a5a', life: '1863–1914' },
  orlando: { pack: 'B', en: 'Vittorio Orlando', zh: '奧蘭多', color: '#3f5a3f', life: '1860–1952' },
  chamberlain: { pack: 'B', en: 'Neville Chamberlain', zh: '張伯倫', color: '#4a4a4a', life: '1869–1940' },
  marshall: { pack: 'B', en: 'George C. Marshall', zh: '馬歇爾', color: '#5a5a3a', life: '1880–1959' },
  macarthur: { pack: 'B', en: 'Douglas MacArthur', zh: '麥克阿瑟', color: '#6a5a3a', life: '1880–1964' },
  brezhnev: { pack: 'B', en: 'Leonid Brezhnev', zh: '勃列日涅夫', color: '#6a2a2a', life: '1906–1982' },
  thatcher: { pack: 'B', en: 'Margaret Thatcher', zh: '戴卓爾夫人', color: '#2a3a6a', life: '1925–2013' },
  georgev: { pack: 'B', en: 'King George V', zh: '英王喬治五世', color: '#5a2a4a', life: '1865–1936' },
  victoria: { pack: 'B', en: 'Queen Victoria', zh: '維多利亞女王', color: '#4a2a5a', life: '1819–1901' },
  molotov: { pack: 'B', en: 'Vyacheslav Molotov', zh: '莫洛托夫', color: '#5a3030', life: '1890–1986' },
  carter: { pack: 'B', en: 'Jimmy Carter', zh: '卡特', color: '#3a5a6a', life: '1924–2024' },
  // Theme A (hidden until released)
  sun: { pack: 'A', en: 'Sun Yat-sen', zh: '孫中山', color: '#a3121c', life: '1866–1925', chibi: true },
  meiji: { pack: 'A', en: 'Emperor Meiji', zh: '明治天皇', color: '#c8102e', life: '1852–1912', chibi: true },
  ito: { pack: 'A', en: 'Itō Hirobumi', zh: '伊藤博文', color: '#6b2a2a', life: '1841–1909', chibi: true },
  youde: { pack: 'A', en: 'Sir Edward Youde', zh: '尤德爵士', color: '#1f6f6f', life: '1924–1986', chibi: true }
};

// Passive effect kinds (leader +20%, sub-leader +10%):
//   xpPct / intelPct   percentage bonus, optionally only for some topics
//   strike             chance to cross out one wrong option on an MC question
//   strikeAfterMiss    chance to cross out an option on the question after a miss
//   comboGuard         wrong answers that do not break the combo
//   comboXp            extra XP per correct answer while the combo is 3 or more
//   streakXp           extra XP on every 5th correct answer in a row
//   dropPct            extra chance of finding a recruitment letter after a mission
//
// Active kinds (5★ leader only; charges after 3 correct answers in a row; once per mission):
//   strike2   cross out two wrong options on the current MC question
//   forgive   retry the question you just got wrong
//   hint      reveal the answer's first letters (MC and fill-in questions)
//   glasnost  cross out one option and earn +15 XP if this answer is right
//   rally     two extra combo saves for the rest of the mission, plus +10 XP
// art: a painted card exists in /cards; otherwise a silhouette placeholder is shown.
const card = (id, character, stars, topics, year, title, skill, quote, active = null, art = false) =>
  ({ id, character, stars, topics, year, title, skill, quote, active, art, pack: ALL_CHARACTERS[character].pack });

const topicXp = (topics, value, en, zh) => ({
  desc: { en, zh },
  effects: [{ kind: 'xpPct', value, topics }]
});

const topicIntel = (topics, value, en, zh) => ({
  desc: { en, zh },
  effects: [{ kind: 'intelPct', value, topics }]
});

const WW1 = ['ww1'];
const WW2 = ['ww2'];
const CW = ['cold-war'];
const xp1 = (name, zhName) => ({ en: name, zh: zhName, ...topicXp(WW1, 12, '+12% XP in WWI missions.', '第一次世界大戰任務經驗 +12%。') });
const xp2 = (name, zhName) => ({ en: name, zh: zhName, ...topicXp(WW2, 12, '+12% XP in WWII missions.', '第二次世界大戰任務經驗 +12%。') });
const xpc = (name, zhName) => ({ en: name, zh: zhName, ...topicXp(CW, 12, '+12% XP in Cold War missions.', '冷戰任務經驗 +12%。') });
const in1 = (name, zhName) => ({ en: name, zh: zhName, ...topicIntel(WW1, 15, '+15% Intel in WWI missions.', '第一次世界大戰任務情報 +15%。') });
const in2 = (name, zhName) => ({ en: name, zh: zhName, ...topicIntel(WW2, 15, '+15% Intel in WWII missions.', '第二次世界大戰任務情報 +15%。') });
const inc = (name, zhName) => ({ en: name, zh: zhName, ...topicIntel(CW, 15, '+15% Intel in Cold War missions.', '冷戰任務情報 +15%。') });

const ALL_CARDS = [
  // ── Theme B · 5★ ─────────────────────────────────────────────
  card('churchill-5', 'churchill', 5, WW2, 1940,
    { en: 'Prime Minister, 1940', zh: '1940 年首相' },
    { en: 'Blood, Toil, Tears and Sweat', zh: '熱血、辛勞、眼淚與汗水',
      desc: { en: 'One wrong answer per mission keeps your combo. +20% XP in WWII missions.', zh: '每次任務一次答錯不中斷連擊。第二次世界大戰任務經驗 +20%。' },
      effects: [{ kind: 'comboGuard', value: 1 }, { kind: 'xpPct', value: 20, topics: WW2 }] },
    { en: 'We shall fight on the beaches.', zh: '我們將在海灘上戰鬥。' },
    { kind: 'forgive', en: 'We Shall Never Surrender', zh: '永不投降',
      desc: { en: 'Just got one wrong? Try that question again — the mistake is wiped.', zh: '剛答錯？重新作答該題，錯誤一筆勾銷。' } }, true),
  card('roosevelt-5', 'roosevelt', 5, [...WW2, 'economic-cooperation'], 1941,
    { en: 'Arsenal of Democracy', zh: '民主兵工廠' },
    { en: 'New Deal', zh: '新政',
      desc: { en: '+20% Intel and +10% XP from every mission.', zh: '所有任務情報 +20%、經驗 +10%。' },
      effects: [{ kind: 'intelPct', value: 20 }, { kind: 'xpPct', value: 10 }] },
    { en: 'The only thing we have to fear is fear itself.', zh: '我們唯一需要恐懼的，是恐懼本身。' },
    { kind: 'hint', en: 'Fireside Chat', zh: '爐邊談話',
      desc: { en: 'Get a hint: the first letter of each word of the answer.', zh: '獲得提示：答案每個字的首字母。' } }, true),
  card('gorbachev-5', 'gorbachev', 5, CW, 1987,
    { en: 'Glasnost and Perestroika', zh: '公開化與改革重建' },
    { en: 'New Thinking', zh: '新思維',
      desc: { en: 'Two wrong answers per mission keep your combo. +20% XP in Cold War missions.', zh: '每次任務兩次答錯不中斷連擊。冷戰任務經驗 +20%。' },
      effects: [{ kind: 'comboGuard', value: 2 }, { kind: 'xpPct', value: 20, topics: CW }] },
    { en: 'If not me, who? And if not now, when?', zh: '若不是我，是誰？若不是現在，是何時？' },
    { kind: 'glasnost', en: 'Glasnost', zh: '公開化',
      desc: { en: 'Cross out one wrong option, and earn +15 XP if you then answer correctly.', zh: '刪去一個錯誤選項，答對再額外獲得 15 經驗。' } }, true),
  card('wilhelm-5', 'wilhelm', 5, WW1, 1914,
    { en: 'German Emperor, 1914', zh: '1914 年德意志皇帝' },
    { en: 'Weltpolitik', zh: '世界政策',
      desc: { en: '15% chance to cross out a wrong option on each MC question (30% in WWI). +15% XP in WWI missions.', zh: '每道選擇題有 15% 機會刪去一個錯誤選項（一戰為 30%）。第一次世界大戰任務經驗 +15%。' },
      effects: [{ kind: 'strike', value: 15 }, { kind: 'strike', value: 15, topics: WW1 }, { kind: 'xpPct', value: 15, topics: WW1 }] },
    { en: 'We demand our own place in the sun.', zh: '我們要求自己在陽光下的地位。' },
    { kind: 'strike2', en: 'Blank Cheque', zh: '空白支票',
      desc: { en: 'Cross out TWO wrong options on this multiple-choice question.', zh: '在此選擇題刪去兩個錯誤選項。' } }, true),
  card('clemenceau-5', 'clemenceau', 5, WW1, 1918,
    { en: 'The Tiger', zh: '老虎總理' },
    { en: 'Je fais la guerre', zh: '我只管作戰',
      desc: { en: '+3 XP for each correct answer while your combo is 3 or more. +15% Intel in WWI missions.', zh: '連擊 3 或以上時，每答對一題經驗 +3。第一次世界大戰任務情報 +15%。' },
      effects: [{ kind: 'comboXp', value: 3 }, { kind: 'intelPct', value: 15, topics: WW1 }] },
    { en: 'War is too important to be left to the generals.', zh: '戰爭太重要，不能交給將軍。' },
    { kind: 'rally', en: 'Père la Victoire', zh: '勝利之父',
      desc: { en: 'Your next two wrong answers keep your combo, and +10 XP now.', zh: '之後兩次答錯不中斷連擊，並立即獲得 10 經驗。' } }, true),

  // ── Theme B · 4★ ─────────────────────────────────────────────
  card('wilson-4', 'wilson', 4, WW1, 1918,
    { en: 'The Fourteen Points', zh: '十四點和平原則' },
    { en: 'Fourteen Points', zh: '十四點',
      desc: { en: '+14 XP on every 5th correct answer in a row.', zh: '每連續答對第 5 題，經驗 +14。' },
      effects: [{ kind: 'streakXp', value: 14 }] },
    { en: 'The world must be made safe for democracy.', zh: '必須讓世界為民主而安全。' }, null, true),
  card('kennedy-4', 'kennedy', 4, CW, 1962,
    { en: 'President, Cuban Missile Crisis', zh: '古巴導彈危機總統' },
    { en: 'Hotline to Moscow', zh: '莫斯科熱線',
      desc: { en: 'Your first wrong answer in a mission keeps your combo. +10% chance of finding a recruitment letter.', zh: '每次任務首次答錯不中斷連擊。尋獲招募信機會 +10%。' },
      effects: [{ kind: 'comboGuard', value: 1 }, { kind: 'dropPct', value: 10 }] },
    { en: 'Let us never negotiate out of fear.', zh: '讓我們永不因恐懼而談判。' }, null, true),
  card('truman-4', 'truman', 4, CW, 1947,
    { en: 'The Truman Doctrine', zh: '杜魯門主義' },
    { en: 'The Buck Stops Here', zh: '責無旁貸',
      desc: { en: 'After a wrong answer, 30% chance to cross out an option on the next MC question.', zh: '答錯後，下一道選擇題有 30% 機會刪去一個選項。' },
      effects: [{ kind: 'strikeAfterMiss', value: 30 }] },
    { en: 'The buck stops here.', zh: '責任到此為止。' }),
  card('eisenhower-4', 'eisenhower', 4, WW2, 1944,
    { en: 'Supreme Allied Commander', zh: '盟軍最高統帥' },
    { en: 'Operation Overlord', zh: '霸王行動',
      desc: { en: '+2 XP for each correct answer while your combo is 3 or more. +15% XP in WWII missions.', zh: '連擊 3 或以上時，每答對一題經驗 +2。第二次世界大戰任務經驗 +15%。' },
      effects: [{ kind: 'comboXp', value: 2 }, { kind: 'xpPct', value: 15, topics: WW2 }] },
    { en: 'Plans are worthless, but planning is everything.', zh: '計劃本身無用，籌劃才是一切。' }),
  card('degaulle-4', 'degaulle', 4, [...WW2, 'economic-cooperation'], 1944,
    { en: 'Leader of Free France', zh: '自由法國領袖' },
    { en: 'Appeal of 18 June', zh: '六一八宣言',
      desc: { en: 'Your first wrong answer in a mission keeps your combo. +15% Intel from every mission.', zh: '每次任務首次答錯不中斷連擊。所有任務情報 +15%。' },
      effects: [{ kind: 'comboGuard', value: 1 }, { kind: 'intelPct', value: 15 }] },
    { en: 'France has lost a battle, but France has not lost the war.', zh: '法國輸了一場戰役，但沒有輸掉戰爭。' }),
  card('lloydgeorge-4', 'lloydgeorge', 4, WW1, 1919,
    { en: 'Peacemaker at Versailles', zh: '凡爾賽和會代表' },
    { en: 'A Fit Country for Heroes', zh: '英雄之國',
      desc: { en: '10% chance to cross out a wrong option on each MC question (25% in WWI).', zh: '每道選擇題有 10% 機會刪去一個錯誤選項（一戰為 25%）。' },
      effects: [{ kind: 'strike', value: 10 }, { kind: 'strike', value: 15, topics: WW1 }] },
    { en: 'What is our task? To make Britain a fit country for heroes to live in.', zh: '我們的任務？讓英國成為配得上英雄的國家。' }, null, true),
  card('khrushchev-4', 'khrushchev', 4, CW, 1961,
    { en: 'First Secretary, Berlin Crisis', zh: '柏林危機中的第一書記' },
    { en: 'Peaceful Coexistence', zh: '和平共處',
      desc: { en: '+12 XP on every 5th correct answer in a row. +15% XP in Cold War missions.', zh: '每連續答對第 5 題，經驗 +12。冷戰任務經驗 +15%。' },
      effects: [{ kind: 'streakXp', value: 12 }, { kind: 'xpPct', value: 15, topics: CW }] },
    { en: 'We will bury you!', zh: '我們會埋葬你們！' }, null, true),
  card('reagan-4', 'reagan', 4, CW, 1987,
    { en: 'Tear Down This Wall', zh: '推倒這道牆' },
    { en: 'Peace Through Strength', zh: '以實力求和平',
      desc: { en: '+2 XP for each correct answer while your combo is 3 or more. +10% chance of finding a recruitment letter.', zh: '連擊 3 或以上時，每答對一題經驗 +2。尋獲招募信機會 +10%。' },
      effects: [{ kind: 'comboXp', value: 2 }, { kind: 'dropPct', value: 10 }] },
    { en: 'Mr. Gorbachev, tear down this wall!', zh: '戈爾巴喬夫先生，推倒這道牆！' }, null, true),
  card('nixon-4', 'nixon', 4, CW, 1972,
    { en: 'The Week that Changed the World', zh: '改變世界的一週' },
    { en: 'Détente', zh: '緩和',
      desc: { en: '+15% XP and +15% Intel in Cold War missions.', zh: '冷戰任務經驗 +15%、情報 +15%。' },
      effects: [{ kind: 'xpPct', value: 15, topics: CW }, { kind: 'intelPct', value: 15, topics: CW }] },
    { en: 'This was the week that changed the world.', zh: '這是改變世界的一週。' }, null, true),
  card('nicholas-4', 'nicholas', 4, WW1, 1914,
    { en: 'Emperor of All Russia', zh: '全俄羅斯皇帝' },
    { en: 'General Mobilisation', zh: '總動員',
      desc: { en: '+15% chance of finding a recruitment letter. +12% XP in WWI missions.', zh: '尋獲招募信機會 +15%。第一次世界大戰任務經驗 +12%。' },
      effects: [{ kind: 'dropPct', value: 15 }, { kind: 'xpPct', value: 12, topics: WW1 }] },
    { en: 'I am not yet ready to be Tsar.', zh: '我還未準備好當沙皇。' }),

  // ── Theme B · 3★ (young versions) ────────────────────────────
  card('churchill-3', 'churchill', 3, WW2, 1899,
    { en: 'War Correspondent, Boer War', zh: '布爾戰爭戰地記者' },
    xp2('Dispatch from the Front', '前線急電'),
    { en: 'Nothing is so exhilarating as being shot at without result.', zh: '最令人振奮的，莫過於中槍而無恙。' }, null, true),
  card('roosevelt-3', 'roosevelt', 3, WW2, 1913,
    { en: 'Assistant Secretary of the Navy', zh: '海軍助理部長' },
    in2('Big Navy', '大海軍'),
    { en: 'A smooth sea never made a skilled sailor.', zh: '平靜的海洋練不出熟練的水手。' }, null, true),
  card('gorbachev-3', 'gorbachev', 3, CW, 1955,
    { en: 'Law Student, Moscow', zh: '莫斯科大學法律系學生' },
    inc('Young Reformer', '青年改革者'),
    { en: 'We cannot go on living like this.', zh: '我們不能再這樣生活下去。' }, null, true),
  card('wilhelm-3', 'wilhelm', 3, WW1, 1888,
    { en: 'The Young Kaiser', zh: '少年德皇' },
    in1('Dropping the Pilot', '辭退舵手'),
    { en: 'There is only one master in the Reich.', zh: '帝國只有一個主人。' }, null, true),
  card('clemenceau-3', 'clemenceau', 3, WW1, 1898,
    { en: 'Editor, L’Aurore', zh: '《震旦報》主編' },
    xp1('Printing Press', '印刷機'),
    { en: 'Everything I know I learned after I was thirty.', zh: '我所知的一切，都是三十歲後學到的。' }, null, true),
  card('wilson-3', 'wilson', 3, WW1, 1902,
    { en: 'Princeton Professor', zh: '普林斯頓教授' },
    xp1('Lecture Notes', '講堂筆記'),
    { en: 'I use not only all the brains I have, but all I can borrow.', zh: '我不僅用盡自己的智慧，還借用別人的。' }, null, true),
  card('kennedy-3', 'kennedy', 3, CW, 1943,
    { en: 'Lieutenant, PT-109', zh: 'PT-109 魚雷艇艇長' },
    xpc('Swim to Safety', '泳渡脫險'),
    { en: 'It was involuntary. They sank my boat.', zh: '我也不想，是他們擊沉了我的船。' }, null, true),
  card('truman-3', 'truman', 3, WW1, 1918,
    { en: 'Captain, Battery D', zh: 'D 連炮兵上尉' },
    xp1('Give ’em Hell', '狠狠開炮'),
    { en: 'I never did give anybody hell. I just told the truth.', zh: '我從沒罵過誰，我只是說出真相。' }, null, true),
  card('eisenhower-3', 'eisenhower', 3, WW2, 1941,
    { en: 'Staff Officer, War Plans', zh: '作戰計劃參謀' },
    in2('War Plans Division', '作戰計劃處'),
    { en: 'Leadership is the art of getting someone else to do something you want done.', zh: '領導就是讓別人去做你想做的事的藝術。' }, null, true),
  card('degaulle-3', 'degaulle', 3, WW1, 1916,
    { en: 'Captain at Verdun', zh: '凡爾登上尉' },
    in1('Verdun', '凡爾登'),
    { en: 'Glory gives herself only to those who have always dreamed of her.', zh: '榮耀只屬於一直夢想它的人。' }, null, true),
  card('reagan-3', 'reagan', 3, CW, 1947,
    { en: 'Screen Actors Guild President', zh: '演員工會主席' },
    xpc('The Great Communicator', '偉大的溝通者'),
    { en: 'Status quo, you know, is Latin for the mess we’re in.', zh: '現狀，就是我們身處困局的拉丁文。' }, null, true),
  card('nixon-3', 'nixon', 3, CW, 1959,
    { en: 'Vice President, Kitchen Debate', zh: '廚房辯論中的副總統' },
    inc('Kitchen Debate', '廚房辯論'),
    { en: 'You don’t know everything.', zh: '你並非無所不知。' }, null, true),
  card('lloydgeorge-3', 'lloydgeorge', 3, WW1, 1909,
    { en: 'The People’s Budget', zh: '人民預算' },
    xp1('People’s Budget', '人民預算'),
    { en: 'This is a war budget against poverty.', zh: '這是一份向貧窮宣戰的預算。' }, null, true),
  card('nicholas-3', 'nicholas', 3, WW1, 1891,
    { en: 'Tsarevich on the Grand Tour', zh: '東遊的皇儲' },
    in1('Grand Tour of the East', '東方之旅'),
    { en: 'What is going to happen to me and all of Russia?', zh: '我和整個俄國將會怎樣？' }, null, true),

  // ── Theme B · 3★ (other figures) ─────────────────────────────
  card('franzferdinand-3', 'franzferdinand', 3, WW1, 1914,
    { en: 'Heir to Austria-Hungary', zh: '奧匈帝國皇儲' },
    xp1('Sarajevo, 28 June', '薩拉熱窩・六月二十八日'),
    { en: 'It is nothing.', zh: '沒甚麼。' }, null, true),
  card('orlando-3', 'orlando', 3, WW1, 1919,
    { en: 'Premier of Italy at Versailles', zh: '凡爾賽和會意大利總理' },
    in1('Mutilated Victory', '殘缺的勝利'),
    { en: 'Italy will have what is hers.', zh: '意大利要得回屬於她的。' }, null, true),
  card('chamberlain-3', 'chamberlain', 3, WW2, 1938,
    { en: 'Munich Agreement', zh: '慕尼黑協定' },
    xp2('Peace for Our Time', '我們時代的和平'),
    { en: 'I believe it is peace for our time.', zh: '我相信這是我們時代的和平。' }, null, true),
  card('marshall-3', 'marshall', 3, [...CW, 'economic-cooperation'], 1947,
    { en: 'Secretary of State', zh: '國務卿' },
    { en: 'Marshall Plan', zh: '馬歇爾計劃',
      desc: { en: '+12% Intel from every mission.', zh: '所有任務情報 +12%。' },
      effects: [{ kind: 'intelPct', value: 12 }] },
    { en: 'Our policy is directed against hunger, poverty, desperation and chaos.', zh: '我們的政策針對飢餓、貧窮、絕望與混亂。' }, null, true),
  card('macarthur-3', 'macarthur', 3, WW2, 1944,
    { en: 'Return to the Philippines', zh: '重返菲律賓' },
    in2('I Shall Return', '我必歸來'),
    { en: 'I shall return.', zh: '我必歸來。' }, null, true),
  card('brezhnev-3', 'brezhnev', 3, CW, 1968,
    { en: 'General Secretary', zh: '總書記' },
    xpc('Brezhnev Doctrine', '勃列日涅夫主義'),
    { en: 'The economy must be economical.', zh: '經濟必須講求經濟。' }, null, true),
  card('thatcher-3', 'thatcher', 3, CW, 1984,
    { en: 'The Iron Lady', zh: '鐵娘子' },
    inc('Iron Lady', '鐵娘子'),
    { en: 'We can do business together.', zh: '我們可以合作。' }, null, true),
  card('georgev-3', 'georgev', 3, WW1, 1914,
    { en: 'King at War', zh: '戰時君主' },
    in1('House of Windsor', '溫莎王朝'),
    { en: 'I will not fail you.', zh: '我不會令你們失望。' }, null, true),
  card('victoria-3', 'victoria', 3, WW1, 1897,
    { en: 'Diamond Jubilee', zh: '鑽禧' },
    { en: 'Grandmother of Europe', zh: '歐洲祖母',
      desc: { en: '+5% chance of finding a recruitment letter.', zh: '尋獲招募信機會 +5%。' },
      effects: [{ kind: 'dropPct', value: 5 }] },
    { en: 'We are not interested in the possibilities of defeat.', zh: '我們對失敗的可能毫無興趣。' }, null, true),
  card('molotov-3', 'molotov', 3, WW2, 1939,
    { en: 'Foreign Minister, 1939', zh: '1939 年外交部長' },
    xp2('Non-Aggression Pact', '互不侵犯條約'),
    { en: 'Our cause is just. The enemy will be beaten.', zh: '我們的事業是正義的，敵人必被擊敗。' }, null, true),
  card('carter-3', 'carter', 3, CW, 1979,
    { en: 'President, 1979', zh: '1979 年總統' },
    xpc('Camp David', '大衛營'),
    { en: 'Human rights is the soul of our foreign policy.', zh: '人權是我們外交政策的靈魂。' }, null, true),

  // ── Theme A (hidden until released) ──────────────────────────
  card('sun-3', 'sun', 3, ['china', 'hong-kong'], 1892,
    { en: 'Medical Student, Hong Kong', zh: '香港西醫書院學生' },
    { en: 'Medical Training', zh: '杏林之術', ...topicXp(['china', 'hong-kong'], 12, '+12% XP in China and Hong Kong missions.', '中國及香港任務經驗 +12%。') },
    { en: 'To heal a nation, first understand it.', zh: '欲醫國，先知國。' }, null, true),
  card('sun-5', 'sun', 5, ['china', 'hong-kong'], 1912,
    { en: 'Father of the Republic', zh: '民國國父' },
    { en: 'Revolutionary Spirit', zh: '革命精神',
      desc: { en: '15% chance to cross out a wrong option on each question (30% in China and Hong Kong missions).', zh: '每題有 15% 機會刪去一個錯誤選項（中國及香港任務為 30%）。' },
      effects: [{ kind: 'strike', value: 15 }, { kind: 'strike', value: 15, topics: ['china', 'hong-kong'] }] },
    { en: 'The revolution is not yet complete.', zh: '革命尚未成功，同志仍須努力。' },
    { kind: 'strike2', en: 'Three Principles', zh: '三民主義',
      desc: { en: 'Cross out TWO wrong options on this multiple-choice question.', zh: '在此選擇題刪去兩個錯誤選項。' } }, true),
  card('meiji-3', 'meiji', 3, ['japan'], 1868,
    { en: 'The Young Emperor', zh: '少年天皇' },
    { en: 'Charter Oath', zh: '五條御誓文', ...topicXp(['japan'], 12, '+12% XP in Japan missions.', '日本任務經驗 +12%。') },
    { en: 'Knowledge shall be sought throughout the world.', zh: '求知識於世界。' }, null, true),
  card('meiji-4', 'meiji', 4, ['japan'], 1905,
    { en: 'Emperor of a Modern Japan', zh: '近代日本天皇' },
    { en: 'Rich Country, Strong Army', zh: '富國強兵',
      desc: { en: '+2 XP for each correct answer while your combo is 3 or more. +15% Intel in Japan missions.', zh: '連擊 3 或以上時，每答對一題經驗 +2。日本任務情報 +15%。' },
      effects: [{ kind: 'comboXp', value: 2 }, { kind: 'intelPct', value: 15, topics: ['japan'] }] },
    { en: 'A modern nation, built in one lifetime.', zh: '一代之間，建成近代國家。' }, null, true),
  card('ito-4', 'ito', 4, ['japan'], 1889,
    { en: 'Architect of the Meiji Constitution', zh: '明治憲法起草者' },
    { en: 'Constitutional Draft', zh: '憲法草案',
      desc: { en: '10% chance to cross out a wrong option on each question (25% in Japan missions).', zh: '每題有 10% 機會刪去一個錯誤選項（日本任務為 25%）。' },
      effects: [{ kind: 'strike', value: 10 }, { kind: 'strike', value: 15, topics: ['japan'] }] },
    { en: 'A constitution is the foundation of a nation.', zh: '憲法乃國家之根本。' }, null, true),
  card('youde-3', 'youde', 3, ['hong-kong'], 1984,
    { en: 'Governor of Hong Kong', zh: '香港總督' },
    { en: 'Joint Declaration', zh: '聯合聲明', ...topicXp(['hong-kong'], 12, '+12% XP in Hong Kong missions.', '香港任務經驗 +12%。') },
    { en: 'I represent the people of Hong Kong.', zh: '我代表香港人。' }, null, true)
];

const released = item => RELEASED_PACKS.includes(item.pack);

// Only released packs are visible anywhere in the game (collection, recruitment, squads).
export const CHARACTERS = Object.fromEntries(Object.entries(ALL_CHARACTERS).filter(([, person]) => released(person)));
export const CARDS = ALL_CARDS.filter(released);
export const CARDS_BY_ID = Object.fromEntries(CARDS.map(item => [item.id, item]));

export const cardsOfStars = stars => CARDS.filter(item => item.stars === stars);
