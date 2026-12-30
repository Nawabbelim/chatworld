import { useEffect, useRef, useState } from 'react';
import { hasVault, unlock, wipe, deleteChats, loadImports } from './vault.js';
import { play, soundOn } from './fx.js';
import { Views, Multi } from './Views.jsx';

async function erase() {
  if (window.confirm('Delete every saved chat and the passphrase from this browser?')) { await wipe(); location.reload(); }
}

function Lock({ onOpen }) {
  const [exists, setExists] = useState(null), [pass, setPass] = useState(''), [again, setAgain] = useState('');
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { hasVault().then(setExists); }, []);
  if (exists === null) return null;
  async function submit(e) {
    e.preventDefault();
    if (!exists && (pass.length < 10 || pass !== again)) return setError('Use at least 10 characters and type it the same twice.');
    setBusy(true);
    try { onOpen(await unlock(pass)); }
    catch { setError('Could not unlock. Check the passphrase.'); setBusy(false); }
  }
  return (
    <form className="lock" onSubmit={submit}>
      <h1>Chat Universe</h1>
      <p>{exists ? 'Enter your passphrase.' : 'Create a passphrase. If you forget it, your saved chats cannot be recovered.'}</p>
      <input type="password" aria-label="Passphrase" placeholder="Passphrase" value={pass} onChange={e => setPass(e.target.value)} autoFocus />
      {!exists && <input type="password" aria-label="Repeat passphrase" placeholder="Repeat passphrase" value={again} onChange={e => setAgain(e.target.value)} />}
      <button disabled={busy}>{busy ? 'Unlocking…' : exists ? 'Unlock' : 'Create and open'}</button>
      <p role="alert">{error}</p>
      {exists && <button type="button" className="quiet" onClick={erase}>Forgot it? Delete all data</button>}
    </form>
  );
}

