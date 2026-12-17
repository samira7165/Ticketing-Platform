'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Difficulty, GuessConfig } from '@/lib/games/guess/logic';
import { adminApi } from './adminFetch';

type ConfigRes = {
  config: GuessConfig & { thumbnailUrl: string | null };
  schedule: { open: boolean; message: string };
  readiness: Record<string, { ok: boolean; reason: string; songs: number }>;
  ffmpeg: boolean;
  queue: { waiting: number; running: boolean };
};
const DIFFS: Difficulty[] = ['easy', 'medium', 'hard'];
const LABEL: Record<Difficulty, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
// One concert day. Night choices only appear when there is more than one night.
const NIGHTS = [1];
const MULTI_NIGHT = NIGHTS.length > 1;
const hint: React.CSSProperties = { margin: 0, fontSize: 13, color: 'var(--muted)' };
const head: React.CSSProperties = { padding: '20px 20px 16px', display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between', borderBottom: '2px solid var(--ink)' };
const td: React.CSSProperties = { padding: '10px 14px' };
const today = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);
const daysAgo = (n: number) => new Date(Date.now() + 6 * 3600_000 - n * 86_400_000).toISOString().slice(0, 10);
const toLocalInput = (iso: string) => (iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : '');
const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : '');
const fmt = (t: number) => new Date(t).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });

/** Admin → Games: Guess the Song settings, readiness, analytics, leaderboards and player sessions. */
export function GameManagement() {
  const [data, setData] = useState<ConfigRes | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try { setData(await adminApi<ConfigRes>('/games/guess-the-song')); setError(''); } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  if (!data) return error ? <p className="error" role="alert">{error}</p> : <p style={{ color: 'var(--muted)' }}>Loading game settings…</p>;
  return (
    <div style={{ display: 'grid', gap: 24 }}>
      <Settings data={data} onSaved={setData} reload={load} />
      <details className="card">
        <summary style={{ cursor: 'pointer', fontWeight: 700 }}>{MULTI_NIGHT ? 'Availability by difficulty and night' : 'Availability by difficulty'}</summary>
        <Readiness data={data} />
      </details>
      <details className="card">
        <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Game analytics</summary>
        <div style={{ display: 'grid', gap: 24, marginTop: 16 }}>
          <Analytics />
        </div>
      </details>
    </div>
  );
}

export function GuessLeaderboard() {
  const [config, setConfig] = useState<GuessConfig | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    adminApi<ConfigRes>('/games/guess-the-song')
      .then(({ config }) => setConfig(config))
      .catch((err: Error) => setError(err.message));
  }, []);

  if (error) return <p className="error" role="alert">{error}</p>;
  if (!config) return <p role="status">Loading Guess the Song leaderboard…</p>;
  return <AdminBoard defaultDifficulty={config.defaultDifficulty} difficulties={DIFFS.filter((d) => config.difficulties[d].enabled)} />;
}

// ───────── readiness / configuration warnings ─────────

