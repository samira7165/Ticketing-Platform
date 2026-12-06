'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ContestConfig, EntryStatus } from '@/lib/contest';
import { adminApi, fmtBytes } from './adminFetch';

type AdminEntry = {
  id: string; gp: string; name: string; title: string; story: string; sunoUrl: string; source: string; size: number;
  status: EntryStatus; adminNote: string; createdAt: number; updatedAt: number;
};
type Data = {
  config: ContestConfig;
  state: { phase: string; open: boolean; message: string };
  counts: { total: number; players: number; submitted: number; shortlisted: number; winner: number; rejected: number };
  entries: AdminEntry[];
};

const BASE = process.env.NEXT_PUBLIC_API_BASE || '';
const hint: React.CSSProperties = { margin: 0, fontSize: 13, color: 'var(--muted)' };
const head: React.CSSProperties = { padding: '20px 20px 16px', display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between', borderBottom: '2px solid var(--ink)' };
const toLocalInput = (iso: string) => (iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : '');
const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : '');
const fmt = (t: number) => new Date(t).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });

const STATUS: Record<EntryStatus, { label: string; bg: string }> = {
  submitted: { label: 'New', bg: '#E5EFFF' },
  shortlisted: { label: 'Shortlisted', bg: '#FFF1C2' },
  winner: { label: 'Winner', bg: '#3DDC84' },
  rejected: { label: 'Rejected', bg: '#FFE1DC' },
};
const FILTERS: { id: 'all' | EntryStatus; label: string }[] = [
  { id: 'all', label: 'All' }, { id: 'submitted', label: 'New' }, { id: 'shortlisted', label: 'Shortlisted' }, { id: 'winner', label: 'Winners' }, { id: 'rejected', label: 'Rejected' },
];

/** Admin → Music contest: settings, every song people sent, and picking the winners. */
export function ContestAdmin() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try { setData(await adminApi<Data>('/contest')); setError(''); } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  if (!data) return error ? <p className="error" role="alert">{error}</p> : <p style={{ color: 'var(--muted)' }}>Loading the music contest…</p>;
  return (
    <div style={{ display: 'grid', gap: 24 }}>
      <Summary data={data} />
      <Entries data={data} reload={load} />
      <Settings data={data} onSaved={setData} />
    </div>
  );
}

function Summary({ data }: { data: Data }) {
  const c = data.counts;
  const tiles = [
    { label: 'Songs received', value: c.total },
    { label: 'People entered', value: c.players },
    { label: 'Shortlisted', value: c.shortlisted },
    { label: 'Winners', value: c.winner },
  ];
  return (
    <section className="card" style={{ overflow: 'hidden' }}>
      <div style={head}>
        <div>
          <h2 className="display" style={{ fontSize: 26 }}>{data.config.title}</h2>
          <p style={{ ...hint, marginTop: 4 }}>{data.state.message || (data.state.open ? 'Taking entries now, with no closing time set.' : '')}</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ background: data.state.open ? 'var(--go)' : 'var(--sun)', border: '2px solid var(--ink)', borderRadius: 999, padding: '4px 12px', fontSize: 13, fontWeight: 700 }}>
            {data.state.open ? 'Open' : data.state.phase === 'upcoming' ? 'Not open yet' : data.state.phase === 'off' ? 'Switched off' : 'Closed'}
          </span>
          <a className="btn btn-ghost" href="/contest" target="_blank" rel="noreferrer" style={{ minHeight: 40 }}>Contest page ↗</a>
        </div>
      </div>
      <div className="grid-auto" style={{ padding: 20 }}>
        {tiles.map((t) => (
          <div key={t.label} style={{ display: 'grid', gap: 4 }}>
            <span style={{ fontSize: 13, color: 'var(--muted)', fontWeight: 600 }}>{t.label}</span>
            <strong style={{ fontSize: 32, fontVariantNumeric: 'tabular-nums' }}>{t.value.toLocaleString()}</strong>
          </div>
        ))}
      </div>
    </section>
  );
}

