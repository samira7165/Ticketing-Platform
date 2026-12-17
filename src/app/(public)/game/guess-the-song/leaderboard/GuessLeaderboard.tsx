'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { dhakaDate } from '@/lib/game';
import { gameApi } from '@/lib/player-client';

type Board = 'overall' | 'daily' | 'concert';
type Row = { rank: number; name: string; gp: string; score: number; accuracy: number; avgResponseMs: number; games: number; you: boolean };
type Res = { board: Board; players: number; rows: Row[]; me: Row | null };
type Info = { game: { title: string; defaultDifficulty: string; difficulties: { id: string }[]; nights: { id: number; label: string; headliner: string }[]; leaderboardEnabled: boolean } };

const LABEL: Record<string, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
const REFRESH_MS = 30_000;

export function GuessLeaderboard() {
  const today = dhakaDate();
  const [info, setInfo] = useState<Info | null>(null);
  const [board, setBoard] = useState<Board>('overall');
  const [difficulty, setDifficulty] = useState('');
  const [date, setDate] = useState(today);
  const [night, setNight] = useState(1);
  const [data, setData] = useState<Res | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    gameApi<Info>('/games/guess-the-song').then((r) => {
      setInfo(r);
      setDifficulty(r.game.defaultDifficulty);
      if (r.game.nights[0]) setNight(r.game.nights[0].id);
    }).catch((e) => setError((e as Error).message));
  }, []);

  const load = useCallback(async () => {
    if (!difficulty) return;
    const q = new URLSearchParams({ board, difficulty, ...(board === 'daily' ? { date } : {}), ...(board === 'concert' ? { night: String(night) } : {}) });
    try {
      setData(await gameApi<Res>(`/games/guess-the-song/leaderboard?${q}`));
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, [board, difficulty, date, night]);

  useEffect(() => {
    setData(null);
    load();
    const t = setInterval(load, REFRESH_MS);
    return () => clearInterval(t);
  }, [load]);

  const rows = data?.rows ?? [];
  const meOutside = data?.me && !rows.some((r) => r.you) ? data.me : null;

  return (
    <section className="wrap" style={{ paddingBottom: 96, maxWidth: 960 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', marginBottom: 20 }}>
        <div role="tablist" aria-label="Leaderboard" className="gts-tabs">
          {/* One concert day: "By concert" only shows if there is more than one night */}
          {([['overall', 'Overall'], ['daily', 'Daily'], ['concert', 'By concert']] as const).filter(([id]) => id !== 'concert' || (info?.game.nights.length ?? 0) > 1).map(([id, label]) => (
            <button key={id} role="tab" aria-selected={board === id} onClick={() => setBoard(id)}>{label}</button>
          ))}
        </div>
        {info && info.game.difficulties.length > 1 && (
          <div role="tablist" aria-label="Difficulty" className="gts-tabs">
            {info.game.difficulties.map((d) => <button key={d.id} role="tab" aria-selected={difficulty === d.id} onClick={() => setDifficulty(d.id)}>{LABEL[d.id]}</button>)}
          </div>
        )}
        {board === 'daily' && (
          <label><span className="sr-only">Day</span>
            <input className="input" type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} style={{ height: 48, width: 170 }} />
          </label>
        )}
        {board === 'concert' && info && (
          <label><span className="sr-only">Concert night</span>
            <select className="input" value={night} onChange={(e) => setNight(Number(e.target.value))} style={{ height: 48, width: 'auto' }}>
              {info.game.nights.map((n) => <option key={n.id} value={n.id}>{n.label}{n.headliner ? ` · ${n.headliner}` : ''}</option>)}
            </select>
          </label>
        )}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
        <h2 className="display" style={{ fontSize: 30 }}>
          {board === 'overall' ? 'Top players' : board === 'daily' ? (date === today ? 'Today’s top players' : `Top players · ${date}`) : 'Concert top players'}
          {difficulty && info && info.game.difficulties.length > 1 ? ` · ${LABEL[difficulty]}` : ''}
        </h2>
        <span aria-live="polite" style={{ fontSize: 14, color: 'var(--muted-2)' }}>{data ? `${data.players} ${data.players === 1 ? 'player' : 'players'}` : ''}</span>
      </div>

      {error && !data ? (
        <div className="card" style={{ padding: 24 }}><p role="alert" style={{ margin: 0, fontWeight: 600 }}>{error}</p></div>
      ) : !data ? (
        <p style={{ color: 'var(--muted)' }}>Loading the board…</p>
      ) : rows.length === 0 ? (
        <div className="card" style={{ padding: 28, display: 'grid', gap: 12, justifyItems: 'start' }}>
          <p className="display" style={{ fontSize: 26 }}>No scores yet.</p>
          <p style={{ margin: 0, color: 'var(--muted)' }}>Be the first name on this board.</p>
          <Link className="btn btn-sun" href="/game/guess-the-song">Play Guess the Song</Link>
        </div>
      ) : (
        <div className="card" style={{ overflowX: 'auto' }}>
          <table className="game-board lb-table gts-board">
            <thead>
              <tr><th scope="col">#</th><th scope="col">Player</th><th scope="col">Best</th><th scope="col" className="lb-wide">Accuracy</th><th scope="col" className="lb-wide">Games</th></tr>
            </thead>
            <tbody>
              {[...rows, ...(meOutside ? [meOutside] : [])].map((r, i) => (
                <tr key={`${r.rank}-${i}`} className={r.you ? 'is-me' : r.rank <= 3 ? 'is-top' : undefined}>
                  <td><span className={`gts-rank gts-rank-${Math.min(r.rank, 4)}`}>{r.rank}</span></td>
                  <td>
                    <strong>{r.name}{r.you && ' (you)'}</strong>
                    <small style={{ display: 'block', color: 'var(--muted-2)', fontVariantNumeric: 'tabular-nums' }}>{r.gp}</small>
                  </td>
                  <td><strong>{r.score.toLocaleString()}</strong></td>
                  <td className="lb-wide">{Math.round(r.accuracy)}%</td>
                  <td className="lb-wide">{r.games}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div style={{ marginTop: 24, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
        <Link className="btn btn-sun" href="/game/guess-the-song">Play now</Link>
        <p style={{ margin: 0, fontSize: 14, color: 'var(--muted-2)', flex: '1 1 260px' }}>
          Each player&apos;s best game counts, not the total. Ties go to higher accuracy, then faster answers. Numbers show only the first and last 3 digits.
        </p>
      </div>
    </section>
  );
}
