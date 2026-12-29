// Instagram writes UTF-8 bytes as separate characters; turn them back into text.
export function fixText(s = '') {
  if (/[^\u0000-\u00ff]/.test(s)) return s;
  try { return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(s, c => c.charCodeAt(0))); }
  catch { return s; }
}
export const isMessageFile = p => /(^|\/)messages\/[^/]+\/[^/]+\/message_\d+\.json$/.test(p);
const NOTICE = /(sent an attachment\.$|^Reacted .+ to your message ?$|^Liked a message$)/;

export function parseThread(json, path = '') {
  const data = JSON.parse(json);
  if (!Array.isArray(data.messages)) throw new Error('This is not an Instagram message file.');
  const messages = [];
  for (const m of data.messages) {
    const text = fixText(m.content);
    if (!text || NOTICE.test(text)) continue; // photos, videos, reels and notices are skipped
    messages.push({ s: fixText(m.sender_name), t: m.timestamp_ms, x: text });
  }
  const folder = path.split('/').slice(-2, -1)[0];
  const id = data.thread_path?.split('/').pop() || folder || data.title;
  return { id, title: fixText(data.title) || id, messages };
}

// Removes messages already saved, but keeps real repeats within one file.
export function merge(old, incoming) {
  const key = m => JSON.stringify([m.s, m.t, m.x]);
  const seen = new Map();
  for (const m of old) seen.set(key(m), (seen.get(key(m)) || 0) + 1);
  const added = incoming.filter(m => {
    const n = seen.get(key(m));
    if (n) seen.set(key(m), n - 1);
    return !n;
  });
  return { all: [...old, ...added].sort((a, b) => a.t - b.t), added: added.length };
}
