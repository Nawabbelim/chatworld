import { useEffect, useState } from 'react';
import { play, speak, confetti } from './fx.js';

const when = t => t ? new Date(t).toLocaleString() : 'none';
export function Multi({ label, options, value, onChange }) {
  return (
    <details className="multi">
      <summary>{label}: {value.length ? `${value.length} selected` : 'all'}</summary>
      <div>
        {value.length > 0 && <button onClick={() => onChange([])}>Clear</button>}
        {options.map(([v, text]) => <label key={v}><input type="checkbox" checked={value.includes(v)} onChange={() => onChange(value.includes(v) ? value.filter(x => x !== v) : [...value, v])} /> {text}</label>)}
      </div>
    </details>
  );
}
function useAsk(ask, type, args, version = 0) {
  const [state, setState] = useState({});
  const id = JSON.stringify([type, args, version]);
  useEffect(() => {
    let live = true;
    setState(s => ({ data: s.data, busy: true }));
    ask(type, args).then(data => live && setState({ data })).catch(e => live && setState({ error: e.message }));
    return () => { live = false; };
  }, [id]);
  return state;
}
const Wait = ({ s }) => <>{s.busy && <progress />}{s.error && <p role="alert">{s.error}</p>}</>;
const Bubble = ({ m, children }) => <article><b dir="auto">{m.s} in {m.title}</b><p dir="auto">{m.x}</p><time>{when(m.t)}</time>{children}</article>;
const Card = ({ label, value }) => <div className="stat"><strong dir="auto">{value}</strong><span>{label}</span></div>;
const Bars = ({ sections }) => Object.entries(sections).map(([title, rows]) => <div key={title}><h3>{title}</h3>{rows.map(([k, n]) => <div className="bar" key={k}><span dir="auto">{k}</span><meter max={rows[0][1]} value={n} /><span>{n.toLocaleString()}</span></div>)}</div>);
const pairs = list => list.map(x => [x, x]);

