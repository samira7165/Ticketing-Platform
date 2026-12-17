'use client';

import Link from 'next/link';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { api } from '@/lib/api';
import type { Pass, PublicRequest } from '@/lib/store';

const REFRESH_MS = 20_000;

type Night = { id: number; label: string };
type Board = { total: number; requests: PublicRequest[] };
type Mine = { mine: string[]; left?: number };

const buzz = (ms: number) => {
  try { if (matchMedia('(pointer: coarse)').matches) navigator.vibrate?.(ms); } catch {}
};

export function RequestBoard({ nights }: { nights: Night[] }) {
  const [passes, setPasses] = useState<Pass[]>([]);
  const [night, setNight] = useState(nights[0].id);
  const [board, setBoard] = useState<Board | null>(null);
  const [mine, setMine] = useState<string[]>([]);
  const [left, setLeft] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [bumped, setBumped] = useState<string | null>(null);
  const [boardError, setBoardError] = useState('');

  // The pass saved on this device when the visitor registered (see RegisterFlow).
  useEffect(() => {
    try {
      const saved: Pass[] = JSON.parse(localStorage.getItem('gpc-passes') || '[]');
      setPasses(saved);
      const mine = saved.filter((p) => nights.some((n) => n.id === p.day));
      if (mine.length) setNight(Math.min(...mine.map((p) => p.day)));
    } catch {}
  }, []);

  const pass = passes.find((p) => p.day === night) ?? null;
  const who = useMemo(() => (pass ? { passId: pass.id, gp: pass.gp, night } : null), [pass, night]);

  const loadBoard = useCallback(async () => {
    try {
      setBoard(await api<Board>(`/requests?night=${night}`));
      setBoardError('');
    } catch {
      setBoardError("We couldn't load the list right now.");
    }
  }, [night]);

  useEffect(() => {
    setBoard(null);
    setBoardError('');
    setError('');
    setNotice('');
    loadBoard();
    const t = setInterval(loadBoard, REFRESH_MS);
    return () => clearInterval(t);
  }, [loadBoard]);

  useEffect(() => {
    setMine([]);
    setLeft(null);
    if (!who) return;
    api<Mine>('/requests/mine', who)
      .then((r) => { setMine(r.mine); setLeft(r.left ?? null); })
      .catch((e) => setError((e as Error).message));
  }, [who]);

  // Put a changed request into the board and keep it sorted the same way the server does.
  function applyRequest(r: PublicRequest) {
    setBoard((b) => {
      if (!b) return b;
      const others = b.requests.filter((x) => x.id !== r.id);
      const requests = (r.votes > 0 ? [...others, r] : others).sort((a, c) => c.votes - a.votes || a.createdAt - c.createdAt);
      return { total: b.total + (b.requests.some((x) => x.id === r.id) ? 0 : 1) - (r.votes > 0 ? 0 : 1), requests };
    });
    setBumped(r.id);
  }

  async function vote(id: string) {
    if (!who) return;
    setError('');
    try {
      const r = await api<{ voted: boolean; request: PublicRequest; mine: string[] }>('/requests/vote', { ...who, id });
      setMine(r.mine);
      applyRequest(r.request);
      buzz(r.voted ? 10 : 4);
    } catch (e) {
      setError((e as Error).message);
      loadBoard();
    }
  }

  async function suggest(e: React.FormEvent) {
    e.preventDefault();
    if (!who) return;
    setError('');
    setNotice('');
    if (title.trim().length < 2) return setError('Type the song name.');
    setBusy(true);
    try {
      const r = await api<{ merged: boolean; request: PublicRequest; mine: string[] }>('/requests', { ...who, title, artist });
      setMine(r.mine);
      applyRequest(r.request);
      if (!r.merged && left !== null) setLeft(left - 1);
      setNotice(r.merged ? `"${r.request.title}" was already on the list. We added your +1.` : `"${r.request.title}" is on the list. Get your friends to +1 it.`);
      setTitle('');
      setArtist('');
      buzz(14);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  // While typing, show songs already on the board so people +1 instead of splitting the vote.
  const matches = useMemo(() => {
    const q = title.trim().toLowerCase();
    if (q.length < 2 || !board) return [];
    return board.requests.filter((r) => r.title.toLowerCase().includes(q)).slice(0, 3);
  }, [title, board]);

  const top = board?.requests[0]?.votes ?? 1;

  return (
    <section className="wrap" style={{ paddingBottom: 96 }}>
      {/* One concert day: tabs only appear if there is ever more than one */}
      {nights.length > 1 && <div role="tablist" aria-label="Night" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 24 }}>
        {nights.map((n) => {
          const on = n.id === night;
          const has = passes.some((p) => p.day === n.id);
          return (
            <button key={n.id} role="tab" aria-selected={on} onClick={() => setNight(n.id)}
              style={{ minHeight: 44, padding: '0 18px', borderRadius: 999, border: '2px solid var(--ink)', background: on ? 'var(--ink)' : '#fff', color: on ? 'var(--paper)' : 'var(--ink)', fontWeight: 600, fontSize: 15, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              {n.label}
              {has && <span aria-label="you have a pass" style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--go)' }} />}
            </button>
          );
        })}
      </div>}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 28, alignItems: 'flex-start' }}>
        {/* Ask */}
        <div className="req-ask" style={{ flex: '1 1 340px', minWidth: 0 }}>
          {pass ? (
            <form onSubmit={suggest} className="card" style={{ padding: 24, display: 'grid', gap: 14 }}>
              <p className="display" style={{ fontSize: 28 }}>Request a song</p>
              <label className="field">
                Song name
                <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder="e.g. the one everyone screams" autoComplete="off" />
              </label>
              {matches.length > 0 && (
                <div style={{ display: 'grid', gap: 6 }}>
                  <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: 'var(--muted)' }}>Already on the list. +1 it instead?</p>
                  {matches.map((m) => {
                    const voted = mine.includes(m.id);
                    return (
                      <button key={m.id} type="button" onClick={() => !voted && vote(m.id).then(() => setTitle(''))}
                        style={{ textAlign: 'left', minHeight: 44, padding: '8px 12px', borderRadius: 12, border: '2px solid var(--ink)', background: voted ? 'var(--sand)' : 'var(--sun)', fontWeight: 600, fontSize: 14 }}>
                        {voted ? '✓ ' : '+1 '}{m.title}{m.artist && <span style={{ fontWeight: 400 }}> · {m.artist}</span>}
                      </button>
                    );
                  })}
                </div>
              )}
              <label className="field">
                Artist or band <span style={{ fontWeight: 400, color: 'var(--muted-2)' }}>(optional)</span>
                <input className="input" value={artist} onChange={(e) => setArtist(e.target.value)} maxLength={60} autoComplete="off" />
              </label>
              <button className="btn btn-sun" type="submit" disabled={busy || left === 0} style={{ minHeight: 52 }}>
                {busy ? 'Sending…' : 'Send request'}
              </button>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
                Requesting as {pass.name.split(' ')[0]} for {nights.find((n) => n.id === night)?.label}.{' '}
                {left !== null && (left > 0 ? `${left} new ${left === 1 ? 'song' : 'songs'} left. +1s are unlimited.` : 'You have used your 3 requests. You can still +1 songs.')}
              </p>
              {notice && <p role="status" style={{ margin: 0, fontSize: 14, fontWeight: 600, color: '#1F7A45' }}>{notice}</p>}
              {error && <p className="error" role="alert">{error}</p>}
            </form>
          ) : (
            <div style={{ background: 'var(--ink)', color: 'var(--paper)', borderRadius: 20, padding: 24, display: 'grid', gap: 14 }}>
              <p className="display" style={{ fontSize: 28 }}>Got a pass for {nights.find((n) => n.id === night)?.label}?</p>
              <p style={{ margin: 0, color: 'var(--muted-dark)', lineHeight: 1.5 }}>
                Requests and +1s are for verified pass holders, one voice per pass. Register on this phone and come back.
              </p>
              <Link className="btn btn-sun" href="/register" style={{ justifySelf: 'start' }}>Get your pass</Link>
              {error && <p className="error" role="alert" style={{ color: '#FF9C8F' }}>{error}</p>}
            </div>
          )}
        </div>

        {/* Board */}
        <div style={{ flex: '999 1 480px', minWidth: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, marginBottom: 14 }}>
            <h2 className="display" style={{ fontSize: 32 }}>Most wanted</h2>
            {board && <span style={{ fontSize: 14, color: 'var(--muted-2)' }}>{board.total} {board.total === 1 ? 'song' : 'songs'} requested</span>}
          </div>
          {boardError && !board ? (
            <div className="card" style={{ padding: 24, display: 'grid', gap: 12, justifyItems: 'start' }}>
              <p role="alert" style={{ margin: 0, fontWeight: 600 }}>{boardError}</p>
              <button className="btn btn-ghost" onClick={loadBoard} style={{ minHeight: 44 }}>Try again</button>
            </div>
          ) : !board ? (
            <p style={{ color: 'var(--muted)' }}>Loading the list…</p>
          ) : board.requests.length === 0 ? (
            <div className="card" style={{ padding: 28, textAlign: 'center' }}>
              <p className="display" style={{ fontSize: 26 }}>No requests yet.</p>
              <p style={{ margin: '8px 0 0', color: 'var(--muted)' }}>Be the first. The top of this list is what the crowd wants most.</p>
            </div>
          ) : (
            <List requests={board.requests} mine={mine} top={top} canVote={!!pass} onVote={vote} bumped={bumped} />
          )}
        </div>
      </div>
    </section>
  );
}