function Readiness({ data }: { data: ConfigRes }) {
  const c = data.config;
  const modes = DIFFS.filter((d) => c.difficulties[d].enabled);
  const scopes = ['all', ...(MULTI_NIGHT ? NIGHTS : []).filter((n) => !c.nights.length || c.nights.includes(n)).map(String)];
  const problems = modes.filter((m) => !data.readiness[`${m}:all`]?.ok);
  return (
    <section className="card" style={{ overflow: 'hidden' }}>
      <div style={head}>
        <div>
          <h2 className="display" style={{ fontSize: 26 }}>Guess the Song status</h2>
          {!data.schedule.open && <p style={{ ...hint, marginTop: 4 }}>{data.schedule.message}</p>}
        </div>
        <span style={{ background: data.schedule.open && !problems.length ? 'var(--go)' : 'var(--sun)', border: '2px solid var(--ink)', borderRadius: 999, padding: '4px 12px', fontSize: 13, fontWeight: 700 }}>
          {!data.schedule.open ? 'Closed' : problems.length ? 'Needs songs' : 'Live'}
        </span>
      </div>
      <div style={{ padding: 20, display: 'grid', gap: 12 }}>
        {!data.ffmpeg && <p role="alert" style={{ margin: 0, padding: 12, borderRadius: 12, background: '#FFE1DC', fontWeight: 600 }}>FFmpeg isn&apos;t installed on the server: new songs and clips can&apos;t be processed. See README → FFmpeg.</p>}
        {problems.length > 0 && (
          <p role="alert" style={{ margin: 0, padding: 12, borderRadius: 12, background: '#FFF1C2', fontWeight: 600 }}>
            Players can&apos;t start {problems.map((p) => LABEL[p]).join(', ')} games yet. {data.readiness[`${problems[0]}:all`]?.reason} Add songs in Music library: upload, confirm rights, approve a clip, enable.
          </p>
        )}
        <div style={{ overflowX: 'auto' }}>
          <table style={{ borderCollapse: 'collapse', fontSize: 14, minWidth: 420 }}>
            <thead><tr style={{ textAlign: 'left' }}><th style={td}>Mode</th>{scopes.map((s) => <th key={s} style={td}>{s === 'all' ? 'Whole line-up' : `Night ${s}`}</th>)}</tr></thead>
            <tbody>
              {modes.map((m) => (
                <tr key={m} style={{ borderTop: '1px solid var(--sand)' }}>
                  <td style={{ ...td, fontWeight: 700 }}>{LABEL[m]} <small style={{ fontWeight: 400, color: 'var(--muted)' }}>{c.difficulties[m].clipSeconds}s clip</small></td>
                  {scopes.map((s) => {
                    const r = data.readiness[`${m}:${s}`];
                    return <td key={s} style={td} title={r?.reason}>{r?.ok ? <span style={{ color: '#1F7A45', fontWeight: 700 }}>Ready · {r.songs} songs</span> : <span style={{ color: '#8A4B00', fontWeight: 700 }}>{r?.songs ?? 0} songs</span>}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

// ───────── settings ─────────

function Settings({ data, onSaved, reload }: { data: ConfigRes; onSaved: (d: ConfigRes) => void; reload: () => void }) {
  const [c, setC] = useState(data.config);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => setC(data.config), [data.config]);
  const dirty = JSON.stringify(c) !== JSON.stringify(data.config);
  const modes = DIFFS.filter((d) => data.config.difficulties[d].enabled);
  const readyModes = modes.filter((d) => data.readiness[`${d}:all`]?.ok);
  const blockedModes = modes.filter((d) => !data.readiness[`${d}:all`]?.ok);
  const setDiff = (d: Difficulty, k: 'enabled' | 'clipSeconds' | 'answerSeconds', v: boolean | number) => setC({ ...c, difficulties: { ...c.difficulties, [d]: { ...c.difficulties[d], [k]: v } } });
  const maxScore = c.questionsPerSession * (c.scoring.basePoints + Math.floor(c.difficulties[c.defaultDifficulty].answerSeconds * c.scoring.bonusPerSecond));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      onSaved(await adminApi<ConfigRes>('/games/guess-the-song', { method: 'PUT', body: c }));
      setMsg({ ok: true, text: 'Saved. Changes apply to games started from now on.' });
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function thumb(f: File | undefined, remove = false) {
    setMsg(null);
    try {
      if (remove) await adminApi('/games/guess-the-song/thumbnail', { method: 'DELETE' });
      else if (f) { const form = new FormData(); form.set('file', f); await adminApi('/games/guess-the-song/thumbnail', { form }); }
      reload();
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    }
  }

  const num = (v: string) => (v === '' ? 0 : Number(v));
  const check = (label: string, checked: boolean, on: (v: boolean) => void) => (
    <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 600, minHeight: 32 }}><input type="checkbox" checked={checked} onChange={(e) => on(e.target.checked)} /> {label}</label>
  );

  return (
    <section className="card" style={{ overflow: 'hidden' }}>
      <div style={head}>
        <h2 className="display" style={{ fontSize: 26 }}>Guess the Song</h2>
        {dirty && <span style={{ fontSize: 13, fontWeight: 700, color: '#8A4B00' }}>Unsaved changes</span>}
      </div>
      <form onSubmit={save} style={{ padding: 20, display: 'grid', gap: 20 }}>
        <div role="status" style={{ padding: 14, borderRadius: 12, background: data.schedule.open && readyModes.length ? 'var(--paper)' : '#FFF1C2' }}>
          <strong>{!data.schedule.open ? 'Closed' : readyModes.length ? `Playable · ${readyModes.map((d) => LABEL[d]).join(', ')}` : 'Players can’t start yet'}</strong>
          {!data.schedule.open && <p style={hint}>{data.schedule.message}</p>}
          {blockedModes.map((d) => <p key={d} style={hint}>{LABEL[d]} · {data.readiness[`${d}:all`]?.reason}</p>)}
          {!!blockedModes.length && <p style={hint}>Use fewer questions or enable more songs in Game music.</p>}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20 }}>
          {check('Game switched on', c.enabled, (v) => setC({ ...c, enabled: v }))}
          <label className="field">Questions per game<input className="input" type="number" required min={1} max={20} value={c.questionsPerSession} onChange={(e) => setC({ ...c, questionsPerSession: num(e.target.value) })} style={{ height: 44, width: 150 }} /></label>
        </div>

        <details>
          <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Advanced settings</summary>
              <div style={{ display: 'grid', gap: 20, marginTop: 16 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20 }}>
              {check('Concert pass required to play', c.passRequired, (v) => setC({ ...c, passRequired: v }))}
              {check('Leaderboard on', c.leaderboardEnabled, (v) => setC({ ...c, leaderboardEnabled: v }))}
            </div>
            <div className="grid-auto" style={{ gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
              <label className="field">Title<input className="input" value={c.title} onChange={(e) => setC({ ...c, title: e.target.value })} maxLength={60} style={{ height: 44 }} /></label>
              <label className="field">Description<input className="input" value={c.description} onChange={(e) => setC({ ...c, description: e.target.value })} maxLength={200} style={{ height: 44 }} /></label>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
              {data.config.thumbnailUrl ? <img src={data.config.thumbnailUrl} alt="Game thumbnail" width={160} height={80} style={{ objectFit: 'cover', borderRadius: 12, border: '2px solid var(--ink)' }} /> : <span style={hint}>Using the built-in illustration.</span>}
              <label className="btn btn-ghost" style={{ minHeight: 40, fontSize: 14, cursor: 'pointer' }}>
                {data.config.thumbnailUrl ? 'Replace thumbnail' : 'Upload thumbnail'}
                <input type="file" accept=".jpg,.jpeg,.png,.webp" hidden onChange={(e) => { thumb(e.target.files?.[0]); e.target.value = ''; }} />
              </label>
              {data.config.thumbnailUrl && <button type="button" className="btn btn-ghost" onClick={() => thumb(undefined, true)} style={{ minHeight: 40, fontSize: 14 }}>Remove</button>}
              <span style={hint}>Wide image, about 2:1. JPG, PNG or WebP under 3 MB.</span>
            </div>

            <fieldset style={{ border: '2px solid var(--sand)', borderRadius: 16, padding: 16, margin: 0, display: 'grid', gap: 12 }}>
              <legend style={{ fontWeight: 800, padding: '0 6px' }}>Difficulty levels</legend>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ borderCollapse: 'collapse', fontSize: 14 }}>
                  <thead><tr style={{ textAlign: 'left' }}><th style={td}>Level</th><th style={td}>On</th><th style={td}>Default</th><th style={td}>Clip length (s)</th><th style={td}>Answer time (s)</th></tr></thead>
                  <tbody>
                    {DIFFS.map((d) => (
                      <tr key={d} style={{ borderTop: '1px solid var(--sand)' }}>
                        <td style={{ ...td, fontWeight: 700 }}>{LABEL[d]}</td>
                        <td style={td}><input type="checkbox" aria-label={`${LABEL[d]} on`} checked={c.difficulties[d].enabled || c.defaultDifficulty === d} disabled={c.defaultDifficulty === d} onChange={(e) => setDiff(d, 'enabled', e.target.checked)} /></td>
                        <td style={td}><input type="radio" name="default-difficulty" aria-label={`${LABEL[d]} is the default`} checked={c.defaultDifficulty === d} onChange={() => setC({ ...c, defaultDifficulty: d, difficulties: { ...c.difficulties, [d]: { ...c.difficulties[d], enabled: true } } })} /></td>
                        <td style={td}><input className="input" type="number" min={1} max={30} step={0.5} value={c.difficulties[d].clipSeconds} onChange={(e) => setDiff(d, 'clipSeconds', num(e.target.value))} style={{ height: 40, width: 90 }} aria-label={`${LABEL[d]} clip length`} /></td>
                        <td style={td}><input className="input" type="number" min={2} max={60} step={1} value={c.difficulties[d].answerSeconds} onChange={(e) => setDiff(d, 'answerSeconds', num(e.target.value))} style={{ height: 40, width: 90 }} aria-label={`${LABEL[d]} answer time`} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p style={hint}>Each level has its own leaderboard so scores stay fair. Easy prefers songs marked popular and wrong answers by other artists; Medium uses similar genres; Hard uses the same artist or genre. New clip lengths are cut for approved clips automatically.</p>
            </fieldset>

            <div className="grid-auto" style={{ gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
              <label className="field">Points for a right answer<input className="input" type="number" min={0} value={c.scoring.basePoints} onChange={(e) => setC({ ...c, scoring: { ...c.scoring, basePoints: num(e.target.value) } })} style={{ height: 44 }} /></label>
              <label className="field">Speed bonus per second left<input className="input" type="number" min={0} value={c.scoring.bonusPerSecond} onChange={(e) => setC({ ...c, scoring: { ...c.scoring, bonusPerSecond: num(e.target.value) } })} style={{ height: 44 }} /></label>
              <label className="field">Games per player per day <span style={{ fontWeight: 400, color: 'var(--muted-2)' }}>(0 = no limit)</span><input className="input" type="number" min={0} max={100} value={c.dailyAttemptLimit} onChange={(e) => setC({ ...c, dailyAttemptLimit: num(e.target.value) })} style={{ height: 44 }} /></label>
            </div>
            <p style={hint}>Max per game on {LABEL[c.defaultDifficulty]}: {maxScore.toLocaleString()} points ({c.questionsPerSession} × ({c.scoring.basePoints} + {c.difficulties[c.defaultDifficulty].answerSeconds}s × {c.scoring.bonusPerSecond})).</p>

            <div className="grid-auto" style={{ gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
              <label className="field">Opens <span style={{ fontWeight: 400, color: 'var(--muted-2)' }}>(empty = now)</span><input className="input" type="datetime-local" value={toLocalInput(c.startsAt)} onChange={(e) => setC({ ...c, startsAt: fromLocalInput(e.target.value) })} style={{ height: 44 }} /></label>
              <label className="field">Closes <span style={{ fontWeight: 400, color: 'var(--muted-2)' }}>(empty = never)</span><input className="input" type="datetime-local" value={toLocalInput(c.endsAt)} onChange={(e) => setC({ ...c, endsAt: fromLocalInput(e.target.value) })} style={{ height: 44 }} /></label>
              <label className="field">Overall leaderboard resets
                <select className="input" value={c.leaderboardReset} onChange={(e) => setC({ ...c, leaderboardReset: e.target.value as GuessConfig['leaderboardReset'] })} style={{ height: 44 }}>
                  <option value="never">Never</option><option value="weekly">Every week (Saturday)</option><option value="monthly">Every month</option>
                </select>
              </label>
              <label className="field">Leaderboard needs at least <span style={{ fontWeight: 400, color: 'var(--muted-2)' }}>answered questions</span><input className="input" type="number" min={0} max={20} value={c.leaderboardMinAnswered} onChange={(e) => setC({ ...c, leaderboardMinAnswered: num(e.target.value) })} style={{ height: 44 }} /></label>
            </div>

            {MULTI_NIGHT && <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
              <legend style={{ fontWeight: 600, fontSize: 14, marginBottom: 6 }}>Songs from concert nights <span style={{ fontWeight: 400, color: 'var(--muted-2)' }}>(none ticked = the whole library)</span></legend>
              {NIGHTS.map((n) => check(`Night ${n}`, c.nights.includes(n), (v) => setC({ ...c, nights: v ? [...c.nights, n].sort() : c.nights.filter((x) => x !== n) })))}
            </fieldset>}
          </div>
        </details>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
          <button className="btn btn-sun" type="submit" disabled={busy || !dirty} style={{ minHeight: 48 }}>{busy ? 'Saving…' : 'Save settings'}</button>
          {dirty && <button type="button" className="btn btn-ghost" onClick={() => setC(data.config)} style={{ minHeight: 44 }}>Undo</button>}
          {msg && <p role={msg.ok ? 'status' : 'alert'} className={msg.ok ? undefined : 'error'} style={msg.ok ? { margin: 0, fontWeight: 600, color: '#1F7A45' } : undefined}>{msg.text}</p>}
        </div>
      </form>
    </section>
  );
}

// ───────── analytics ─────────

type Song = { songId: string; title: string; artist: string; plays: number; correct: number; correctRate: number };
type AnalyticsRes = {
  totals: { playerDays: number; uniquePlayers: number; sessions: number; completed: number; abandoned: number; active: number; invalid: number; avgScore: number; avgAccuracy: number; avgDurationSec: number; highestScore: number };
  daily: { date: string; sessions: number; completed: number; players: number }[];
  mostPlayed: Song[]; easiest: Song[]; hardest: Song[];
};

function Analytics() {
  const [from, setFrom] = useState(daysAgo(29));
  const [to, setTo] = useState(today());
  const [night, setNight] = useState('all');
  const [a, setA] = useState<AnalyticsRes | null>(null);
  const [error, setError] = useState('');
  const qs = useMemo(() => new URLSearchParams({ from, to, night }).toString(), [from, to, night]);
  useEffect(() => {
    adminApi<AnalyticsRes>(`/games/guess-the-song/analytics?${qs}`).then((r) => { setA(r); setError(''); }).catch((e) => setError((e as Error).message));
  }, [qs]);
  const t = a?.totals;
  const cards: [string, string][] = t ? [
    ['Unique players', String(t.uniquePlayers)],
    ['Total players (per day)', String(t.playerDays)],
    ['Games started', String(t.sessions)],
    ['Completed', String(t.completed)],
    ['Abandoned', String(t.abandoned)],
    ['Average score', String(t.avgScore)],
    ['Average accuracy', `${t.avgAccuracy}%`],
    ['Average game length', `${Math.round(t.avgDurationSec)}s`],
    ['Highest score', String(t.highestScore)],
  ] : [];
  return (
    <section className="card" style={{ overflow: 'hidden' }}>
      <div style={head}>
        <h2 className="display" style={{ fontSize: 26 }}>Analytics</h2>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <input className="input" type="date" aria-label="From" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} style={{ height: 44, width: 160 }} />
          <input className="input" type="date" aria-label="To" value={to} min={from} max={today()} onChange={(e) => e.target.value && setTo(e.target.value)} style={{ height: 44, width: 160 }} />
          {MULTI_NIGHT && <select className="input" aria-label="Concert" value={night} onChange={(e) => setNight(e.target.value)} style={{ height: 44, width: 'auto' }}>
            <option value="all">All games</option>{NIGHTS.map((n) => <option key={n} value={n}>Night {n} games</option>)}
          </select>}
          <a className="btn btn-gp" href={`/api/admin/games/guess-the-song/analytics?${qs}&format=csv&section=daily`} style={{ minHeight: 44, fontSize: 14 }}>Daily CSV</a>
          <a className="btn btn-gp" href={`/api/admin/games/guess-the-song/analytics?${qs}&format=csv&section=songs`} style={{ minHeight: 44, fontSize: 14 }}>Songs CSV</a>
        </div>
      </div>
      {error && <p className="error" role="alert" style={{ padding: '12px 20px 0' }}>{error}</p>}
      {a && (
        <div style={{ padding: 20, display: 'grid', gap: 20 }}>
          <div className="grid-auto" style={{ gap: 10, gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
            {cards.map(([k, v]) => (
              <div key={k} style={{ border: '2px solid var(--ink)', borderRadius: 16, padding: '12px 14px' }}>
                <p style={{ margin: 0, fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--muted-2)' }}>{k}</p>
                <p className="display" style={{ fontSize: 30, marginTop: 4 }}>{v}</p>
              </div>
            ))}
          </div>
          <Trend daily={a.daily} />
          <div className="grid-auto" style={{ gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))' }}>
            <SongTable title="Most played" rows={a.mostPlayed} />
            <SongTable title="Most often guessed right" rows={a.easiest} />
            <SongTable title="Hardest to guess" rows={a.hardest} />
          </div>
          <p style={hint}>&quot;Total players&quot; counts a player once per day they played; &quot;unique&quot; counts each GP number once. Right-answer rates need 3+ plays.</p>
        </div>
      )}
    </section>
  );
}

function Trend({ daily }: { daily: AnalyticsRes['daily'] }) {
  if (!daily.length) return <p style={hint}>No games in this period.</p>;
  const W = 800, H = 180, max = Math.max(1, ...daily.map((d) => d.sessions));
  const bw = W / daily.length;
  return (
    <figure style={{ margin: 0 }}>
      <figcaption style={{ fontWeight: 700, marginBottom: 8 }}>Daily participation <span style={{ fontWeight: 400, fontSize: 13, color: 'var(--muted)' }}>· bars: games started, dark: completed</span></figcaption>
      <svg viewBox={`0 0 ${W} ${H + 24}`} width="100%" role="img" aria-label={`Games per day from ${daily[0].date} to ${daily[daily.length - 1].date}, peak ${max}`}>
        {daily.map((d, i) => {
          const h = (d.sessions / max) * H;
          const hc = (d.completed / max) * H;
          return (
            <g key={d.date}>
              <title>{`${d.date}: ${d.sessions} games, ${d.completed} completed, ${d.players} players`}</title>
              <rect x={i * bw + bw * 0.15} y={H - h} width={bw * 0.7} height={h} rx={3} fill="var(--gp)" />
              <rect x={i * bw + bw * 0.15} y={H - hc} width={bw * 0.7} height={hc} rx={3} fill="var(--ink)" />
              {(daily.length <= 14 || i % Math.ceil(daily.length / 10) === 0) && <text x={i * bw + bw / 2} y={H + 18} textAnchor="middle" fontSize="12" fill="var(--muted)">{d.date.slice(5)}</text>}
            </g>
          );
        })}
      </svg>
      <details><summary style={{ cursor: 'pointer', fontSize: 13 }}>Show the numbers</summary>
        <table style={{ borderCollapse: 'collapse', fontSize: 13, marginTop: 8 }}>
          <thead><tr><th style={td}>Date</th><th style={td}>Games</th><th style={td}>Completed</th><th style={td}>Players</th></tr></thead>
          <tbody>{daily.map((d) => <tr key={d.date}><td style={td}>{d.date}</td><td style={td}>{d.sessions}</td><td style={td}>{d.completed}</td><td style={td}>{d.players}</td></tr>)}</tbody>
        </table>
      </details>
    </figure>
  );
}

function SongTable({ title, rows }: { title: string; rows: Song[] }) {
  return (
    <div>
      <p style={{ margin: '0 0 8px', fontWeight: 700 }}>{title}</p>
      {rows.length === 0 ? <p style={hint}>Not enough plays yet.</p> : (
        <ol style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 4, fontSize: 14 }}>
          {rows.map((r) => <li key={r.songId}><strong>{r.title}</strong> · {r.artist} <span style={{ color: 'var(--muted)' }}>({r.plays} plays, {r.correctRate}% right)</span></li>)}
        </ol>
      )}
    </div>
  );
}

// ───────── leaderboard (full numbers) ─────────

type AdminRow = { rank: number; fullName: string; fullGp: string; score: number; accuracy: number; avgResponseMs: number; games: number };

function AdminBoard({ defaultDifficulty, difficulties }: { defaultDifficulty: Difficulty; difficulties: Difficulty[] }) {
  const [board, setBoard] = useState('overall');
  const [difficulty, setDifficulty] = useState<Difficulty>(defaultDifficulty);
  const [date, setDate] = useState(today());
  const [night, setNight] = useState(1);
  const [rows, setRows] = useState<AdminRow[] | null>(null);
  const qs = useMemo(() => new URLSearchParams({ board, difficulty, date, night: String(night) }).toString(), [board, difficulty, date, night]);
  useEffect(() => { adminApi<{ rows: AdminRow[] }>(`/games/guess-the-song/leaderboard?${qs}`).then((r) => setRows(r.rows)).catch(() => setRows([])); }, [qs]);
  return (
    <section className="card" style={{ overflow: 'hidden' }}>
      <div style={head}>
        <div>
          <h2 className="display" style={{ fontSize: 26 }}>Guess the Song</h2>
          <p style={{ ...hint, marginTop: 4 }}>Best game per player, with full numbers for contacting winners.</p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <select className="input" aria-label="Board" value={board} onChange={(e) => setBoard(e.target.value)} style={{ height: 44, width: 'auto' }}>
            <option value="overall">Overall</option><option value="daily">Daily</option>{MULTI_NIGHT && <option value="concert">By concert</option>}
          </select>
          {difficulties.length > 1 && <select className="input" aria-label="Difficulty" value={difficulty} onChange={(e) => setDifficulty(e.target.value as Difficulty)} style={{ height: 44, width: 'auto' }}>{difficulties.map((d) => <option key={d} value={d}>{LABEL[d]}</option>)}</select>}
          {board === 'daily' && <input className="input" type="date" aria-label="Day" value={date} max={today()} onChange={(e) => e.target.value && setDate(e.target.value)} style={{ height: 44, width: 160 }} />}
          {board === 'concert' && MULTI_NIGHT && <select className="input" aria-label="Night" value={night} onChange={(e) => setNight(Number(e.target.value))} style={{ height: 44, width: 'auto' }}>{NIGHTS.map((n) => <option key={n} value={n}>Night {n}</option>)}</select>}
          <a className="btn btn-gp" href={`/api/admin/games/guess-the-song/leaderboard?${qs}&format=csv`} style={{ minHeight: 44, fontSize: 14 }}>Export CSV</a>
        </div>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
          <thead><tr style={{ background: 'var(--paper)', textAlign: 'left' }}>{['#', 'Name', 'GP no.', 'Best score', 'Accuracy', 'Avg answer', 'Games'].map((h) => <th key={h} style={{ ...td, whiteSpace: 'nowrap' }}>{h}</th>)}</tr></thead>
          <tbody>
            {rows?.slice(0, 100).map((r) => (
              <tr key={r.fullGp} style={{ borderTop: '1px solid var(--sand)', background: r.rank <= 3 ? 'rgba(255,210,63,.25)' : undefined }}>
                <td style={{ ...td, fontWeight: 700 }}>{r.rank}</td><td style={{ ...td, fontWeight: 600 }}>{r.fullName || 'Unknown'}</td>
                <td style={{ ...td, fontFamily: 'ui-monospace, monospace' }}>{r.fullGp}</td><td style={{ ...td, fontWeight: 700 }}>{r.score}</td>
                <td style={td}>{r.accuracy}%</td><td style={td}>{(r.avgResponseMs / 1000).toFixed(1)}s</td><td style={td}>{r.games}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows && rows.length === 0 && <p style={{ padding: 28, margin: 0, textAlign: 'center', color: 'var(--muted)' }}>No ranked games yet.</p>}
      </div>
    </section>
  );
}

// ───────── sessions (participation, invalidation) ─────────

type SessionRow = { id: string; gp: string; name: string; difficulty: Difficulty; night: number | null; date: string; status: string; invalid: { reason: string } | null; score: number; correct: number; questions: number; accuracy: number | null; avgResponseMs: number | null; voids: number; suspicious: boolean; createdAt: number };

export function Sessions() {
  const [date, setDate] = useState('');
  const [status, setStatus] = useState('');
  const [suspicious, setSuspicious] = useState(false);
  const [q, setQ] = useState('');
  const [data, setData] = useState<{ total: number; sessions: SessionRow[] } | null>(null);
  const [error, setError] = useState('');
  const qs = useMemo(() => new URLSearchParams({ date, status, q, ...(suspicious ? { suspicious: '1' } : {}) }).toString(), [date, status, q, suspicious]);
  const load = useCallback(() => adminApi<{ total: number; sessions: SessionRow[] }>(`/games/guess-the-song/sessions?${qs}`).then(setData).catch((e) => setError((e as Error).message)), [qs]);
  useEffect(() => { load(); }, [load]);

  async function setInvalid(r: SessionRow, invalid: boolean) {
    const reason = invalid ? prompt(`Why is this game (${r.name || r.gp}, ${r.score} points) being invalidated? It will be removed from every leaderboard.`) : '';
    if (invalid && reason === null) return;
    try {
      await adminApi('/games/guess-the-song/sessions', { body: { id: r.id, invalid, reason } });
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <section className="card" style={{ overflow: 'hidden' }}>
      <div style={head}>
        <div>
          <h2 className="display" style={{ fontSize: 26 }}>Guess the Song sessions</h2>
          <p style={{ ...hint, marginTop: 4 }}>Every game started. &quot;Check&quot; marks right answers faster than 0.4 s. Invalidated games leave all leaderboards.</p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <input className="input" type="search" placeholder="Name, number or session" aria-label="Search sessions" value={q} onChange={(e) => setQ(e.target.value)} style={{ height: 44, width: 200 }} />
          <input className="input" type="date" aria-label="Day" value={date} onChange={(e) => setDate(e.target.value)} style={{ height: 44, width: 160 }} />
          <select className="input" aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} style={{ height: 44, width: 'auto' }}>
            <option value="">Any status</option><option value="completed">Completed</option><option value="active">Playing</option><option value="abandoned">Abandoned</option><option value="invalid">Invalidated</option>
          </select>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontWeight: 600 }}><input type="checkbox" checked={suspicious} onChange={(e) => setSuspicious(e.target.checked)} /> Only flagged</label>
          <a className="btn btn-gp" href={`/api/admin/games/guess-the-song/sessions?${qs}&format=csv`} style={{ minHeight: 44, fontSize: 14 }}>Export CSV</a>
        </div>
      </div>
      {error && <p className="error" role="alert" style={{ padding: '12px 20px 0' }}>{error}</p>}
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
          <thead><tr style={{ background: 'var(--paper)', textAlign: 'left' }}>{['Started', 'Player', 'Mode', 'Status', 'Score', 'Right', 'Accuracy', 'Audio fails', ''].map((h) => <th key={h} style={{ ...td, whiteSpace: 'nowrap' }}>{h}</th>)}</tr></thead>
          <tbody>
            {data?.sessions.map((r) => (
              <tr key={r.id} style={{ borderTop: '1px solid var(--sand)', opacity: r.invalid ? 0.55 : 1 }}>
                <td style={{ ...td, whiteSpace: 'nowrap', color: 'var(--muted)' }}>{fmt(r.createdAt)}</td>
                <td style={td}><strong>{r.name || 'Unknown'}</strong><br /><span style={{ fontFamily: 'ui-monospace, monospace', fontSize: 13 }}>{r.gp}</span></td>
                <td style={td}>{LABEL[r.difficulty]}{r.night ? ` · N${r.night}` : ''}</td>
                <td style={td}>{r.invalid ? <span style={{ color: '#b42318', fontWeight: 700 }} title={r.invalid.reason}>Invalidated</span> : r.status}{r.suspicious && <><br /><span style={{ color: '#b42318', fontWeight: 700, fontSize: 12 }}>Check</span></>}</td>
                <td style={{ ...td, fontWeight: 700 }}>{r.score}</td>
                <td style={td}>{r.correct}/{r.questions}</td>
                <td style={td}>{r.accuracy === null ? '—' : `${r.accuracy}%`}</td>
                <td style={td}>{r.voids}</td>
                <td style={{ ...td, textAlign: 'right' }}>
                  {r.status === 'completed' && <button className="btn btn-ghost" onClick={() => setInvalid(r, !r.invalid)} style={{ minHeight: 36, padding: '0 12px', fontSize: 13 }}>{r.invalid ? 'Restore' : 'Invalidate'}</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {data && data.sessions.length === 0 && <p style={{ padding: 28, margin: 0, textAlign: 'center', color: 'var(--muted)' }}>No games match.</p>}
        {data && data.total > data.sessions.length && <p style={{ ...hint, padding: 14 }}>Showing the newest {data.sessions.length} of {data.total}. Export CSV for all.</p>}
      </div>
    </section>
  );
}