function Entries({ data, reload }: { data: Data; reload: () => void }) {
  const [filter, setFilter] = useState<'all' | EntryStatus>('all');
  const [query, setQuery] = useState('');
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.entries.filter((e) => (filter === 'all' || e.status === filter) && (!q || `${e.title} ${e.name} ${e.gp}`.toLowerCase().includes(q)));
  }, [data.entries, filter, query]);

  return (
    <section className="card" style={{ overflow: 'hidden' }}>
      <div style={head}>
        <h2 className="display" style={{ fontSize: 26 }}>Songs</h2>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          <div role="tablist" aria-label="Filter songs" style={{ display: 'flex', flexWrap: 'wrap', gap: 4, background: 'var(--sand)', padding: 4, borderRadius: 999 }}>
            {FILTERS.map((f) => {
              const n = f.id === 'all' ? data.counts.total : data.counts[f.id === 'winner' ? 'winner' : f.id];
              return (
                <button key={f.id} role="tab" aria-selected={filter === f.id} onClick={() => setFilter(f.id)}
                  style={{ border: 0, borderRadius: 999, padding: '6px 12px', fontWeight: 700, fontSize: 13, cursor: 'pointer', background: filter === f.id ? 'var(--ink)' : 'transparent', color: filter === f.id ? 'var(--paper)' : 'var(--ink)' }}>
                  {f.label} {n}
                </button>
              );
            })}
          </div>
          <input className="input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search title, name or number" aria-label="Search songs" style={{ width: 240, height: 40 }} />
          <a className="btn btn-ghost" href={`${BASE}/api/admin/contest.csv`} style={{ minHeight: 40 }}>Export CSV</a>
          <button className="btn btn-ghost" onClick={reload} style={{ minHeight: 40 }}>Refresh</button>
        </div>
      </div>
      <div style={{ display: 'grid' }}>
        {list.length === 0 ? (
          <p style={{ ...hint, padding: 20, fontSize: 15 }}>{data.entries.length ? 'No songs match.' : 'No songs yet. They appear here as soon as people send them.'}</p>
        ) : (
          list.map((e) => <EntryRow key={e.id} entry={e} reload={reload} />)
        )}
      </div>
    </section>
  );
}

