'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { dhakaDate, type LeaderboardResponse, type LeaderRow } from '@/lib/game';
import type { Pass } from '@/lib/store';
import { maskNumber } from '@/lib/validate';

const REFRESH_MS = 20_000;
type Scope = 'day' | 'all';

const shiftDate = (d: string, days: number) => new Date(Date.parse(`${d}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const niceDate = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' });

export function Leaderboard() {
  const today = dhakaDate();
  const [scope, setScope] = useState<Scope>('day');
  const [date, setDate] = useState(today);
  const [board, setBoard] = useState<LeaderboardResponse | null>(null);
  const [error, setError] = useState('');
  const [mine, setMine] = useState<Set<string>>(new Set());

  // Highlight this device's GP numbers (they arrive masked, so compare masked forms).
  useEffect(() => {
    try {
      const saved: Pass[] = JSON.parse(localStorage.getItem('gpc-passes') || '[]');
      setMine(new Set(saved.map((p) => maskNumber(p.gp))));
    } catch {}
  }, []);

  const load = useCallback(async () => {
    try {
      setBoard(await api<LeaderboardResponse>(scope === 'all' ? '/game/leaderboard?scope=all' : `/game/leaderboard?date=${date}`));
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, [scope, date]);

  useEffect(() => {
    setBoard(null);
    load();
    const t = setInterval(load, REFRESH_MS);
    return () => clearInterval(t);
  }, [load]);

  const rows = board?.rows ?? [];
  const top = rows.slice(0, 3);
  const rest = rows.slice(3);
  const meRow = rows.find((r) => mine.has(r.gp));

  return (
    <section className="wrap" style={{ paddingBottom: 96, maxWidth: 880 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
        <div role="tablist" aria-label="Leaderboard" style={{ display: 'flex', gap: 4, background: 'var(--sand)', padding: 4, borderRadius: 999 }}>
          {([['day', 'Daily'], ['all', 'All time']] as const).map(([id, label]) => (
            <button key={id} role="tab" aria-selected={scope === id} onClick={() => setScope(id)}
              style={{ border: 0, borderRadius: 999, minHeight: 44, padding: '0 20px', fontWeight: 700, fontSize: 15, background: scope === id ? 'var(--ink)' : 'transparent', color: scope === id ? 'var(--paper)' : 'var(--ink)' }}>
              {label}
            </button>
          ))}
        </div>
        {scope === 'day' && (
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <button className="btn btn-ghost lb-step" onClick={() => setDate(shiftDate(date, -1))} aria-label="Previous day">&lsaquo;</button>
            <label>
              <span className="sr-only">Pick a day</span>
              <input className="input" type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} style={{ height: 48, width: 170 }} />
            </label>
            <button className="btn btn-ghost lb-step" onClick={() => setDate(shiftDate(date, 1))} disabled={date >= today} aria-label="Next day">&rsaquo;</button>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
        <h2 className="display" style={{ fontSize: 32 }}>
          {scope === 'all' ? 'All-time top 20' : date === today ? 'Today’s top 20' : `Top 20 · ${niceDate(date)}`}
        </h2>
        <span aria-live="polite" style={{ fontSize: 14, color: 'var(--muted-2)' }}>
          {board ? `${board.players} ${board.players === 1 ? 'player' : 'players'}` : ''}
        </span>
      </div>

      {error && !board ? (
        <div className="card" style={{ padding: 24, display: 'grid', gap: 12, justifyItems: 'start' }}>
          <p role="alert" style={{ margin: 0, fontWeight: 600 }}>{error}</p>
          <button className="btn btn-ghost" onClick={load}>Try again</button>
        </div>
      ) : !board ? (
        <p style={{ color: 'var(--muted)' }}>Loading the board…</p>
      ) : rows.length === 0 ? (
        <div className="card" style={{ padding: 28, display: 'grid', gap: 12, justifyItems: 'start' }}>
          <p className="display" style={{ fontSize: 26 }}>{scope === 'day' && date < today ? 'Nobody played that day.' : 'No scores yet.'}</p>
          <p style={{ margin: 0, color: 'var(--muted)' }}>Be the first name on the board. Five lines, ten seconds each.</p>
          <Link className="btn btn-sun" href="/game/finish-the-line">Play today&apos;s challenge</Link>
        </div>
      ) : (
        <>
          <ol className="lb-podium" aria-label="Top three">
            {top.map((r) => <Podium key={r.rank} r={r} me={mine.has(r.gp)} scope={scope} />)}
          </ol>

          {rest.length > 0 && (
            <div className="card" style={{ marginTop: 16, overflowX: 'auto' }}>
              <table className="game-board lb-table">
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">Player</th>
                    <th scope="col">Right</th>
                    {scope === 'all' && <th scope="col" className="lb-wide">Days</th>}
                    <th scope="col">Points</th>
                  </tr>
                </thead>
                <tbody>
                  {rest.map((r) => {
                    const me = mine.has(r.gp);
                    return (
                      <tr key={r.rank} className={me ? 'is-me' : undefined}>
                        <td>{r.rank}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>{r.gp}{me && <strong> (you)</strong>}</td>
                        <td>{r.correct}/{r.answered}</td>
                        {scope === 'all' && <td className="lb-wide">{r.days}</td>}
                        <td><strong>{r.points.toLocaleString()}</strong></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      <div style={{ marginTop: 24, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
        <Link className="btn btn-sun" href="/game/finish-the-line">{meRow ? 'Back to the game' : 'Play today’s challenge'}</Link>
        <p style={{ margin: 0, fontSize: 14, color: 'var(--muted-2)', flex: '1 1 260px' }}>
          {meRow ? `You're number ${meRow.rank} with ${meRow.points.toLocaleString()} points. ` : 'Numbers show only the first and last 3 digits. '}
          Ties go to more right answers, then whoever finished first.
        </p>
      </div>
    </section>
  );
}

function Podium({ r, me, scope }: { r: LeaderRow; me: boolean; scope: Scope }) {
  return (
    <li className={`lb-place lb-place-${r.rank}${me ? ' is-me' : ''}`}>
      <span className="lb-rank" aria-label={`Rank ${r.rank}`}>{r.rank}</span>
      <span className="lb-gp">{r.gp}{me && <strong> (you)</strong>}</span>
      <span className="lb-points">{r.points.toLocaleString()}<small> pts</small></span>
      <span className="lb-meta">
        {r.correct}/{r.answered} right{scope === 'all' ? ` · ${r.days} ${r.days === 1 ? 'day' : 'days'}` : ''}{r.streak > 1 ? ` · streak ${r.streak}` : ''}
      </span>
    </li>
  );
}