function Result({ m, ask, onExclude }) {
  const [context, setContext] = useState(null);
  return (
    <Bubble m={m}>
      {context?.map(x => <p key={x.i} className={x.i === m.i ? 'hit' : ''}><small>{x.s}: </small>{x.x}</p>)}
      {m.why && <small> {m.name}, score {m.score}. {m.why}</small>}
      <div><button onClick={async () => setContext(context ? null : await ask('context', m))}>{context ? 'Hide context' : 'Show context'}</button>
        {m.why && <button onClick={onExclude}>Not {m.name.toLowerCase()}</button>}</div>
    </Bubble>
  );
}
function Finder({ view, refs, meta, ask }) {
  const [text, setText] = useState(''), [q, setQ] = useState(''), [senders, setSenders] = useState([]), [moods, setMoods] = useState([]);
  const [from, setFrom] = useState(''), [to, setTo] = useState(''), [newest, setNewest] = useState(true);
  const [offset, setOffset] = useState(0), [version, setVersion] = useState(0), [pick, setPick] = useState(null);
  useEffect(() => { const t = setTimeout(() => setQ(text), 350); return () => clearTimeout(t); }, [text]);
  const filters = { refs, senders, from, to, q: view === 'Search' ? q : '', moods: view === 'Moods' ? (moods.length ? moods : meta.moods) : [] };
  const id = JSON.stringify(filters);
  useEffect(() => { setOffset(0); setPick(null); }, [id, view, newest]);
  const isStats = view === 'Stats';
  const s = useAsk(ask, isStats ? 'stats' : 'query', isStats ? filters : { ...filters, newest, offset }, version);
  const d = s.data;
  return <>
    <div className="row">
      {view === 'Search' && <input placeholder='Words or "exact phrase"' aria-label="Search" value={text} onChange={e => setText(e.target.value)} />}
      <Multi label="People" options={pairs(meta.senders)} value={senders} onChange={setSenders} />
      {view === 'Moods' && <Multi label="Moods" options={pairs(meta.moods)} value={moods} onChange={setMoods} />}
      <input type="date" aria-label="From date" value={from} onChange={e => setFrom(e.target.value)} />
      <input type="date" aria-label="To date" value={to} onChange={e => setTo(e.target.value)} />
    </div>
    <Wait s={s} />
    {isStats ? d?.sections && <>
      <div className="grid"><Card label="messages" value={d.total.toLocaleString()} /><Card label="longest daily streak" value={d.streak} /><Card label="longest silence, days" value={d.silence} /></div>
      <Bars sections={d.sections} />
    </> : d?.rows && <>
      <div className="row"><span>{d.total.toLocaleString()} results</span>
        <button onClick={() => setNewest(!newest)}>{newest ? 'Newest first' : 'Oldest first'}</button>
        <button onClick={async () => { setPick(await ask('random', filters)); play('win'); }}>Random memory</button></div>
      {pick ? <><div className="memory" key={pick.ref + pick.i}><Result m={pick} ask={ask} /></div><button onClick={() => setPick(null)}>Back to results</button></>
        : d.rows.map(m => <Result key={m.ref + m.i} m={m} ask={ask} onExclude={async () => { await ask('exclude', { name: m.name, m }); setVersion(version + 1); }} />)}
      {!pick && <div className="row"><button disabled={!offset} onClick={() => setOffset(offset - 50)}>Previous page</button>
        <button disabled={offset + 50 >= d.total} onClick={() => setOffset(offset + 50)}>Next page</button></div>}
    </>}
  </>;
}
function Reader({ view, refs, meta, ask }) {
  const chats = meta.chats.filter(c => refs.includes(c.ref));
  const [chosen, setRef] = useState(), ref = refs.includes(chosen) ? chosen : chats[0].ref;
  const replay = view === 'Replay';
  const [pos, setPos] = useState({ at: replay ? 0 : undefined }), [size, setSize] = useState(100);
  const [on, setOn] = useState(false), [speed, setSpeed] = useState(1), [voice, setVoice] = useState(false);
  const s = useAsk(ask, 'slice', { ref, ...pos, count: replay ? 30 : size }), d = s.data;
  useEffect(() => {
    if (!on || !d || s.busy) return;
    if (d.at >= d.total) return setOn(false);
    const t = setTimeout(() => { setPos({ at: d.at + 1 }); play('pop'); }, (voice ? 3500 : 1200) / speed);
    return () => clearTimeout(t);
  }, [on, d, s.busy, speed, voice]);
  useEffect(() => { if (on && voice && d?.rows.length) speak(d.rows.at(-1).x); if (replay) document.querySelector('.end')?.scrollIntoView({ block: 'nearest' }); }, [d]);
  useEffect(() => () => speechSynthesis.cancel(), []);
  return <>
    <div className="row">
      <select aria-label="Chat to read" value={ref} onChange={e => { setRef(e.target.value); setPos({ at: replay ? 0 : undefined }); setOn(false); }}>{chats.map(c => <option key={c.ref} value={c.ref}>{c.title}</option>)}</select>
      <label>Jump to <input type="date" onChange={e => e.target.value && setPos({ date: e.target.value })} /></label>
      {replay && <>
        <button onClick={() => { setOn(!on); speechSynthesis.cancel(); }}>{on ? 'Pause' : 'Play'}</button>
        <button disabled={!d} onClick={() => setPos({ at: Math.min(d.at + 10, d.total) })}>Skip 10</button>
        <select aria-label="Speed" value={speed} onChange={e => setSpeed(+e.target.value)}>{[0.5, 1, 2, 4].map(n => <option key={n} value={n}>{n}×</option>)}</select>
        <label><input type="checkbox" checked={voice} onChange={e => setVoice(e.target.checked)} /> Read aloud</label></>}
    </div>
    <Wait s={s} />
    {d && <p>Message {d.at.toLocaleString()} of {d.total.toLocaleString()}</p>}
    {!replay && d && d.at > size && <button onClick={() => setSize(size + 100)}>Show older</button>}
    {d?.rows.map(m => <Bubble key={m.ref + m.i} m={m} />)}<div className="end" />
  </>;
}
function People({ refs, meta, ask }) {
  const [name, setName] = useState(meta.senders[0]);
  const s = useAsk(ask, 'person', { refs, name }), d = s.data;
  const peak = d ? Math.max(1, ...Object.values(d.grid).flat()) : 1;
  return <>
    <select aria-label="Person" value={name} onChange={e => setName(e.target.value)}>{meta.senders.map(n => <option key={n}>{n}</option>)}</select>
    <Wait s={s} />
    {d && <>
      <div className="grid"><Card label="messages sent" value={d.count.toLocaleString()} /><Card label="first message" value={when(d.first)} /><Card label="latest message" value={when(d.latest)} />
        <Card label="typical reply, minutes" value={d.reply} /><Card label="favourite emoji" value={d.emoji} /><Card label="longest message, characters" value={d.longest} /></div>
      {Object.entries(d.grid).map(([year, row]) => <div className="heat" key={year}><span>{year}</span>{row.map((n, i) => <i key={i} title={`Month ${i + 1}: ${n}`} style={{ opacity: 0.12 + 0.88 * n / peak }} />)}</div>)}
    </>}
  </>;
}
function Wrapped({ refs, meta, ask }) {
  const [year, setYear] = useState(meta.years[0]), [page, setPage] = useState(0);
  const s = useAsk(ask, 'stats', { refs, from: `${year}-01-01`, to: `${year}-12-31` }), d = s.data;
  const slides = d ? [['messages', d.total.toLocaleString()], ['longest daily streak', d.streak], ...Object.entries(d.sections).map(([k, v]) => [k, v[0]?.[0] ?? 'none'])] : [];
  const go = n => { setPage(n); if (n === slides.length - 1) { confetti(); play('win'); } else play('pop'); };
  const slide = slides[page];
  return <>
    <div className="row">{meta.years.map(y => <button key={y} aria-pressed={y === year} onClick={() => { setYear(y); setPage(0); }}>{y}</button>)}</div>
    <Wait s={s} />
    {slide && <><div className="slide" key={year + '-' + page}><strong dir="auto">{slide[1]}</strong><span>{slide[0]}</span></div>
      <button onClick={() => go((page + 1) % slides.length)}>Next</button></>}
  </>;
}
function Games({ refs, ask }) {
  const [turn, setTurn] = useState(0), [answer, setAnswer] = useState(null), [score, setScore] = useState(0);
  const s = useAsk(ask, 'game', { refs }, turn), d = s.data;
  function guess(n) { setAnswer(n); const ok = n === d.q.s; if (ok) { setScore(score + 1); confetti(); } play(ok ? 'win' : 'lose'); }
  return <>
    <h3>Who said it? Score {score}</h3><Wait s={s} />
    {d?.q && <><div className="slide small"><span dir="auto">{d.q.x}</span></div>
      <div className="row">{d.options.map(n => <button key={n} disabled={!!answer || s.busy} onClick={() => guess(n)}>{n}</button>)}</div>
      {answer && <><p>{answer === d.q.s ? 'Correct!' : `It was ${d.q.s}.`} {when(d.q.t)}</p><button onClick={() => { setAnswer(null); setTurn(turn + 1); }}>Next question</button></>}</>}
    <h3>On this day</h3>
    {d?.past.length ? d.past.map(m => <Bubble key={m.ref + m.i} m={m} />) : <p>No messages on this date in earlier years.</p>}
  </>;
}
const VIEWS = { Chat: Reader, Replay: Reader, Search: Finder, Moods: Finder, Stats: Finder, People, Wrapped, Games };
export function Views(props) {
  const View = VIEWS[props.view];
  return <section className="enter" key={props.view}><h2>{props.view}</h2><View {...props} /></section>;
}