function EntryRow({ entry: e, reload }: { entry: AdminEntry; reload: () => void }) {
  const [note, setNote] = useState(e.adminNote);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => setNote(e.adminNote), [e.adminNote]);

  async function patch(body: Record<string, unknown>) {
    setBusy(true);
    setError('');
    try { await adminApi(`/contest/entries/${e.id}`, { method: 'PATCH', body }); reload(); } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  async function remove() {
    if (!confirm(`Delete “${e.title}” by ${e.name || e.gp}? The audio file is removed too. This can’t be undone.`)) return;
    setBusy(true);
    try { await adminApi(`/contest/entries/${e.id}`, { method: 'DELETE' }); reload(); } catch (err) { setError((err as Error).message); setBusy(false); }
  }
  const audio = `${BASE}/api/admin/contest/entries/${e.id}/audio`;
  const actions: { to: EntryStatus; label: string }[] = [
    { to: 'shortlisted', label: 'Shortlist' }, { to: 'winner', label: 'Mark winner' }, { to: 'rejected', label: 'Reject' }, { to: 'submitted', label: 'Back to new' },
  ];

  return (
    <article style={{ padding: 20, borderTop: '1px solid var(--sand)', display: 'grid', gap: 10 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'grid', gap: 2 }}>
          <strong style={{ fontSize: 18 }}>{e.title}</strong>
          <span style={hint}>{e.name || 'No name'} · {e.gp} · sent {fmt(e.createdAt)} · {fmtBytes(e.size)}</span>
        </div>
        <span style={{ background: STATUS[e.status].bg, border: '1px solid var(--ink)', borderRadius: 999, padding: '4px 12px', fontSize: 13, fontWeight: 700 }}>{STATUS[e.status].label}</span>
      </div>
      <audio controls preload="none" src={audio} style={{ width: '100%', maxWidth: 640 }} />
      {e.story && <p style={{ margin: 0, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{e.story}</p>}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        {actions.filter((a) => a.to !== e.status).map((a) => (
          <button key={a.to} className={a.to === 'winner' ? 'btn btn-sun' : 'btn btn-ghost'} disabled={busy} onClick={() => patch({ status: a.to })} style={{ minHeight: 36 }}>{a.label}</button>
        ))}
        <a className="btn btn-ghost" href={`${audio}?download=1`} style={{ minHeight: 36 }}>Download</a>
        {e.sunoUrl && <a className="btn btn-ghost" href={e.sunoUrl} target="_blank" rel="noopener noreferrer" style={{ minHeight: 36 }}>Open on Suno ↗</a>}
        <button className="btn btn-ghost" disabled={busy} onClick={remove} style={{ minHeight: 36, color: '#B3261E' }}>Delete</button>
      </div>
      <label style={{ display: 'grid', gap: 4, fontSize: 13, fontWeight: 600, maxWidth: 640 }}>Judges’ note (only admins see this)
        <textarea className="input" rows={2} value={note} maxLength={500} onChange={(ev) => setNote(ev.target.value)}
          onBlur={() => { if (note !== e.adminNote) patch({ adminNote: note }); }} style={{ height: 'auto', padding: 8 }} placeholder="e.g. great hook, check lyrics" />
      </label>
      {error && <p className="error" role="alert" style={{ margin: 0 }}>{error}</p>}
    </article>
  );
}

function Settings({ data, onSaved }: { data: Data; onSaved: (d: Data) => void }) {
  const [c, setC] = useState(data.config);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => setC(data.config), [data.config]);
  const dirty = JSON.stringify(c) !== JSON.stringify(data.config);
  const set = <K extends keyof ContestConfig>(k: K, v: ContestConfig[K]) => setC((x) => ({ ...x, [k]: v }));

  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      onSaved(await adminApi<Data>('/contest', { method: 'PUT', body: c }));
      setMsg({ ok: true, text: 'Saved. The contest page updates straight away.' });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  const field: React.CSSProperties = { display: 'grid', gap: 6, fontSize: 14, fontWeight: 600 };
  return (
    <details className="card" open={data.counts.total === 0}>
      <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Contest settings</summary>
      <div style={{ display: 'grid', gap: 16, marginTop: 16, maxWidth: 720 }}>
        <label style={{ display: 'flex', gap: 10, alignItems: 'center', fontWeight: 700 }}>
          <input type="checkbox" checked={c.enabled} onChange={(e) => set('enabled', e.target.checked)} /> Contest is on
        </label>
        <label style={field}>Title<input className="input" value={c.title} maxLength={80} onChange={(e) => set('title', e.target.value)} /></label>
        <label style={field}>Description<textarea className="input" rows={3} value={c.description} maxLength={600} onChange={(e) => set('description', e.target.value)} style={{ height: 'auto', padding: 8 }} /></label>
        <label style={field}>Prize<textarea className="input" rows={2} value={c.prize} maxLength={300} onChange={(e) => set('prize', e.target.value)} style={{ height: 'auto', padding: 8 }} /></label>
        <div className="grid-auto">
          <label style={field}>Entries open<input className="input" type="datetime-local" value={toLocalInput(c.opensAt)} onChange={(e) => set('opensAt', fromLocalInput(e.target.value))} /><span style={hint}>Empty: open now</span></label>
          <label style={field}>Entries close<input className="input" type="datetime-local" value={toLocalInput(c.closesAt)} onChange={(e) => set('closesAt', fromLocalInput(e.target.value))} /><span style={hint}>Empty: no deadline</span></label>
          <label style={field}>Songs per GP number<input className="input" type="number" min={1} max={20} value={c.maxPerPlayer} onChange={(e) => set('maxPerPlayer', Number(e.target.value))} /></label>
          <label style={field}>Largest file (MB)<input className="input" type="number" min={1} max={100} value={c.maxUploadMb} onChange={(e) => set('maxUploadMb', Number(e.target.value))} /></label>
        </div>
        <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontWeight: 700 }}>
          <input type="checkbox" checked={c.showWinners} onChange={(e) => set('showWinners', e.target.checked)} style={{ marginTop: 3 }} />
          <span>Announce the winners on the contest page<br /><span style={{ ...hint, fontWeight: 400 }}>Shows each winning song with the maker’s first name and a masked number, and tells everyone else their song wasn’t picked. Mark the winners first.</span></span>
        </label>
        {c.showWinners && data.counts.winner === 0 && <p role="alert" style={{ margin: 0, padding: 12, borderRadius: 12, background: '#FFF1C2', fontWeight: 600 }}>No song is marked as a winner yet.</p>}
        {msg && <p role={msg.ok ? 'status' : 'alert'} className={msg.ok ? undefined : 'error'} style={{ margin: 0, color: msg.ok ? '#1F7A45' : undefined, fontWeight: 600 }}>{msg.text}</p>}
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn btn-sun" onClick={save} disabled={busy || !dirty}>{busy ? 'Saving…' : 'Save settings'}</button>
          {dirty && <button className="btn btn-ghost" onClick={() => setC(data.config)} disabled={busy}>Undo changes</button>}
        </div>
      </div>
    </details>
  );
}