// Rows slide to their new place when votes reorder the list (FLIP), so a +1 visibly climbs the chart.
function List(p: { requests: PublicRequest[]; mine: string[]; top: number; canVote: boolean; onVote: (id: string) => void; bumped: string | null }) {
  const refs = useRef(new Map<string, HTMLLIElement>());
  const last = useRef(new Map<string, number>());

  useLayoutEffect(() => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const next = new Map<string, number>();
    refs.current.forEach((el, id) => {
      const top = el.getBoundingClientRect().top + scrollY;
      next.set(id, top);
      const prev = last.current.get(id);
      if (reduced || prev === undefined || Math.abs(prev - top) < 1) return;
      el.animate([{ transform: `translate3d(0, ${prev - top}px, 0)` }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
    });
    last.current = next;
  }, [p.requests]);

  return (
    <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10 }}>
      {p.requests.map((r, i) => {
        const voted = p.mine.includes(r.id);
        return (
          <li key={r.id} ref={(el) => { if (el) refs.current.set(r.id, el); else refs.current.delete(r.id); }}
            className={`req-row${i < 3 ? ' is-top' : ''}`} style={{ '--share': r.votes / p.top } as React.CSSProperties}>
            <span className="display req-rank" aria-label={`Rank ${i + 1}`}>{i + 1}</span>
            <div style={{ minWidth: 0, flex: 1 }}>
              <p style={{ margin: 0, fontWeight: 700, fontSize: i < 3 ? 19 : 17, overflowWrap: 'anywhere' }}>{r.title}</p>
              <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--muted-2)', overflowWrap: 'anywhere' }}>
                {r.artist || 'Artist not given'} · asked by {r.byName}
              </p>
            </div>
            <button className={`req-vote${voted ? ' is-on' : ''}`} onClick={() => p.onVote(r.id)} disabled={!p.canVote}
              aria-pressed={voted} aria-label={`${voted ? 'Remove your +1 from' : '+1'} ${r.title}, ${r.votes} ${r.votes === 1 ? 'vote' : 'votes'}`}
              title={p.canVote ? undefined : 'Register for the concert to vote'}>
              <span aria-hidden="true">{voted ? '✓' : '+1'}</span>
              <span key={p.bumped === r.id ? `${r.id}-${r.votes}` : r.id} className="req-count">{r.votes}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
