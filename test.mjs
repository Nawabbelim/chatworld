import assert from 'node:assert/strict';
import { fixText, isMessageFile, parseThread, merge } from './src/parse.js';
assert.equal(fixText('\u00e2\u009d\u00a4'), '\u2764');
assert.ok(isMessageFile('your_instagram_activity/messages/inbox/a_1/message_1.json'));
assert.ok(!isMessageFile('your_instagram_activity/messages/inbox/a_1/photos/1.jpg'));
const m = (content, t) => ({ sender_name: 'A', timestamp_ms: t, content });
const r = parseThread(JSON.stringify({ title: 'T', thread_path: 'inbox/a_1', messages:
  [m('hello', 2), m('hello', 2), m('A sent an attachment.', 1), { sender_name: 'A', timestamp_ms: 3, photos: [] }] }));
assert.equal(r.messages.length, 2);
assert.equal(merge([], r.messages).added, 2);
assert.equal(merge(r.messages, r.messages).added, 0);
console.log('All tests passed');
const { search, mood } = await import('./src/explore.js');
const l = [{ x: 'I love this food', s: 'A', t: 1, ref: 1 }, { x: 'i hate you', s: 'B', t: 2, ref: 1 }, { x: 'hahaha', s: 'A', t: 3, ref: 1 }];
assert.equal(mood('Romantic', l, 0), null);
assert.equal(mood('Angry', l, 1).score, 30);
assert.equal(search(l, { q: '"love this"' }).length, 1);
console.log('Explore tests passed');
