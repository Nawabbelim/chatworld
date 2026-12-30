// Everything saved is encrypted with a key made from your passphrase. The passphrase is never stored.
const enc = new TextEncoder(), dec = new TextDecoder();
let dbPromise;
const open = () => dbPromise ||= new Promise((ok, no) => {
  const r = indexedDB.open('chat-universe', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
async function run(mode, fn) {
  const db = await open();
  return new Promise((ok, no) => {
    const tx = db.transaction('kv', mode), req = fn(tx.objectStore('kv'));
    tx.oncomplete = () => ok(req.result); tx.onerror = tx.onabort = () => no(tx.error);
  });
}
const get = k => run('readonly', s => s.get(k));

async function seal(key, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(value)));
  return { iv, data };
}
const unseal = async (key, box) => JSON.parse(dec.decode(
  await crypto.subtle.decrypt({ name: 'AES-GCM', iv: box.iv }, key, box.data)));

async function derive(pass, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export const hasVault = async () => !!(await get('vault'));
export async function unlock(pass) {
  const v = await get('vault');
  const salt = v?.salt || crypto.getRandomValues(new Uint8Array(16));
  const key = await derive(pass, salt);
  if (v) await unseal(key, v.check); // throws when the passphrase is wrong
  else {
    const check = await seal(key, 'ok');
    await run('readwrite', s => s.add({ salt, check }, 'vault'));
  }
  return key;
}
async function hash(id) {
  const { salt } = await get('vault'); // hides chat names in record keys
  const h = await crypto.subtle.digest('SHA-256', new Uint8Array([...salt, ...enc.encode(id)]));
  return btoa(String.fromCharCode(...new Uint8Array(h)));
}
export async function loadMessages(key, ref) {
  const box = await get('c:' + ref);
  return box ? unseal(key, box) : [];
}
export async function listChats(key) {
  const keys = await run('readonly', s => s.getAllKeys(IDBKeyRange.bound('m:', 'm:\uffff')));
  return Promise.all(keys.map(async k => unseal(key, await get(k))));
}
export async function saveChat(key, ref, meta, messages) {
  const [m, c] = [await seal(key, meta), await seal(key, messages)];
  await run('readwrite', s => { s.put(c, 'c:' + ref); return s.put(m, 'm:' + ref); });
}
export const refFor = hash;
export const wipe = () => run('readwrite', s => s.clear());
export const deleteChats = refs => run('readwrite', s => {
  let r;
  for (const ref of refs) { s.delete('c:' + ref); r = s.delete('m:' + ref); }
  return r;
});
export async function loadHidden(key) {
  const box = await get('hidden');
  return box ? unseal(key, box) : [];
}
export async function saveHidden(key, list) {
  const box = await seal(key, list);
  await run('readwrite', s => s.put(box, 'hidden'));
}
export async function loadImports(key) {
  const box = await get('imports');
  return box ? unseal(key, box) : [];
}
export async function saveImport(key, entry) {
  const list = (await loadImports(key)).filter(x => x.id !== entry.id);
  const box = await seal(key, [entry, ...list]);
  await run('readwrite', s => s.put(box, 'imports'));
}
