// Holds the messages off the screen thread, so clicks stay responsive.
import { listChats, loadMessages, loadHidden, saveHidden } from './vault.js';
import { MOODS, mood, search } from './explore.js';
const NAMES = Object.keys(MOODS), ANY = new RegExp(NAMES.map(n => MOODS[n].source).join('|'), 'iu');
const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
let all = [], chats = [], hidden = new Set(), key, cache = new Map();
const idOf = m => `${m.ref}|${m.t}|${m.s}|${m.x}`;
const row = m => ({ s: m.s, t: m.t, x: m.x, i: m.i, ref: m.ref, title: chats.get(m.ref).title });
const top = (map, n = 12) => [...map].sort((a, b) => b[1] - a[1]).slice(0, n);
const add = (map, k) => map.set(k, (map.get(k) || 0) + 1);
function remember(k, make) {
  if (!cache.has(k)) { if (cache.size > 20) cache.clear(); cache.set(k, make()); }
  return cache.get(k);
}
function filter(f) {
  return remember(JSON.stringify([f.refs, f.senders, f.q, f.from, f.to, f.moods]), () => {
    const refs = new Set(f.refs), who = new Set(f.senders);
    const bits = (f.moods || []).map(n => [n, 1 << NAMES.indexOf(n)]);
    return search(all, f).filter(m => refs.has(m.ref) && (!who.size || who.has(m.s))
      && (!bits.length || bits.some(([n, b]) => m.b & b && !hidden.has(`${n}|${idOf(m)}`))));
  });
}
function stats(list) {
  const people = new Map(), starts = new Map(), months = new Map(), hours = new Map(), words = new Map(), emojis = new Map(), days = new Map();
  const last = new Map();
  let silence = 0, streak = 0, best = 0, prevDay = null;
  for (const m of list) {
    const d = new Date(m.t), before = last.get(m.ref);
    add(people, m.s);
    if (!before || m.t - before > 21600000) add(starts, m.s);
    if (before) silence = Math.max(silence, m.t - before);
    last.set(m.ref, m.t);
    add(months, d.getFullYear() * 12 + d.getMonth());
    add(hours, `${d.getHours()}:00`);
    const day = Math.floor((m.t - d.getTimezoneOffset() * 60000) / 86400000);
    if (day !== prevDay) { streak = day === prevDay + 1 ? streak + 1 : 1; best = Math.max(best, streak); prevDay = day; }
    add(days, day);
    for (const w of m.x.toLowerCase().match(/\p{L}{3,}/gu) || []) add(words, w);
    for (const e of m.x.match(/\p{Extended_Pictographic}/gu) || []) add(emojis, e);
  }
  return { total: list.length, streak: best, silence: Math.floor(silence / 86400000), sections: {
    'Messages by person': top(people), 'Who started talking': top(starts), 'Busiest months': top(months).map(([k, n]) => [`${MONTHS[k % 12]} ${Math.floor(k / 12)}`, n]),
    'Biggest days': top(days, 8).map(([k, n]) => [new Date(k * 86400000).toLocaleDateString('en', { timeZone: 'UTC', dateStyle: 'medium' }), n]), 'Busiest hours': top(hours, 6), 'Top words': top(words), 'Top emojis': top(emojis),
  } };
}
const actions = {
  async init(k) {
    key = k;
    const metas = await listChats(key), total = metas.reduce((n, c) => n + c.count, 0);
    hidden = new Set(await loadHidden(key));
    chats = new Map(); all = [];
    let done = 0;
    for (const meta of metas) {
      postMessage({ label: `Opening ${meta.title}`, progress: done / (total || 1) });
      const list = await loadMessages(key, meta.ref);
      list.forEach((m, i) => {
        m.ref = meta.ref; m.i = i; m.b = 0;
        if (ANY.test(m.x)) NAMES.forEach((n, j) => { if (MOODS[n].test(m.x)) m.b |= 1 << j; });
        all.push(m);
        if (++done % 20000 === 0) postMessage({ label: 'Sorting moods', progress: done / total });
      });
      chats.set(meta.ref, { ...meta, list });
    }
    all.sort((a, b) => a.t - b.t);
    const refs = [...metas].sort((a, b) => b.last - a.last).map(c => c.ref);
    postMessage({ label: 'Preparing statistics', progress: 0.99 });
    actions.stats({ refs, senders: [], from: '', to: '', q: '', moods: [] });
    return { chats: metas.sort((a, b) => b.last - a.last), moods: NAMES, senders: [...new Set(all.map(m => m.s))],
      years: [...new Set(all.map(m => new Date(m.t).getFullYear()))].reverse() };
  },
  query(f) {
    const list = filter(f), rows = [];
    for (let n = f.offset || 0; n < Math.min(list.length, (f.offset || 0) + 50); n++) {
      const m = list[f.newest ? list.length - 1 - n : n];
      const name = f.moods?.find(x => m.b & (1 << NAMES.indexOf(x)));
      rows.push({ ...row(m), ...(name && { name, ...mood(name, chats.get(m.ref).list, m.i) }) });
    }
    return { total: list.length, rows };
  },
  random(f) { const list = filter(f); return list.length ? row(list[Math.floor(Math.random() * list.length)]) : null; },
  context({ ref, i }) { return chats.get(ref).list.slice(Math.max(0, i - 4), i + 5).map(row); },
  async exclude({ name, m }) { hidden.add(`${name}|${idOf(m)}`); cache.clear(); await saveHidden(key, [...hidden]); },
  slice({ ref, at, count, date }) {
    const list = chats.get(ref).list;
    if (date) { const t = new Date(date + 'T00:00').getTime(), i = list.findIndex(m => m.t >= t); at = i < 0 ? list.length : i + 1; }
    const end = at ?? list.length;
    return { at: end, total: list.length, rows: list.slice(Math.max(0, end - count), end).map(row) };
  },
  stats(f) { return remember('s' + JSON.stringify(f), () => stats(filter(f))); },
  person({ refs, name }) {
    const list = filter({ refs }), mine = [], waits = [], prev = new Map(), grid = {};
    let longest = 0;
    for (const m of list) {
      const p = prev.get(m.ref); prev.set(m.ref, m);
      if (m.s !== name) continue;
      mine.push(m); longest = Math.max(longest, m.x.length);
      if (p && p.s !== name && m.t - p.t < 21600000) waits.push(m.t - p.t);
      const d = new Date(m.t);
      (grid[d.getFullYear()] ||= Array(12).fill(0))[d.getMonth()]++;
    }
    waits.sort((a, b) => a - b);
    return { count: mine.length, first: mine[0]?.t, latest: mine.at(-1)?.t, longest, grid,
      reply: waits.length ? (waits[waits.length >> 1] / 60000).toFixed(1) : 'n/a', emoji: stats(mine).sections['Top emojis'][0]?.[0] || 'none' };
  },
  game({ refs }) {
    const list = filter({ refs }), today = new Date();
    let q = null;
    for (let n = 0; n < 50 && list.length; n++) { q = list[Math.floor(Math.random() * list.length)]; if (q.x.length > 12) break; }
    const past = remember('d' + refs, () => list.filter(m => { const d = new Date(m.t); return d.getDate() === today.getDate() && d.getMonth() === today.getMonth() && d.getFullYear() < today.getFullYear(); }).slice(-30).map(row));
    return { q: q && row(q), options: q ? [...new Set(chats.get(q.ref).list.map(m => m.s))] : [], past };
  },
};
onmessage = async ({ data: { id, type, args } }) => {
  try { postMessage({ id, result: await actions[type](args) }); }
  catch (e) { postMessage({ id, error: e.message }); }
};
