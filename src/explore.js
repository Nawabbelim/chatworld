const rx = s => new RegExp(`(?<![\\p{L}])(?:${s})(?![\\p{L}])`, 'iu');
export const MOODS = {
  Romantic: rx('(?:love|luv) (?:you|u)|i ?love ?u|jaan+|pyaa?r|prem|❤️?|😘|🥰|😍'),
  Angry: rx('gus+[ao]|hate (?:you|u)|shut up|pagal che|chup|angry|irritat\\w*|bakwas|😡|🤬|😤'),
  Funny: rx('(?:ha){2,}h?|(?:he){2,}|lol+|lmao|😂|🤣'),
  Caring: rx('take care|jamyu|jami lidhu|khana khaya|tabiyat|dhyan rakh\\w*|are (?:you|u) ok\\w*|get well|su thyu|kya hua'),
  Apology: rx('sorry+|sry|maaf|my fault'),
  Missing: rx('miss(?:ing)? (?:you|u)|yaad (?:aave|aavi|aa rahi|aati)\\w*'),
  Gratitude: rx('thank\\w*|thanx|thnx|tysm|aabhar|shukriya'),
  Celebration: rx('happy (?:birthday|bday|diwali|holi|new year)|congrat\\w*|abhinandan|🎉|🎂|🥳'),
  Plans: rx('kale (?:mal\\w*|aav\\w*)|kab miloge|kyare mal\\w*|let\'?s (?:meet|go)|aavis|aavish'),
  Greetings: rx('good ?(?:morning|night)|gm|gn|shubh ratri|jai shree krishna'),
  Flirty: rx('cutie|hottie|handsome|beautiful|kiss\\w*|😉|😏|💋'),
  Jealous: rx('jealous|koni sathe|kis ke saath|who is (?:she|he)'),
  Motivational: rx('all the best|you can do|proud of you|himmat|best of luck'),
  Nostalgia: rx('remember|yaad che|yaad hai|old days|childhood'),
  Questions: rx('su|kem|kyare|kyu|kya|why|when|where|how'),
  Emotional: rx('cry\\w*|radv\\w*|dukh\\w*|sad|hurt|alone|eklu|😭|😢|🥺|💔'),
};
export function mood(name, list, i) {
  const hit = list[i].x.match(MOODS[name]);
  if (!hit) return null;
  let score = 70, why = `Contains “${hit[0]}”`;
  const near = list.slice(Math.max(0, i - 2), i + 3).filter(m => m.ref === list[i].ref);
  if (name === 'Angry' && near.some(m => MOODS.Funny.test(m.x))) { score = 30; why += ', but laughter nearby suggests teasing'; }
  return { score, why };
}
export function search(list, { q = '', sender = '', from = '', to = '' }) {
  const terms = (q.toLowerCase().match(/"[^"]+"|[^\s"]+/g) || []).map(t => t.replaceAll('"', ''));
  const start = from ? new Date(from + 'T00:00').getTime() : -Infinity;
  const end = to ? new Date(to + 'T23:59:59.999').getTime() : Infinity;
  return list.filter(m => (!sender || m.s === sender) && m.t >= start && m.t <= end
    && terms.every(t => m.x.toLowerCase().includes(t)));
}