function Home({ vaultKey, onLock }) {
  const [meta, setMeta] = useState(null), [load, setLoad] = useState({ label: 'Preparing your chats', progress: 0 });
  const [only, setOnly] = useState([]), [view, setView] = useState('Chat'), [status, setStatus] = useState('');
  const [errors, setErrors] = useState([]), [busy, setBusy] = useState(false);
  const [queue, setQueue] = useState([]), [history, setHistory] = useState([]);
  useEffect(() => { if (!busy) loadImports(vaultKey).then(setHistory); }, [busy]);
  const worker = useRef(), waiting = useRef(new Map()), count = useRef(0);
  const ask = useRef((type, args) => new Promise((ok, no) => {
    const id = ++count.current;
    waiting.current.set(id, { ok, no });
    worker.current.postMessage({ id, type, args });
  })).current;
  function start() {
    worker.current?.terminate(); waiting.current.clear(); setMeta(null);
    const w = worker.current = new Worker(new URL('./dataWorker.js', import.meta.url), { type: 'module' });
    w.onmessage = ({ data }) => {
      if (data.label) return setLoad(data);
      const p = waiting.current.get(data.id); waiting.current.delete(data.id);
      if (data.error) p?.no(new Error(data.error)); else p?.ok(data.result);
    };
    ask('init', vaultKey).then(setMeta).catch(e => setLoad({ label: `Could not prepare chats: ${e.message}`, progress: 0 }));
  }
  useEffect(() => { start(); return () => worker.current.terminate(); }, []);
  useEffect(() => { // lock after 5 idle minutes
    if (busy || !meta) return;
    let timer;
    const reset = () => { clearTimeout(timer); timer = setTimeout(onLock, 300000); };
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'];
    events.forEach(n => addEventListener(n, reset)); reset();
    return () => { clearTimeout(timer); events.forEach(n => removeEventListener(n, reset)); };
  }, [busy, meta]);

  function importFiles(e) {
    const files = [...e.target.files];
    e.target.value = '';
    if (!files.length) return;
    setBusy(true); setErrors([]);
    setQueue(files.map(f => ({ id: `${f.name}|${f.size}`, name: f.name, size: f.size, status: history.some(h => h.id === `${f.name}|${f.size}`) ? 'Imported before, checking again' : 'Waiting' }))); setStatus('Opening files…');
    const w = new Worker(new URL('./importWorker.js', import.meta.url), { type: 'module' });
    const stop = () => { w.terminate(); setBusy(false); start(); };
    w.onmessage = ({ data }) => { if (data.files) return setQueue(data.files); setStatus(data.status); setLoad({ label: data.status, progress: data.progress || 0 }); if (data.finished) { setErrors(data.errors); stop(); } };
    w.onerror = () => { setQueue(q => q.map(f => f.status.startsWith('Imported') ? f : { ...f, status: 'Stopped, select again' })); setStatus('Import stopped. Select the files again.'); stop(); };
    w.postMessage({ files, key: vaultKey });
  }
  async function remove(refs, question) {
    if (!refs.length || !window.confirm(question)) return;
    await deleteChats(refs); setOnly([]); start();
  }
  const chats = meta?.chats || [];
  const refs = only.length ? only : chats.map(c => c.ref);
  const others = chats.filter(c => !only.includes(c.ref)).map(c => c.ref);
  return (
    <div className={'app reading-' + view}>
      <aside>
        <h1>Chat Universe</h1>
        <label className="pick">{busy ? 'Importing…' : 'Import ZIP or JSON'}
          <input type="file" multiple accept=".zip,.json" disabled={busy} onChange={importFiles} />
        </label>
        <p role="status">{status}</p>
        {queue.length > 0 && <div className="files">
          <b>This import: {queue.filter(f => f.status.startsWith('Imported') && f.status !== 'Imported before, checking again').length} of {queue.length} done</b>
          {queue.map(f => <p key={f.id}>{f.name} ({(f.size / 1048576).toFixed(1)} MB)<small>{f.status}{f.total ? `, ${f.done} of ${f.total} message files` : ''}</small></p>)}
        </div>}
        {history.length > 0 && <details className="multi"><summary>Imported files: {history.length}</summary>
          <div className="files">{history.map(h => <p key={h.id}>{h.name} ({(h.size / 1048576).toFixed(1)} MB)<small>{h.status} on {new Date(h.date).toLocaleString()}</small></p>)}</div></details>}
        {errors.slice(0, 5).map(x => <p key={x} role="alert">{x}</p>)}
        <Multi label="Chats" options={chats.map(c => [c.ref, `${c.title} (${c.count.toLocaleString()})`])} value={only} onChange={setOnly} />
        {only.length > 0 && <div className="row">
          <button onClick={() => remove(only, `Delete the ${only.length} selected chats from this app?`)}>Delete selected</button>
          <button onClick={() => remove(others, `Keep the selected chats and delete the other ${others.length}?`)}>Keep only selected</button></div>}
        <div className="row">{['Chat', 'Search', 'Moods', 'Stats', 'People', 'Replay', 'Wrapped', 'Games'].map(v => <button key={v} aria-pressed={view === v} onClick={() => setView(v)}>{v}</button>)}</div>
        <button className="quiet" onClick={onLock} disabled={busy}>Lock now</button>
        <button className="quiet" onClick={erase} disabled={busy}>Delete all data</button>
      </aside>
      <main>
        {!meta || busy ? <div className="slide"><span>{load.label}</span><progress value={load.progress} max="1" /><span>{Math.round(load.progress * 100)}%</span></div>
          : !chats.length ? <p>Import your Instagram export to begin.</p>
          : <Views view={view} refs={refs} meta={meta} ask={ask} />}
      </main>
    </div>
  );
}

export default function App() {
  const [key, setKey] = useState(null);
  const [sound, setSound] = useState(soundOn), [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'nebula');
  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('theme', theme); }, [theme]);
  useEffect(() => {
    const tap = e => e.target.closest('button') && play();
    addEventListener('click', tap); return () => removeEventListener('click', tap);
  }, []);
  const screen = key ? <Home vaultKey={key} onLock={() => setKey(null)} /> : <Lock onOpen={setKey} />;
  return <>
    <div className="stars" aria-hidden="true" />
    {screen}
    <div className="tools">
      <button aria-pressed={sound} onClick={() => { localStorage.setItem('sound', sound ? 'off' : 'on'); setSound(!sound); play('win'); }}>{sound ? 'Sound on' : 'Sound off'}</button>
      <select aria-label="Theme" value={theme} onChange={e => setTheme(e.target.value)}><option value="nebula">Nebula</option><option value="sunset">Sunset</option><option value="ocean">Ocean</option></select>
    </div>
  </>;
}
