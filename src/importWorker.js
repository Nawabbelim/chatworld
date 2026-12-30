import { BlobReader, TextWriter, ZipReader, configure } from '@zip.js/zip.js';
import { isMessageFile, parseThread, merge } from './parse.js';
import { loadMessages, saveChat, refFor, saveImport } from './vault.js';
configure({ useWebWorkers: false });

self.onmessage = async ({ data: { files, key } }) => {
  let added = 0, done = 0;
  const errors = [];
  const chats = new Map(), seen = new Set(), zips = [];
  const rows = files.map(f => ({ id: `${f.name}|${f.size}`, name: f.name, size: f.size, status: 'Waiting', total: 0, done: 0, failed: 0 }));
  const report = () => self.postMessage({ files: rows });
  report();
  const queue = (path, name, read, row) => {
    if (seen.has(path)) return;
    seen.add(path);
    if (!chats.has(name)) chats.set(name, []);
    chats.get(name).push({ path, read, row });
    row.total++;
  };
  for (const [n, file] of files.entries()) {
    const row = rows[n];
    try {
      if (file.name.endsWith('.json')) { queue(file.name, file.name, () => file.text(), row); continue; }
      const zip = new ZipReader(new BlobReader(file)); zips.push(zip); // reads pieces, never the whole ZIP
      const entries = (await zip.getEntries()).filter(e => isMessageFile(e.filename));
      if (!entries.length) errors.push(`${file.name}: no JSON message files found`);
      for (const e of entries) queue(e.filename, e.filename.split('/').at(-2), () => e.getData(new TextWriter()), row);
    } catch (err) { row.status = 'Failed'; errors.push(`${file.name}: ${err.message}`); report(); }
  }
  for (const parts of chats.values()) { // each chat is encrypted and saved once
    let title, id; const messages = [];
    for (const part of parts) {
      part.row.status = 'Importing now'; report();
      try {
        const t = parseThread(await part.read(), part.path);
        ({ title, id } = t);
        for (const m of t.messages) messages.push(m);
      } catch (err) { part.row.failed++; errors.push(`${part.path}: ${err.message}`); }
      self.postMessage({ status: `Reading file ${++done} of ${seen.size}`, progress: done / seen.size });
    }
    if (id) {
    const ref = await refFor(id), r = merge(await loadMessages(key, ref), messages);
    if (r.all.length) await saveChat(key, ref, { ref, title, count: r.all.length, last: r.all.at(-1).t }, r.all);
    added += r.added;
    }
    for (const { row } of parts) { // counted only after the chat is saved
      if (++row.done < row.total) continue;
      row.status = row.failed ? 'Imported with errors' : 'Imported';
      await saveImport(key, { id: row.id, name: row.name, size: row.size, status: row.status, date: Date.now() });
    }
    report();
  }
  for (const zip of zips) await zip.close();
  for (const row of rows) if (row.status === 'Waiting') row.status = 'No new message files';
  report();
  self.postMessage({ finished: true, status: `Finished. Added ${added} new messages from ${done} files.`, errors });
};
