'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { AdminDay, DayMode, Pass, PublicRequest } from '@/lib/store';
import { ContentEditor } from './ContentEditor';
import { MusicLibrary } from './MusicLibrary';
import { ContestAdmin } from './ContestAdmin';
import { FanMedia } from './FanMedia';
import { MomentsAdmin } from './MomentsAdmin';
import { AdminAccounts } from './AdminAccounts';
import { GameManagement, GuessLeaderboard, Sessions } from './GameManagement';
import { adminSections, type AdminSection } from './sections';

const BASE = process.env.NEXT_PUBLIC_API_BASE || '';
const REFRESH_MS = 15_000;
const PAGE = 100;

const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
const fmtTime = (t: string | number) => fmt.format(new Date(t));

const STATUS_STYLE = {
  open: { bg: 'var(--go)', text: 'Open' },
  upcoming: { bg: 'var(--sun)', text: 'Upcoming' },
  closed: { bg: 'var(--sand)', text: 'Closed' },
} as const;

const MODES: { mode: DayMode; label: string; hint: string }[] = [
  { mode: 'auto', label: 'Auto', hint: 'Follows the schedule' },
  { mode: 'open', label: 'Open', hint: 'Open now, ignore dates' },
  { mode: 'closed', label: 'Closed', hint: 'Stop registrations' },
];

