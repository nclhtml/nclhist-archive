// Source Interrogation: a curated trial set of written historical sources.
// Each source is split into clauses that students tap as evidence.
// Tasks follow DSE Paper 1 skills: message, evidence, provenance, inference.

export const SOURCES = [
  {
    id: 'iron-curtain',
    topic: 'cold-war',
    title: { en: 'A speech in Fulton, Missouri (1946)', zh: '密蘇里州富爾頓的演說（1946）' },
    provenance: { en: 'Winston Churchill, former British Prime Minister, speaking in the USA, March 1946.', zh: '前英國首相邱吉爾，1946 年 3 月於美國發表的演說。' },
    clauses: [
      { en: 'From Stettin in the Baltic to Trieste in the Adriatic,', zh: '從波羅的海的斯德丁到亞得里亞海的的里雅斯特，' },
      { en: 'an iron curtain has descended across the Continent.', zh: '一道鐵幕已經在歐洲大陸落下。' },
      { en: 'Behind that line lie all the capitals of the ancient states of Central and Eastern Europe.', zh: '這條線後面是中歐和東歐古老國家的所有首都。' },
      { en: 'All these famous cities lie in what I must call the Soviet sphere,', zh: '這些名城都位於我必須稱之為蘇聯勢力範圍之內，' },
      { en: 'and all are subject to a very high and increasing measure of control from Moscow.', zh: '而且全都受到莫斯科高度及日益加強的控制。' }
    ],
    tasks: [
      { type: 'message',
        prompt: { en: 'What is the main message of the source?', zh: '資料的主要信息是甚麼？' },
        options: [
          { en: 'Europe is now divided, and Eastern Europe is coming under Soviet control.', zh: '歐洲已被分裂，東歐正受蘇聯控制。' },
          { en: 'The Soviet Union and Britain should form a military alliance.', zh: '蘇聯與英國應組成軍事同盟。' },
          { en: 'Eastern European states have chosen to join the Soviet Union freely.', zh: '東歐國家自願加入蘇聯。' },
          { en: 'The Second World War has not yet ended in Europe.', zh: '第二次世界大戰在歐洲仍未結束。' }
        ],
        answer: 0 },
      { type: 'evidence',
        prompt: { en: 'Tap the part of the source that best shows Soviet CONTROL over Eastern Europe.', zh: '點選最能顯示蘇聯「控制」東歐的部分。' },
        answer: [4] },
      { type: 'provenance',
        prompt: { en: 'What was Churchill most likely trying to do in this speech?', zh: '邱吉爾發表這篇演說最可能的目的是甚麼？' },
        options: [
          { en: 'Warn the USA and the West about Soviet expansion.', zh: '警告美國及西方提防蘇聯擴張。' },
          { en: 'Praise Stalin for liberating Eastern Europe.', zh: '讚揚史太林解放東歐。' },
          { en: 'Announce Britain’s withdrawal from Europe.', zh: '宣佈英國退出歐洲事務。' }
        ],
        answer: 0 },
      { type: 'stance',
        prompt: { en: 'Does this source support the view that the Cold War began because of Soviet expansion in Europe?', zh: '資料是否支持「冷戰源於蘇聯在歐洲擴張」這個觀點？' },
        options: [
          { en: 'Yes — it describes increasing Soviet control behind an "iron curtain".', zh: '是──資料描述蘇聯在「鐵幕」後日益加強控制。' },
          { en: 'No — it blames the USA for dividing Europe.', zh: '否──資料指責美國分裂歐洲。' },
          { en: 'It cannot be used at all, because Churchill was British.', zh: '完全不能使用，因為邱吉爾是英國人。' }
        ],
        answer: 0 }
    ]
  },
  {
    id: 'fourteen-points',
    topic: 'ww1',
    title: { en: 'The Fourteen Points (1918)', zh: '十四點和平原則（1918）' },
    provenance: { en: 'US President Woodrow Wilson, speech to Congress, January 1918.', zh: '美國總統威爾遜，1918 年 1 月向國會發表的演說。' },
    clauses: [
      { en: 'Open covenants of peace, openly arrived at,', zh: '公開訂立的和平條約，' },
      { en: 'after which there shall be no private international understandings of any kind.', zh: '此後不得有任何秘密的國際協議。' },
      { en: 'Armaments shall be reduced to the lowest point consistent with domestic safety.', zh: '各國軍備應裁減至足以保障國內安全的最低限度。' },
      { en: 'A general association of nations must be formed', zh: '必須成立一個普遍的國際聯合組織，' },
      { en: 'for the purpose of affording mutual guarantees of political independence and territorial integrity to great and small states alike.', zh: '以互相保證大小國家同樣享有政治獨立及領土完整。' }
    ],
    tasks: [
      { type: 'message',
        prompt: { en: 'What is the main message of the source?', zh: '資料的主要信息是甚麼？' },
        options: [
          { en: 'Future peace should be kept by openness, disarmament and an international organisation.', zh: '日後應以公開外交、裁軍及國際組織維持和平。' },
          { en: 'Germany must be punished severely for causing the war.', zh: '德國須為引發戰爭受到嚴懲。' },
          { en: 'The USA should build the largest navy in the world.', zh: '美國應建立世界最強大的海軍。' }
        ],
        answer: 0 },
      { type: 'evidence',
        prompt: { en: 'Tap the part of the source that proposes what later became the League of Nations.', zh: '點選提出日後成為「國際聯盟」構想的部分。' },
        answer: [3, 4] },
      { type: 'provenance',
        prompt: { en: 'Which statement about the source is correct?', zh: '以下哪項有關資料的描述正確？' },
        options: [
          { en: 'It is a primary source: a speech made by Wilson in 1918.', zh: '它是原始資料：威爾遜於 1918 年發表的演說。' },
          { en: 'It is a secondary source written by a modern historian.', zh: '它是現代史家撰寫的二手資料。' },
          { en: 'It is the final text of the Treaty of Versailles.', zh: '它是《凡爾賽和約》的正式條文。' }
        ],
        answer: 0 },
      { type: 'stance',
        prompt: { en: 'Point 1 opposes "private international understandings". Which pre-war practice is it criticising?', zh: '第一點反對「秘密國際協議」。它批評的是戰前哪種做法？' },
        options: [
          { en: 'Secret diplomacy and alliances, which helped drag powers into war.', zh: '秘密外交及同盟，令列強捲入戰爭。' },
          { en: 'Colonial trade between Britain and India.', zh: '英國與印度之間的殖民地貿易。' },
          { en: 'The use of conscription in France.', zh: '法國實行徵兵制。' }
        ],
        answer: 0 }
    ]
  },
  {
    id: 'charter-oath',
    topic: 'japan',
    title: { en: 'The Charter Oath (1868)', zh: '五條御誓文（1868）' },
    provenance: { en: 'Proclaimed in the name of the young Emperor Meiji, April 1868.', zh: '1868 年 4 月以年輕的明治天皇名義頒佈。' },
    clauses: [
      { en: 'Deliberative assemblies shall be widely established and all matters decided by public discussion.', zh: '廣興會議，萬機決於公論。' },
      { en: 'All classes, high and low, shall unite in vigorously carrying out the affairs of state.', zh: '上下一心，盛行經綸。' },
      { en: 'Evil customs of the past shall be broken off.', zh: '破舊來之陋習。' },
      { en: 'Knowledge shall be sought throughout the world', zh: '求知識於世界，' },
      { en: 'so as to strengthen the foundations of imperial rule.', zh: '大振皇基。' }
    ],
    tasks: [
      { type: 'message',
        prompt: { en: 'What is the main message of the source?', zh: '資料的主要信息是甚麼？' },
        options: [
          { en: 'Japan will reform and learn from the world to strengthen the Emperor’s rule.', zh: '日本會改革並向世界學習，以鞏固天皇統治。' },
          { en: 'Japan will close its ports to foreigners again.', zh: '日本將再次鎖國。' },
          { en: 'Japan will become a republic without an emperor.', zh: '日本將成為沒有天皇的共和國。' }
        ],
        answer: 0 },
      { type: 'evidence',
        prompt: { en: 'Tap the part that shows Japan intended to learn from the West.', zh: '點選顯示日本打算向西方學習的部分。' },
        answer: [3] },
      { type: 'provenance',
        prompt: { en: 'Why would the new government issue this oath in the Emperor’s name?', zh: '新政府為何以天皇名義頒佈誓文？' },
        options: [
          { en: 'To give the reforms authority and win support for the new government.', zh: '令改革具權威，爭取支持新政府。' },
          { en: 'Because the Emperor personally wrote every reform law.', zh: '因為天皇親自撰寫每一條改革法律。' },
          { en: 'To show that the Tokugawa shogun was still in charge.', zh: '以顯示德川幕府仍然掌權。' }
        ],
        answer: 0 },
      { type: 'stance',
        prompt: { en: 'Does the source show that the Meiji reforms aimed ONLY at Westernisation?', zh: '資料是否顯示明治改革「只」以西化為目的？' },
        options: [
          { en: 'No — learning from the world was a means to strengthen imperial rule.', zh: '否──向世界學習是鞏固皇權的手段。' },
          { en: 'Yes — it says nothing about the Emperor.', zh: '是──資料完全沒有提及天皇。' },
          { en: 'Yes — it rejects all Japanese traditions.', zh: '是──資料否定所有日本傳統。' }
        ],
        answer: 0 }
    ]
  },
  {
    id: 'sun-will',
    topic: 'china',
    title: { en: 'Sun Yat-sen’s will (1925)', zh: '孫中山遺囑（1925）' },
    provenance: { en: 'Political will of Sun Yat-sen, signed shortly before his death in Beijing, March 1925.', zh: '孫中山政治遺囑，1925 年 3 月在北京逝世前簽署。' },
    clauses: [
      { en: 'For forty years I have devoted myself to the cause of the national revolution,', zh: '余致力國民革命凡四十年，' },
      { en: 'the aim of which is to win freedom and equality for China.', zh: '其目的在求中國之自由平等。' },
      { en: 'The people must be awakened,', zh: '必須喚起民眾，' },
      { en: 'and we must unite with those peoples of the world who treat us on an equal footing.', zh: '及聯合世界上以平等待我之民族，共同奮鬥。' },
      { en: 'The revolution is not yet completed.', zh: '現在革命尚未成功。' }
    ],
    tasks: [
      { type: 'message',
        prompt: { en: 'What is the main message of the source?', zh: '資料的主要信息是甚麼？' },
        options: [
          { en: 'The revolution to make China free and equal must continue after Sun’s death.', zh: '孫中山死後，爭取中國自由平等的革命仍須繼續。' },
          { en: 'China’s revolution has fully succeeded.', zh: '中國革命已完全成功。' },
          { en: 'China should end all contact with foreign countries.', zh: '中國應與所有外國斷絕來往。' }
        ],
        answer: 0 },
      { type: 'evidence',
        prompt: { en: 'Tap the part that shows the revolution was unfinished.', zh: '點選顯示革命尚未完成的部分。' },
        answer: [4] },
      { type: 'provenance',
        prompt: { en: 'Why is this source valuable for studying the Guomindang after 1925?', zh: '為何此資料對研究 1925 年後的國民黨有價值？' },
        options: [
          { en: 'It set out the goals that Sun’s followers claimed to continue.', zh: '它列出孫中山追隨者聲稱要延續的目標。' },
          { en: 'It describes events that happened after 1949.', zh: '它描述 1949 年後發生的事件。' },
          { en: 'It was written by a foreign journalist.', zh: '它由外國記者撰寫。' }
        ],
        answer: 0 },
      { type: 'stance',
        prompt: { en: '"Unite with peoples who treat us on an equal footing" most likely refers to opposing…', zh: '「聯合以平等待我之民族」最可能是反對……' },
        options: [
          { en: 'The unequal treaties imposed by foreign powers.', zh: '列強強加的不平等條約。' },
          { en: 'The 1911 Revolution.', zh: '辛亥革命。' },
          { en: 'The Three Principles of the People.', zh: '三民主義。' }
        ],
        answer: 0 }
    ]
  },
  {
    id: 'hk-population',
    topic: 'hong-kong',
    title: { en: 'Hong Kong’s population, 1945–1961', zh: '香港人口，1945–1961' },
    provenance: { en: 'Population figures based on Hong Kong government estimates and the 1961 census.', zh: '根據香港政府估算及 1961 年人口普查的數字。' },
    clauses: [
      { en: '1945 (estimate): about 600,000', zh: '1945 年（估算）：約 60 萬' },
      { en: '1947 (estimate): about 1,750,000', zh: '1947 年（估算）：約 175 萬' },
      { en: '1950 (estimate): about 2,200,000', zh: '1950 年（估算）：約 220 萬' },
      { en: '1961 (census): about 3,130,000', zh: '1961 年（普查）：約 313 萬' }
    ],
    tasks: [
      { type: 'message',
        prompt: { en: 'What trend does the source show?', zh: '資料顯示甚麼趨勢？' },
        options: [
          { en: 'Hong Kong’s population grew rapidly after the Second World War.', zh: '二戰後香港人口急速增長。' },
          { en: 'Hong Kong’s population fell after 1945.', zh: '1945 年後香港人口下降。' },
          { en: 'Hong Kong’s population stayed roughly the same.', zh: '香港人口大致維持不變。' }
        ],
        answer: 0 },
      { type: 'evidence',
        prompt: { en: 'Tap the period with the sharpest rise in the shortest time.', zh: '點選在最短時間內升幅最大的時期。' },
        answer: [1] },
      { type: 'provenance',
        prompt: { en: 'Why should the 1945–1950 figures be used with some caution?', zh: '為何使用 1945–1950 年的數字要小心？' },
        options: [
          { en: 'They are estimates, not full census counts.', zh: '它們是估算，並非完整的人口普查數字。' },
          { en: 'They were invented by students.', zh: '它們由學生虛構。' },
          { en: 'They only count British residents.', zh: '它們只計算英國居民。' }
        ],
        answer: 0 },
      { type: 'stance',
        prompt: { en: 'Using your own knowledge, what best explains the rise between 1945 and 1950?', zh: '運用你的知識，以下哪項最能解釋 1945 至 1950 年的增長？' },
        options: [
          { en: 'Returning residents after the Japanese occupation and refugees fleeing the Chinese Civil War.', zh: '日佔結束後居民回流，以及逃避國共內戰的難民湧入。' },
          { en: 'A sudden rise in the birth rate alone.', zh: '單純出生率突然上升。' },
          { en: 'Immigration from Europe.', zh: '來自歐洲的移民。' }
        ],
        answer: 0 }
    ]
  },
  {
    id: 'peace-for-our-time',
    topic: 'ww2',
    title: { en: 'Return from Munich (1938)', zh: '從慕尼黑歸來（1938）' },
    provenance: { en: 'Neville Chamberlain, British Prime Minister, speaking in London after the Munich Agreement, 30 September 1938.', zh: '英國首相張伯倫，1938 年 9 月 30 日簽訂《慕尼黑協定》後在倫敦的講話。' },
    clauses: [
      { en: 'We regard the agreement signed last night', zh: '我們視昨晚簽訂的協議' },
      { en: 'as symbolic of the desire of our two peoples never to go to war with one another again.', zh: '象徵兩國人民希望永不再彼此交戰。' },
      { en: 'I believe it is peace for our time.', zh: '我相信這是我們這一代的和平。' },
      { en: 'Go home and get a nice quiet sleep.', zh: '回家好好睡一覺吧。' }
    ],
    tasks: [
      { type: 'message',
        prompt: { en: 'What is the main message of the source?', zh: '資料的主要信息是甚麼？' },
        options: [
          { en: 'Chamberlain believed the Munich Agreement had secured lasting peace with Germany.', zh: '張伯倫相信《慕尼黑協定》已確保與德國持久和平。' },
          { en: 'Chamberlain was preparing Britain for immediate war.', zh: '張伯倫正為英國即將開戰作準備。' },
          { en: 'Britain had defeated Germany.', zh: '英國已擊敗德國。' }
        ],
        answer: 0 },
      { type: 'evidence',
        prompt: { en: 'Tap the part that best shows Chamberlain’s confidence in peace.', zh: '點選最能顯示張伯倫對和平充滿信心的部分。' },
        answer: [2] },
      { type: 'provenance',
        prompt: { en: 'Which policy does this source reflect?', zh: '資料反映了哪一種政策？' },
        options: [
          { en: 'Appeasement', zh: '綏靖政策' },
          { en: 'Containment', zh: '圍堵政策' },
          { en: 'Collective security through NATO', zh: '透過北約實現集體安全' }
        ],
        answer: 0 },
      { type: 'stance',
        prompt: { en: 'With hindsight, was Chamberlain’s judgement in the source correct?', zh: '事後看來，資料中張伯倫的判斷正確嗎？' },
        options: [
          { en: 'No — Germany occupied the rest of Czechoslovakia in March 1939 and invaded Poland that September.', zh: '不正確──德國於 1939 年 3 月佔領捷克其餘地區，同年 9 月入侵波蘭。' },
          { en: 'Yes — Britain and Germany never fought each other.', zh: '正確──英德兩國從未交戰。' },
          { en: 'Yes — the Munich Agreement created the United Nations.', zh: '正確──《慕尼黑協定》促成聯合國成立。' }
        ],
        answer: 0 }
    ]
  },
  {
    id: 'marshall',
    topic: 'economic-cooperation',
    title: { en: 'The Marshall Plan speech (1947)', zh: '馬歇爾計劃演說（1947）' },
    provenance: { en: 'George Marshall, US Secretary of State, speech at Harvard University, June 1947.', zh: '美國國務卿馬歇爾，1947 年 6 月於哈佛大學的演說。' },
    clauses: [
      { en: 'Our policy is directed not against any country or doctrine', zh: '我們的政策並非針對任何國家或主義，' },
      { en: 'but against hunger, poverty, desperation and chaos.', zh: '而是針對飢餓、貧窮、絕望與混亂。' },
      { en: 'Its purpose should be the revival of a working economy in the world', zh: '其目的應是復興世界上運作良好的經濟，' },
      { en: 'so as to permit the emergence of political and social conditions in which free institutions can exist.', zh: '使自由制度得以存在的政治及社會條件能夠出現。' }
    ],
    tasks: [
      { type: 'message',
        prompt: { en: 'What does the source say the aim of US aid is?', zh: '資料指美國援助的目的是甚麼？' },
        options: [
          { en: 'To revive Europe’s economy and so support free institutions.', zh: '復興歐洲經濟，從而支持自由制度。' },
          { en: 'To punish Germany for the war.', zh: '懲罰德國發動戰爭。' },
          { en: 'To create a single European army.', zh: '建立單一的歐洲軍隊。' }
        ],
        answer: 0 },
      { type: 'evidence',
        prompt: { en: 'Tap the part that hints the plan also had a POLITICAL purpose.', zh: '點選暗示計劃亦有「政治」目的的部分。' },
        answer: [3] },
      { type: 'provenance',
        prompt: { en: 'Why might the speech say the policy is "not against any country"?', zh: '演說為何說政策「並非針對任何國家」？' },
        options: [
          { en: 'To present the aid as humanitarian and avoid looking anti-Soviet.', zh: '將援助塑造成人道援助，避免顯得反蘇。' },
          { en: 'Because the USA had no interest in Europe.', zh: '因為美國對歐洲毫無興趣。' },
          { en: 'Because the USSR had already accepted the aid.', zh: '因為蘇聯已接受援助。' }
        ],
        answer: 0 },
      { type: 'stance',
        prompt: { en: 'Does this source alone prove the Marshall Plan had no link to containing communism?', zh: '單憑此資料能否證明馬歇爾計劃與圍堵共產主義無關？' },
        options: [
          { en: 'No — it is the US government’s own public claim, and "free institutions" hints at political aims.', zh: '不能──這是美國政府的公開說法，而「自由制度」暗示政治目的。' },
          { en: 'Yes — Marshall says it is not against any doctrine.', zh: '能──馬歇爾說它不針對任何主義。' }
        ],
        answer: 0 }
    ]
  },
  {
    id: 'unesco',
    topic: 'social-cultural-cooperation',
    title: { en: 'The UNESCO Constitution (1945)', zh: '《聯合國教科文組織組織法》（1945）' },
    provenance: { en: 'Preamble to the Constitution of UNESCO, adopted in London, November 1945.', zh: '1945 年 11 月於倫敦通過的聯合國教科文組織組織法序言。' },
    clauses: [
      { en: 'Since wars begin in the minds of men,', zh: '戰爭起源於人之思想，' },
      { en: 'it is in the minds of men that the defences of peace must be constructed.', zh: '故務需於人之思想中築起保衛和平之屏障。' },
      { en: 'Ignorance of each other’s ways and lives', zh: '對彼此習俗和生活的無知，' },
      { en: 'has been a common cause of suspicion and mistrust between peoples.', zh: '一直是各民族之間猜疑與互不信任的共同原因。' }
    ],
    tasks: [
      { type: 'message',
        prompt: { en: 'What is the main message of the source?', zh: '資料的主要信息是甚麼？' },
        options: [
          { en: 'Peace can be built through education and understanding between peoples.', zh: '可透過教育和各民族的互相了解建立和平。' },
          { en: 'Peace depends mainly on stronger armies.', zh: '和平主要依靠更強大的軍隊。' },
          { en: 'Trade agreements are the only way to prevent war.', zh: '貿易協議是防止戰爭的唯一方法。' }
        ],
        answer: 0 },
      { type: 'evidence',
        prompt: { en: 'Tap the part that gives a CAUSE of mistrust between peoples.', zh: '點選指出各民族互不信任「原因」的部分。' },
        answer: [2] },
      { type: 'provenance',
        prompt: { en: 'Why was this view especially persuasive in 1945?', zh: '為何這個觀點在 1945 年特別有說服力？' },
        options: [
          { en: 'The world had just seen how propaganda and hatred fuelled the Second World War.', zh: '世人剛目睹宣傳及仇恨如何助長第二次世界大戰。' },
          { en: 'The Cold War had already ended.', zh: '冷戰已經結束。' },
          { en: 'There had been no war for a century.', zh: '世界已一百年沒有戰爭。' }
        ],
        answer: 0 },
      { type: 'stance',
        prompt: { en: 'Which kind of international cooperation does the source support?', zh: '資料支持哪一類國際合作？' },
        options: [
          { en: 'Social and cultural cooperation (education, science, culture).', zh: '社會及文化合作（教育、科學、文化）。' },
          { en: 'Military cooperation only.', zh: '只限軍事合作。' },
          { en: 'No cooperation — each nation should stay isolated.', zh: '不合作──各國應保持孤立。' }
        ],
        answer: 0 }
    ]
  }
];

export const SOURCE_TASK_LABEL = {
  message: { en: 'Message', zh: '信息' },
  evidence: { en: 'Evidence', zh: '證據' },
  provenance: { en: 'Provenance', zh: '出處' },
  stance: { en: 'Inference', zh: '推論' }
};
