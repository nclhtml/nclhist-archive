// Topic progression for S4–S6: each topic is assigned to an access tier, and it
// opens for a student once that tier unlocks for their role (the same tier dates
// the superadmin already sets for the archive). Trial only.

export const PROGRESSION_ENABLED = true;

// Default order: Theme B (European history) first, then Theme A (Asian history).
export const DEFAULT_TOPIC_TIER = {
  ww1: 1,
  ww2: 2,
  'cold-war': 3,
  'economic-cooperation': 4,
  'social-cultural-cooperation': 4,
  japan: 5,
  china: 6,
  'hong-kong': 7,
  'question-type': 1
};

// Highest tier whose rule (immediate or date reached) is open for this role.
// `now` is a Hong Kong "YYYY-MM-DDTHH:mm" string, matching how dates are saved.
export function unlockedTier(tierAccess, role, now) {
  const rules = tierAccess?.[role] || {};
  let best = 0;
  for (let tier = 1; tier <= 10; tier += 1) {
    const raw = rules[String(tier)];
    const rule = typeof raw === 'string' ? { date: raw, immediate: false } : raw;
    if (rule && (rule.immediate || (rule.date && rule.date <= now))) best = Math.max(best, tier);
  }
  return best;
}

export function hkNowString(date = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Hong_Kong', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(date).map(part => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

export function tierOf(topicTier, topic) {
  return Number(topicTier?.[topic] ?? DEFAULT_TOPIC_TIER[topic] ?? 1);
}

// `maxTier === Infinity` means everything is open (administrators).
export function isTopicOpen(topicTier, maxTier, topic) {
  return tierOf(topicTier, topic) <= maxTier;
}

export function openTopics(topicTier, maxTier, topics) {
  return topics.filter(topic => isTopicOpen(topicTier, maxTier, topic));
}

// Knowledge-test topics with locked ones closed and labelled with the tier that opens them.
export function gateTopics(topics, topicTier, maxTier, tierName = tier => `Tier ${tier}`) {
  return topics.map(topic => (isTopicOpen(topicTier, maxTier, topic.id)
    ? topic
    : { ...topic, ready: false, sealed: tierName(tierOf(topicTier, topic.id)) }));
}