export function AdminDashboard({ view, identity }: { view: AdminSection; identity: { username: string; roleLabel: string; setup: boolean } }) {
  const router = useRouter();
  const [days, setDays] = useState<AdminDay[] | null>(null);
  const [passes, setPasses] = useState<Pass[]>([]);
  const [updatedAt, setUpdatedAt] = useState<number>(0);
  const [error, setError] = useState('');
  const [filterDay, setFilterDay] = useState<number | 'all'>('all');
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(PAGE);
  const showRegistrations = view === 'overview' || view === 'participants';

  const call = useCallback(async <T,>(path: string, body?: unknown): Promise<T> => {
    const res = await fetch(`${BASE}/api/admin${path}`, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    });
    if (res.status === 401) {
      router.refresh(); // session expired: page shows the login form again
      throw new Error('Please log in again.');
    }
    const data = await res.json().catch(() => ({ ok: false, error: 'Something went wrong. Try again.' }));
    if (!res.ok || data.ok === false) throw new Error(data.error || 'Something went wrong. Try again.');
    return data as T;
  }, [router]);

  const load = useCallback(async () => {
    try {
      const r = await call<{ days: AdminDay[]; passes: Pass[] }>('/overview');
      setDays(r.days);
      setPasses(r.passes);
      setUpdatedAt(Date.now());
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, [call]);

  useEffect(() => {
    if (!showRegistrations) return;
    load();
    const t = setInterval(load, REFRESH_MS);
    return () => clearInterval(t);
  }, [load, showRegistrations]);

  async function updateDay(id: number, change: { mode?: DayMode; capacity?: number | null }) {
    const r = await call<{ days: AdminDay[] }>('/days', { id, ...change });
    setDays(r.days);
  }

  async function logout() {
    try {
      await call('/logout', {});
      router.refresh();
    } catch (cause) {
      setError((cause as Error).message);
    }
  }

  // One concert day: older test passes from a multi-day setup still show, with a Day column, if any exist.
  const multiDay = new Set(passes.map((p) => p.day)).size > 1;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, '');
    return passes.filter((p) => {
      if (filterDay !== 'all' && p.day !== filterDay) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.id.toLowerCase().includes(q) ||
        (qDigits.length > 0 && (p.phone.includes(qDigits) || p.gp.includes(qDigits)));
    });
  }, [passes, filterDay, query]);

  useEffect(() => setShown(PAGE), [filterDay, query]);

  const totalTaken = days?.reduce((n, d) => n + d.taken, 0) ?? 0;
  const totalCap = days?.reduce((n, d) => n + d.capacity, 0) ?? 0;
  const csvHref = `${BASE}/api/admin/passes.csv${filterDay === 'all' ? '' : `?day=${filterDay}`}`;

  return (
    <div style={{ display: 'grid', gap: 32 }}>
      <header className="admin-page-header">
        <div>
          <h1>{adminSections[view].title}</h1>
          <p style={{ margin: '6px 0 0', color: 'var(--muted)' }}>{identity.username} · {identity.roleLabel}</p>
          {showRegistrations && <p style={{ margin: '10px 0 0', color: 'var(--muted)' }}>
            {days ? <><strong>{totalTaken.toLocaleString()}</strong> of {totalCap.toLocaleString()} passes issued for the concert</> : 'Loading…'}
            {updatedAt > 0 && <span style={{ color: 'var(--muted-2)' }}> · updated {new Date(updatedAt).toLocaleTimeString('en-GB')}</span>}
          </p>}
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          {showRegistrations && <button className="btn btn-ghost" onClick={load} style={{ minHeight: 44 }}>Refresh</button>}
          <button className="btn btn-ghost" onClick={logout} style={{ minHeight: 44 }}>Log out</button>
        </div>
      </header>

      {view === 'content' && <ContentEditor call={call} />}
      {view === 'contest' && <ContestAdmin />}
      {view === 'fan' && <FanMedia />}
      {view === 'moments' && <MomentsAdmin />}
      {view === 'music' && <MusicLibrary />}
      {view === 'games' && <GameManagement />}
      {view === 'accounts' && <AdminAccounts username={identity.username} setup={identity.setup} />}
      {view === 'leaderboards' && <><GuessLeaderboard /><GameLeaderboard call={call} /></>}
      {error && <p className="error" role="alert">{error}</p>}
      {view === 'overview' && <>
      <div className="grid-auto">
        {days?.map((d) => <DayCard key={d.id} day={d} onUpdate={(c) => updateDay(d.id, c)} />)}
      </div>
      <SongRequests call={call} />
      </>}

      {view === 'participants' && <>
      <section className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '20px 20px 16px', display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between', borderBottom: '2px solid var(--ink)' }}>
          <h2 className="display" style={{ fontSize: 26 }}>Verified registrations</h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
            {/* One concert day: the day filter only appears if passes span more than one day */}
            {multiDay && <div role="tablist" aria-label="Filter by night" style={{ display: 'flex', gap: 4, background: 'var(--sand)', padding: 4, borderRadius: 999 }}>
              {(['all', ...new Set([...(days?.map((d) => d.id) ?? []), ...passes.map((p) => p.day)])] as const).map((id) => {
                const active = filterDay === id;
                const count = id === 'all' ? passes.length : passes.filter((p) => p.day === id).length;
                return (
                  <button key={id} role="tab" aria-selected={active} onClick={() => setFilterDay(id)}
                    style={{ border: 0, borderRadius: 999, padding: '8px 14px', fontWeight: 600, fontSize: 14, background: active ? 'var(--ink)' : 'transparent', color: active ? 'var(--paper)' : 'var(--ink)' }}>
                    {id === 'all' ? 'All' : `Day ${id}`} <span style={{ opacity: 0.7 }}>{count}</span>
                  </button>
                );
              })}
            </div>}
            <input className="input" type="search" placeholder="Search name, number or pass ID" value={query} onChange={(e) => setQuery(e.target.value)}
              style={{ height: 44, width: 260 }} aria-label="Search registrations" />
            <a className="btn btn-gp" href={csvHref} style={{ minHeight: 44, fontSize: 15 }}>Export CSV</a>
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
            <thead>
              <tr style={{ background: 'var(--paper)', textAlign: 'left' }}>
                {['#', 'Pass ID', 'Name', 'Contact no.', 'GP no.', ...(multiDay ? ['Day'] : []), 'Registered'].map((h) => (
                  <th key={h} style={{ padding: '12px 16px', fontWeight: 700, whiteSpace: 'nowrap' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, shown).map((p, i) => (
                <tr key={p.id} style={{ borderTop: '1px solid var(--sand)' }}>
                  <td style={td}>{i + 1}</td>
                  <td style={{ ...td, fontFamily: 'ui-monospace, monospace' }}>{p.id}</td>
                  <td style={{ ...td, fontWeight: 600 }}>{p.name}</td>
                  <td style={td}>{p.phone}</td>
                  <td style={td}>{p.gp}</td>
                  {multiDay && <td style={td}>Day {p.day}</td>}
                  <td style={{ ...td, whiteSpace: 'nowrap', color: 'var(--muted)' }}>{fmtTime(p.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {days && filtered.length === 0 && (
            <p style={{ padding: 32, margin: 0, textAlign: 'center', color: 'var(--muted)' }}>
              {passes.length === 0 ? 'No one has registered yet.' : 'No registrations match.'}
            </p>
          )}
        </div>
        {filtered.length > shown && (
          <div style={{ padding: 16, textAlign: 'center', borderTop: '1px solid var(--sand)' }}>
            <button className="btn btn-ghost" onClick={() => setShown((n) => n + PAGE)} style={{ minHeight: 40 }}>
              Show more ({filtered.length - shown} left)
            </button>
          </div>
        )}
      </section>

      <Sessions />
      </>}
    </div>
  );
}

type AdminRequest = PublicRequest & { hidden: boolean };

// Song requests from pass holders: what the bands should see, plus hide for anything that shouldn't be public.
function SongRequests({ call }: { call: <T>(path: string, body?: unknown) => Promise<T> }) {
  const [requests, setRequests] = useState<AdminRequest[] | null>(null);
  const [night, setNight] = useState(1);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setRequests((await call<{ requests: AdminRequest[] }>('/requests')).requests);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, [call]);

  useEffect(() => {
    load();
    const t = setInterval(load, REFRESH_MS);
    return () => clearInterval(t);
  }, [load]);

  async function setHidden(id: string, hidden: boolean) {
    try {
      setRequests((await call<{ requests: AdminRequest[] }>('/requests', { id, hidden })).requests);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const list = requests?.filter((r) => r.night === night) ?? [];
  const nights = [...new Set([1, ...(requests?.map((r) => r.night) ?? [])])].sort((a, b) => a - b);

  return (
    <section className="card" style={{ padding: 0, overflow: 'hidden' }}>
      <div style={{ padding: '20px 20px 16px', display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between', borderBottom: '2px solid var(--ink)' }}>
        <div>
          <h2 className="display" style={{ fontSize: 26 }}>Song requests</h2>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--muted)' }}>Hidden songs disappear from the public list. Votes are kept.</p>
        </div>
        {nights.length > 1 && <div role="tablist" aria-label="Filter requests by night" style={{ display: 'flex', gap: 4, background: 'var(--sand)', padding: 4, borderRadius: 999 }}>
          {nights.map((id) => {
            const active = night === id;
            return (
              <button key={id} role="tab" aria-selected={active} onClick={() => setNight(id)}
                style={{ border: 0, borderRadius: 999, padding: '8px 14px', fontWeight: 600, fontSize: 14, background: active ? 'var(--ink)' : 'transparent', color: active ? 'var(--paper)' : 'var(--ink)' }}>
                Night {id} <span style={{ opacity: 0.7 }}>{requests?.filter((r) => r.night === id).length ?? 0}</span>
              </button>
            );
          })}
        </div>}
      </div>
      {error && <p className="error" role="alert" style={{ padding: '12px 20px 0' }}>{error}</p>}
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
          <thead>
            <tr style={{ background: 'var(--paper)', textAlign: 'left' }}>
              {['#', 'Song', 'Artist', 'Votes', 'Asked by', 'First asked', ''].map((h) => (
                <th key={h} style={{ padding: '12px 16px', fontWeight: 700, whiteSpace: 'nowrap' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.map((r, i) => (
              <tr key={r.id} style={{ borderTop: '1px solid var(--sand)', opacity: r.hidden ? 0.5 : 1 }}>
                <td style={td}>{i + 1}</td>
                <td style={{ ...td, fontWeight: 600 }}>{r.title}{r.hidden && <span style={{ marginLeft: 8, fontSize: 12, fontWeight: 700, color: '#b42318' }}>HIDDEN</span>}</td>
                <td style={td}>{r.artist || '—'}</td>
                <td style={{ ...td, fontWeight: 700 }}>{r.votes}</td>
                <td style={td}>{r.byName}</td>
                <td style={{ ...td, whiteSpace: 'nowrap', color: 'var(--muted)' }}>{fmtTime(r.createdAt)}</td>
                <td style={{ ...td, textAlign: 'right' }}>
                  <button className="btn btn-ghost" onClick={() => setHidden(r.id, !r.hidden)} style={{ minHeight: 36, padding: '0 14px', fontSize: 13 }}>
                    {r.hidden ? 'Show' : 'Hide'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {requests && list.length === 0 && (
          <p style={{ padding: 32, margin: 0, textAlign: 'center', color: 'var(--muted)' }}>No song requests yet.</p>
        )}
      </div>
    </section>
  );
}

type AdminBoardRow = { rank: number; gp: string; name: string; points: number; correct: number; answered: number; days: number; streak: number; lastPlayed: number };

const dhakaToday = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);

// Finish the Line scores with full GP numbers and names, so organisers can contact winners.
function GameLeaderboard({ call }: { call: <T>(path: string, body?: unknown) => Promise<T> }) {
  const [scope, setScope] = useState<'day' | 'all'>('day');
  const [date, setDate] = useState(dhakaToday);
  const [rows, setRows] = useState<AdminBoardRow[] | null>(null);
  const [error, setError] = useState('');
  const [shownRows, setShownRows] = useState(50);
  const query = scope === 'all' ? 'scope=all' : `scope=day&date=${date}`;

  const load = useCallback(async () => {
    try {
      setRows((await call<{ rows: AdminBoardRow[] }>(`/game-leaderboard?${query}`)).rows);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, [call, query]);

  useEffect(() => {
    setRows(null);
    setShownRows(50);
    load();
    const t = setInterval(load, REFRESH_MS);
    return () => clearInterval(t);
  }, [load]);

  return (
    <section className="card" style={{ padding: 0, overflow: 'hidden' }}>
      <div style={{ padding: '20px 20px 16px', display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between', borderBottom: '2px solid var(--ink)' }}>
        <div>
          <h2 className="display" style={{ fontSize: 26 }}>Finish the Line</h2>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--muted)' }}>Finish the Line scores with full numbers, for contacting winners. The public board hides the numbers.</p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          <div role="tablist" aria-label="Leaderboard period" style={{ display: 'flex', gap: 4, background: 'var(--sand)', padding: 4, borderRadius: 999 }}>
            {([['day', 'Daily'], ['all', 'All time']] as const).map(([id, label]) => (
              <button key={id} role="tab" aria-selected={scope === id} onClick={() => setScope(id)}
                style={{ border: 0, borderRadius: 999, padding: '8px 14px', fontWeight: 600, fontSize: 14, background: scope === id ? 'var(--ink)' : 'transparent', color: scope === id ? 'var(--paper)' : 'var(--ink)' }}>
                {label}
              </button>
            ))}
          </div>
          {scope === 'day' && (
            <input className="input" type="date" aria-label="Day" value={date} max={dhakaToday()} onChange={(e) => e.target.value && setDate(e.target.value)} style={{ height: 44, width: 170 }} />
          )}
          <a className="btn btn-gp" href={`${BASE}/api/admin/game-leaderboard?${query}&format=csv`} style={{ minHeight: 44, fontSize: 15 }}>Export CSV</a>
          <a className="btn btn-ghost" href="/game/finish-the-line/leaderboard" target="_blank" rel="noreferrer" style={{ minHeight: 44, fontSize: 15 }}>Public board</a>
        </div>
      </div>
      {error && <p className="error" role="alert" style={{ padding: '12px 20px 0' }}>{error}</p>}
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
          <thead>
            <tr style={{ background: 'var(--paper)', textAlign: 'left' }}>
              {['#', 'Name', 'GP no.', 'Points', 'Right', ...(scope === 'all' ? ['Days'] : []), 'Streak', 'Last played'].map((h) => (
                <th key={h} style={{ padding: '12px 16px', fontWeight: 700, whiteSpace: 'nowrap' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows?.slice(0, shownRows).map((r) => (
              <tr key={r.gp} style={{ borderTop: '1px solid var(--sand)', background: r.rank <= 3 ? 'rgba(255, 210, 63, .25)' : undefined }}>
                <td style={{ ...td, fontWeight: 700 }}>{r.rank}</td>
                <td style={{ ...td, fontWeight: 600 }}>{r.name || 'Unknown'}</td>
                <td style={{ ...td, fontFamily: 'ui-monospace, monospace' }}>{r.gp}</td>
                <td style={{ ...td, fontWeight: 700 }}>{r.points.toLocaleString()}</td>
                <td style={td}>{r.correct}/{r.answered}</td>
                {scope === 'all' && <td style={td}>{r.days}</td>}
                <td style={td}>{r.streak}</td>
                <td style={{ ...td, whiteSpace: 'nowrap', color: 'var(--muted)' }}>{fmtTime(r.lastPlayed)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows && rows.length === 0 && (
          <p style={{ padding: 32, margin: 0, textAlign: 'center', color: 'var(--muted)' }}>{scope === 'all' ? 'Nobody has played yet.' : 'Nobody played on this day.'}</p>
        )}
      </div>
      {rows && rows.length > shownRows && (
        <div style={{ padding: 16, textAlign: 'center', borderTop: '1px solid var(--sand)' }}>
          <button className="btn btn-ghost" onClick={() => setShownRows((n) => n + 50)} style={{ minHeight: 40 }}>Show more ({rows.length - shownRows} left)</button>
        </div>
      )}
    </section>
  );
}

const td: React.CSSProperties = { padding: '12px 16px' };

function DayCard({ day, onUpdate }: { day: AdminDay; onUpdate: (c: { mode?: DayMode; capacity?: number | null }) => Promise<void> }) {
  const [limit, setLimit] = useState(String(day.capacity));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  // Keep the box in sync with the server unless the admin is mid-edit.
  const [editing, setEditing] = useState(false);
  useEffect(() => { if (!editing) setLimit(String(day.capacity)); }, [day.capacity, editing]);

  async function run(change: { mode?: DayMode; capacity?: number | null }) {
    setError('');
    setSaved(false);
    setBusy(true);
    try {
      await onUpdate(change);
      if (change.capacity !== undefined) { setEditing(false); setSaved(true); }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function setMode(mode: DayMode) {
    if (mode === day.mode) return;
    if (mode === 'closed' && !confirm(`Close ${day.label} registration now? No new passes can be issued until you open it again.`)) return;
    run({ mode });
  }

  function saveLimit(e: React.FormEvent) {
    e.preventDefault();
    const n = Number(limit);
    if (!Number.isInteger(n) || n < 0) return setError('Enter a whole number, 0 or more.');
    if (n < day.taken && !confirm(`${day.taken} passes are already issued for ${day.label}. A limit of ${n} will close it as full. Existing passes stay valid. Continue?`)) return;
    run({ capacity: n });
  }

  const pct = day.capacity > 0 ? Math.min(100, (day.taken / day.capacity) * 100) : 100;
  const status = STATUS_STYLE[day.status];
  const custom = day.capacity !== day.defaultCapacity;

  return (
    <article className="card" style={{ padding: 22, display: 'grid', gap: 18, alignContent: 'start' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div>
          <h2 className="display" style={{ fontSize: 28 }}>{day.label}</h2>
          <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--muted)' }}>Concert: {day.concertDate}</p>
        </div>
        <span style={{ background: status.bg, border: '2px solid var(--ink)', borderRadius: 999, padding: '4px 12px', fontSize: 13, fontWeight: 700 }}>{status.text}</span>
      </div>

      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span className="display" style={{ fontSize: 32 }}>{day.taken.toLocaleString()}</span>
          <span style={{ fontSize: 14, color: 'var(--muted)' }}>of {day.capacity.toLocaleString()} · {day.left.toLocaleString()} left</span>
        </div>
        <div style={{ height: 10, background: 'var(--sand)', borderRadius: 999, marginTop: 8, overflow: 'hidden' }} role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={`${day.label} passes issued`}>
          <div style={{ width: `${pct}%`, height: '100%', background: pct >= 100 ? '#b42318' : 'var(--gp)' }} />
        </div>
      </div>

      <div style={{ display: 'grid', gap: 8 }}>
        <span style={{ fontSize: 14, fontWeight: 600 }}>Registration</span>
        <div role="radiogroup" aria-label={`${day.label} registration`} style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', border: '2px solid var(--ink)', borderRadius: 12, overflow: 'hidden' }}>
          {MODES.map((m, i) => {
            const active = day.mode === m.mode;
            return (
              <button key={m.mode} role="radio" aria-checked={active} title={m.hint} disabled={busy} onClick={() => setMode(m.mode)}
                style={{ border: 0, borderLeft: i ? '2px solid var(--ink)' : 0, padding: '10px 6px', fontWeight: 700, fontSize: 14,
                  background: active ? (m.mode === 'closed' ? 'var(--ink)' : m.mode === 'open' ? 'var(--go)' : 'var(--gp)') : '#fff',
                  color: active && m.mode === 'closed' ? 'var(--paper)' : 'var(--ink)' }}>
                {m.label}
              </button>
            );
          })}
        </div>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
          {day.mode === 'auto' && <>Schedule: {fmtTime(day.opensAt)} – {fmtTime(day.closesAt)} (Dhaka)</>}
          {day.mode === 'open' && <>Open now regardless of the schedule. Closes automatically when full.</>}
          {day.mode === 'closed' && <>Closed by admin. No new passes.</>}
        </p>
      </div>

      <form onSubmit={saveLimit} style={{ display: 'grid', gap: 8 }}>
        <label htmlFor={`limit-${day.id}`} style={{ fontSize: 14, fontWeight: 600 }}>Ticket limit</label>
        <div style={{ display: 'flex', gap: 8 }}>
          <input id={`limit-${day.id}`} className="input" type="number" inputMode="numeric" min={0} step={1} value={limit}
            onChange={(e) => { setLimit(e.target.value); setEditing(true); setSaved(false); }} style={{ height: 44 }} />
          <button className="btn btn-sun" type="submit" disabled={busy || limit === String(day.capacity)} style={{ minHeight: 44, padding: '0 18px' }}>Save</button>
        </div>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
          {saved ? 'Saved. ' : ''}
          {custom
            ? <>Default is {day.defaultCapacity.toLocaleString()}. <button type="button" disabled={busy} onClick={() => run({ capacity: null })}
                style={{ border: 0, background: 'none', padding: 0, textDecoration: 'underline', color: 'inherit', fontSize: 13 }}>Reset</button></>
            : <>Default from event settings.</>}
        </p>
      </form>

      {error && <p className="error" role="alert">{error}</p>}
    </article>
  );
}
