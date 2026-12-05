'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import type { Pass } from '@/lib/store';
import { maskNumber } from '@/lib/validate';
import {
  readLocalGame, writeLocalGame,
  isFullRound,
  type AnswerResponse, type DailyResponse, type LeaderboardResponse, type LocalResult, type PublicRound, type StartResponse,
} from '@/lib/game';

type Phase = 'loading' | 'nopass' | 'ready' | 'question' | 'reveal' | 'done' | 'played' | 'error';
type Lang = 'bn' | 'ro';
type Unlock = { title: string; points: number };

const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const buzz = (ms: number) => {
  try { if (matchMedia('(pointer: coarse)').matches) navigator.vibrate?.(ms); } catch {}
};

export function FinishTheLine({ unlocks }: { unlocks: Unlock[] }) {
  const [phase, setPhase] = useState<Phase>('loading');
  const [passes, setPasses] = useState<Pass[]>([]);
  const [gp, setGp] = useState('');
  const [daily, setDaily] = useState<DailyResponse | null>(null);
  const [lang, setLang] = useState<Lang>('bn');
  const [idx, setIdx] = useState(0);
  const [results, setResults] = useState<(LocalResult | null)[]>([]);
  const [picked, setPicked] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [total, setTotal] = useState(0);
  const [streak, setStreak] = useState(0);
  const [secs, setSecs] = useState(10);
  const [live, setLive] = useState('');
  const [error, setError] = useState('');
  const [board, setBoard] = useState<LeaderboardResponse | null>(null);
  const [shared, setShared] = useState('');
  // Lyric and options of rounds started in this visit (the daily list only has them for rounds started before a reload).
  const [started, setStarted] = useState<Record<number, PublicRound>>({});

  const deadline = useRef(0);
  const answering = useRef(false);
  const fillRef = useRef<HTMLDivElement>(null);
  const lyricRef = useRef<HTMLParagraphElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);

  const pass = passes.find((p) => p.gp === gp) ?? null;
  const rounds = daily?.rounds ?? [];
  const fullRound = (i: number): PublicRound | undefined => started[i] ?? (isFullRound(rounds[i]) ? rounds[i] : undefined);
  const round = fullRound(idx);
  const roundMs = daily?.roundMs ?? 10_000;

  // Passes saved on this device at registration (same as /merch and /requests). One entry per GP number.
  useEffect(() => {
    let saved: Pass[] = [];
    try { saved = JSON.parse(localStorage.getItem('gpc-passes') || '[]'); } catch {}
    const byGp = [...new Map(saved.map((p) => [p.gp, p])).values()];
    if (!byGp.length) return setPhase('nopass');
    setPasses(byGp);
    setGp(byGp[0].gp);
    try { if (localStorage.getItem('gpc-game-lang') === 'ro') setLang('ro'); } catch {}
  }, []);

  const loadDaily = useCallback(async () => {
    if (!pass) return;
    setError('');
    setPhase('loading');
    setStarted({});
    try {
      // Sent with the pass so rounds this GP number already started come back with their lyrics.
      setDaily(await api<DailyResponse>('/game/daily', { passId: pass.id, gp: pass.gp }));
    } catch (e) {
      setError((e as Error).message);
      setPhase('error');
    }
  }, [pass]);

  useEffect(() => { loadDaily(); }, [loadDaily]);

  // Pick up where this GP number left off today (after a reload), or show today's result if already played.
  useEffect(() => {
    if (!daily || !gp) return;
    const me = readLocalGame()[gp];
    setTotal(me?.total ?? 0);
    setStreak(me?.streak ?? 0);
    // Answers saved here only count if they were for this exact set of rounds (an admin may have changed today's lyrics).
    const run = me?.run?.date === daily.date && me.run.version === daily.version ? me.run.results : [];
    const res = daily.rounds.map((_, i) => run[i] ?? null);
    setResults(res);
    const next = res.findIndex((r) => !r);
    if (next === -1) {
      setPhase('done');
    } else {
      setIdx(next);
      setPhase('ready');
    }
  }, [daily, gp]);

  const loadBoard = useCallback(async (date: string) => {
    try { setBoard(await api<LeaderboardResponse>(`/game/leaderboard?date=${date}`)); } catch { setBoard(null); }
  }, []);
  useEffect(() => {
    if ((phase === 'done' || phase === 'played') && daily) loadBoard(daily.date);
  }, [phase, daily, loadBoard]);

  function save(nextResults: (LocalResult | null)[], r?: AnswerResponse) {
    const all = readLocalGame();
    const prev = all[gp] ?? { total: 0, streak: 0, lastDaily: '' };
    all[gp] = {
      total: r?.totalPoints ?? prev.total,
      streak: r?.streak ?? prev.streak,
      lastDaily: daily!.date,
      run: { date: daily!.date, version: daily!.version, results: nextResults },
    };
    writeLocalGame(all);
  }

  // The server starts the round's clock and only then sends its lyric and options. After a reload the same clock
  // keeps running, so the time shown is whatever the server says is left.
  const startRound = useCallback(async (i: number) => {
    if (!pass || !daily) return;
    answering.current = true; // nothing can be answered until the round is on screen
    setPicked(null);
    setLive('');
    setError('');
    setBusy(true);
    try {
      const r = await api<StartResponse>('/game/start', { passId: pass.id, gp: pass.gp, date: daily.date, version: daily.version, round: i });
      setStarted((s) => ({ ...s, [i]: r.round }));
      setIdx(i);
      setSecs(Math.ceil(r.msLeft / 1000));
      deadline.current = performance.now() + r.msLeft;
      answering.current = false;
      setPhase('question');
    } catch (e) {
      const msg = (e as Error).message;
      if (/already answered/i.test(msg)) {
        setError("This GP number has already played today's challenge. Come back tomorrow for a new one.");
        setPhase('played');
      } else if (/just updated|has ended/i.test(msg)) {
        loadDaily();
      } else {
        setError(msg);
        setPhase('ready');
      }
    } finally {
      setBusy(false);
    }
  }, [pass, daily, loadDaily]);

  const submit = useCallback(async (choice: number | null) => {
    if (answering.current || !pass || !daily) return;
    answering.current = true;
    const msLeft = Math.max(0, Math.round(deadline.current - performance.now()));
    setPicked(choice);
    setBusy(true);
    setPhase('reveal');
    try {
      const r = await api<AnswerResponse>('/game/answer', { passId: pass.id, gp: pass.gp, date: daily.date, version: daily.version, round: idx, choice, msLeft: choice === null ? 0 : msLeft });
      const res: LocalResult = { choice, correct: r.correct, points: r.points, answer: r.correctAnswer.choice };
      const next = results.map((x, i) => (i === idx ? res : x));
      setResults(next);
      setTotal(r.totalPoints);
      setStreak(r.streak);
      save(next, r);
      const answer = r.correctAnswer[lang];
      setLive(r.correct
        ? `Correct. Plus ${r.points} points. Streak ${r.streak}.`
        : choice === null ? `Time's up. The line ends: ${answer}.` : `Not quite. The line ends: ${answer}. Streak reset.`);
      buzz(r.correct ? 12 : 30);
    } catch (e) {
      const msg = (e as Error).message;
      if (/already answered/i.test(msg)) {
        setLive('');
        setError("This GP number has already played today's challenge. Come back tomorrow for a new one.");
        setPhase('played');
      } else if (/just updated/i.test(msg)) {
        loadDaily(); // an admin restarted today's game: start again on the new rounds
      } else {
        setError(msg);
        answering.current = false;
      }
    } finally {
      setBusy(false);
    }
  }, [pass, daily, idx, results, lang, loadDaily]);

  // Timer: the bar is moved directly (no re-render per frame); the seconds label updates once a second.
  useEffect(() => {
    if (phase !== 'question') return;
    const stepped = reducedMotion();
    let raf = 0;
    const tick = () => {
      const left = Math.max(0, deadline.current - performance.now());
      const s = Math.ceil(left / 1000);
      const share = stepped ? s / (roundMs / 1000) : left / roundMs;
      if (fillRef.current) {
        fillRef.current.style.transform = `scaleX(${share})`;
        fillRef.current.classList.toggle('is-low', left <= 3000);
      }
      setSecs(s);
      if (left <= 0) return void submit(null);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase, roundMs, submit]);

  // Keys 1–4 pick an answer while the clock runs.
  useEffect(() => {
    if (phase !== 'question') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const n = Number(e.key);
      if (n >= 1 && n <= (round?.options.length ?? 0)) {
        e.preventDefault();
        submit(n - 1);
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [phase, round, submit]);

  // Move focus with the game so keyboard and screen reader users stay in step.
  useEffect(() => {
    if (phase === 'question') lyricRef.current?.focus({ preventScroll: true });
    if (phase === 'reveal' && !busy) nextRef.current?.focus({ preventScroll: true });
  }, [phase, busy, idx]);

  function next() {
    if (idx + 1 < rounds.length) {
      startRound(idx + 1);
    } else {
      setPhase('done');
    }
  }

  function pickLang(l: Lang) {
    setLang(l);
    try { localStorage.setItem('gpc-game-lang', l); } catch {}
  }

  const dayPoints = results.reduce((s, r) => s + (r?.points ?? 0), 0);
  const correctCount = results.filter((r) => r?.correct).length;

  async function share() {
    const url = `${location.origin}/game`;
    const text = `I scored ${dayPoints} in Finish the Line, the Cholo Bangladesh lyrics game. ${correctCount}/${rounds.length} lines right. Can you beat it?`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Finish the Line', text, url });
        setShared('Thanks for sharing.');
        return;
      }
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      setShared('Copied. Paste it anywhere.');
    } catch {
      setShared("Couldn't copy. Select the score and share it yourself.");
    }
  }

  // ───────── screens ─────────

  if (phase === 'nopass') {
    return (
      <div className="game-stage" style={{ display: 'grid', gap: 16, justifyItems: 'start' }}>
        <p className="eyebrow" style={{ color: 'var(--sun)' }}>For pass holders</p>
        <p className="display" style={{ fontSize: 'clamp(30px, 6vw, 44px)', lineHeight: 1.05 }}>Grab a free pass, then come back and play.</p>
        <p style={{ margin: 0, color: 'var(--muted-dark)', lineHeight: 1.5, maxWidth: 520 }}>
          The game is for verified GP pass holders. Register for any night on this phone and you can play today&apos;s challenge right away.
        </p>
        <Link className="btn btn-sun" href="/register">Get your pass</Link>
      </div>
    );
  }

  if (phase === 'loading') return <div className="game-stage"><p style={{ margin: 0 }}>Loading today&apos;s challenge…</p></div>;

  if (phase === 'error' || !daily) {
    return (
      <div className="game-stage" style={{ display: 'grid', gap: 14, justifyItems: 'start' }}>
        <p role="alert" style={{ margin: 0, fontWeight: 600 }}>{error || "We couldn't load the game right now."}</p>
        <button className="btn btn-sun" onClick={loadDaily}>Try again</button>
      </div>
    );
  }

  const header = (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <span className="game-pill">{total.toLocaleString()} pts total</span>
        <span className="game-pill">Streak {streak}</span>
      </div>
      <div className="game-toggle" role="group" aria-label="Lyrics script">
        <button className="bn" aria-pressed={lang === 'bn'} onClick={() => pickLang('bn')}>বাংলা</button>
        <button aria-pressed={lang === 'ro'} onClick={() => pickLang('ro')}>Romanised</button>
      </div>
    </div>
  );

  const gpPicker = passes.length > 1 && (phase === 'ready' || phase === 'done' || phase === 'played') && (
    <div role="group" aria-label="Play as" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
      <span style={{ fontSize: 14, color: 'var(--muted-dark)' }}>Playing as</span>
      {passes.map((p) => (
        <button key={p.gp} aria-pressed={p.gp === gp} onClick={() => setGp(p.gp)} className="btn"
          style={{ minHeight: 44, padding: '0 16px', fontSize: 14, background: p.gp === gp ? 'var(--paper)' : 'transparent', color: p.gp === gp ? 'var(--ink)' : 'var(--paper)', border: '2px solid var(--paper)' }}>
          {maskNumber(p.gp)}
        </button>
      ))}
    </div>
  );

  if (phase === 'ready') {
    const resumed = idx > 0;
    return (
      <div className="game-stage" style={{ display: 'grid', gap: 22 }}>
        {header}
        {gpPicker}
        <div style={{ display: 'grid', gap: 12 }}>
          <p className="eyebrow" style={{ color: 'var(--sun)' }}>Daily challenge · {daily.date}</p>
          <p className="display" style={{ fontSize: 'clamp(34px, 8vw, 60px)', lineHeight: 1 }}>{resumed ? `Round ${idx + 1} of ${rounds.length} is waiting.` : 'Five lines. Ten seconds each.'}</p>
          <ul style={{ margin: 0, paddingLeft: 20, color: 'var(--muted-dark)', lineHeight: 1.7 }}>
            <li>Each lyric is missing its last few words. Pick the right ending.</li>
            <li>Right answer: 100 points, plus 10 for every second left on the clock.</li>
            <li>Wrong or too slow: no points, and your streak starts again.</li>
            <li>One go per day. Press keys 1 to 4 to answer on a keyboard.</li>
          </ul>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
          <button className="btn btn-sun" onClick={() => startRound(idx)} disabled={busy} style={{ minHeight: 56, fontSize: 18, paddingInline: 32 }}>
            {busy ? 'Starting…' : resumed ? 'Carry on' : 'Start the challenge'}
          </button>
          <Link className="btn btn-ghost-light" href="/game/finish-the-line/leaderboard">See the leaderboard</Link>
        </div>
        {error && <p className="error" role="alert" style={{ margin: 0, color: '#FF9C8F' }}>{error}</p>}
      </div>
    );
  }

  if ((phase === 'question' || phase === 'reveal') && round) {
    const res = results[idx];
    const revealed = phase === 'reveal' && !!res;
    const isBn = lang === 'bn';
    return (
      <div className="game-stage" style={{ display: 'grid', gap: 20 }}>
        {header}
        <div style={{ display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
            <p className="eyebrow" style={{ color: 'var(--sun)' }}>Round {idx + 1} of {rounds.length}</p>
            <span aria-hidden="true" style={{ fontFamily: 'var(--display)', fontWeight: 800, fontSize: 22, fontVariantNumeric: 'tabular-nums' }}>
              {phase === 'question' ? secs : res ? `+${res.points}` : ''}
            </span>
          </div>
          <div className="game-timer" role="timer" aria-label={`${secs} seconds left`}>
            <div ref={fillRef} className={`game-timer-fill${phase === 'reveal' && picked === null ? ' is-out' : ''}`} />
          </div>
        </div>

        <div style={{ display: 'grid', gap: 8 }}>
          <p style={{ margin: 0, fontSize: 15, color: 'var(--muted-dark)' }}>
            <strong style={{ color: 'var(--paper)' }}>{round.title}</strong> · {round.band} · Night {round.night}
          </p>
          <p ref={lyricRef} tabIndex={-1} className={`game-lyric ${isBn ? 'bn' : 'display'}`}
            aria-label={revealed ? `${round.prompt[lang]} ${round.options[res.answer][lang]}` : `${round.prompt[lang]}, then ${round.hidden[lang]} missing words`}>
            {round.prompt[lang]}{' '}
            {revealed
              ? <span className={`game-fill${res.correct ? '' : ' is-miss'}`}>{round.options[res.answer][lang]}</span>
              : Array.from({ length: round.hidden[lang] }).map((_, i) => <span key={i} className="game-blank" aria-hidden="true" />)}
          </p>
          {!revealed && <p style={{ margin: 0, fontSize: 14, color: 'var(--muted-dark)' }}>{round.hidden[lang]} words missing</p>}
        </div>

        <div className="game-opts">
          {round.options.map((o, i) => {
            let cls = '';
            if (revealed) cls = i === res.answer ? ' is-right' : i === picked ? ' is-wrong' : ' is-dim';
            else if (phase === 'reveal') cls = i === picked ? '' : ' is-dim';
            return (
              <button key={i} className={`game-opt${isBn ? ' bn' : ''}${cls}`} disabled={phase !== 'question'} onClick={() => submit(i)}
                aria-label={`${i + 1}: ${o[lang]}${revealed && i === res.answer ? ', correct answer' : ''}${revealed && i === picked && !res.correct ? ', your answer' : ''}`}>
                <span className="game-key" aria-hidden="true">{i + 1}</span>
                <span>{o[lang]}</span>
              </button>
            );
          })}
        </div>

        <p role="status" aria-live="polite" style={{ margin: 0, minHeight: 24, fontWeight: 700, fontSize: 18, color: res?.correct ? 'var(--go)' : 'var(--sun)' }}>
          {busy ? 'Checking…' : live}
        </p>
        {error && <p className="error" role="alert" style={{ color: '#FF9C8F' }}>{error}</p>}

        {phase === 'reveal' && !busy && (
          error ? (
            <button className="btn btn-sun" onClick={() => { answering.current = false; submit(picked); }} style={{ justifySelf: 'start' }}>Try again</button>
          ) : (
            <button ref={nextRef} className="btn btn-sun" onClick={next} style={{ justifySelf: 'start', minHeight: 56, paddingInline: 32 }}>
              {idx + 1 < rounds.length ? 'Next line' : 'See my score'}
            </button>
          )
        )}
      </div>
    );
  }

  // done / played
  const nextUnlock = unlocks.find((u) => u.points > total);
  const played = phase === 'played';
  return (
    <div style={{ display: 'grid', gap: 24 }}>
      <div className="game-stage" style={{ display: 'grid', gap: 20 }}>
        {header}
        {gpPicker}
        {played ? (
          <p role="status" className="display" style={{ fontSize: 'clamp(28px, 6vw, 44px)', lineHeight: 1.05 }}>{error || "You've played today. Come back tomorrow."}</p>
        ) : (
          <div style={{ display: 'grid', gap: 6 }}>
            <p className="eyebrow" style={{ color: 'var(--sun)' }}>Today&apos;s score · {daily.date}</p>
            <p className="game-score" aria-label={`${dayPoints} points`}>{dayPoints}</p>
            <p style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>
              {correctCount} of {rounds.length} lines right · streak {streak} · {total.toLocaleString()} points all time
            </p>
          </div>
        )}

        {!played && (
          <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10 }} aria-label="Your answers">
            {rounds.map((_, i) => {
              const res = results[i];
              const r = fullRound(i);
              if (!res || !r) return null;
              return (
                <li key={i} style={{ borderTop: '1px solid #2A2F38', paddingTop: 10 }}>
                  <p style={{ margin: 0, fontSize: 13, color: 'var(--muted-dark)' }}>{i + 1}. {r.title} · {r.band}</p>
                  <p className={lang === 'bn' ? 'bn' : ''} style={{ margin: '4px 0 0', fontSize: 18, fontWeight: 700 }}>
                    {r.prompt[lang]} <span style={{ color: 'var(--go)' }}>{r.options[res.answer][lang]}</span>
                  </p>
                  <p style={{ margin: '2px 0 0', fontSize: 14, color: res.correct ? 'var(--go)' : 'var(--sun)' }}>
                    {res.correct ? `Right · +${res.points}` : res.choice === null ? 'Time ran out · 0' : `You picked "${r.options[res.choice][lang]}" · 0`}
                  </p>
                </li>
              );
            })}
          </ol>
        )}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          {!played && <button className="btn btn-sun" onClick={share}>Share my score</button>}
          <Link className="btn btn-ghost-light" href="/merch">See merch rewards</Link>
        </div>
        <p role="status" aria-live="polite" style={{ margin: 0, minHeight: 20, fontSize: 14, color: 'var(--muted-dark)' }}>{shared}</p>
        <p style={{ margin: 0, fontSize: 15, color: 'var(--muted-dark)' }}>
          {nextUnlock
            ? `${nextUnlock.points - total} more points unlocks "${nextUnlock.title}". A new challenge drops at midnight.`
            : 'You have unlocked every game reward. Claim them in the merch drop.'}
        </p>
      </div>

      <section aria-labelledby="board-title" className="card" style={{ padding: 'clamp(18px, 4vw, 28px)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
          <h2 id="board-title" className="display" style={{ fontSize: 28 }}>Today&apos;s top 20</h2>
          <span style={{ fontSize: 14, color: 'var(--muted-2)' }}>
            {board && `${board.players} ${board.players === 1 ? 'player' : 'players'} · `}
            <Link href="/game/finish-the-line/leaderboard" style={{ fontWeight: 700, color: 'var(--ink)' }}>Full leaderboard and all-time</Link>
          </span>
        </div>
        {!board ? (
          <p style={{ color: 'var(--muted)' }}>Loading the board…</p>
        ) : board.rows.length === 0 ? (
          <p style={{ color: 'var(--muted)' }}>Nobody on the board yet.</p>
        ) : (
          <div style={{ overflowX: 'auto', marginTop: 8 }}>
            <table className="game-board">
              <thead><tr><th scope="col">#</th><th scope="col">Player</th><th scope="col">Right</th><th scope="col">Points</th></tr></thead>
              <tbody>
                {board.rows.map((r) => {
                  const me = !!pass && r.gp === maskNumber(pass.gp);
                  return (
                    <tr key={r.rank} style={me ? { background: 'rgba(255, 210, 63, .35)', fontWeight: 700 } : undefined}>
                      <td>{r.rank}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>{r.gp}{me && ' (you)'}</td>
                      <td>{r.correct}/{r.answered}</td>
                      <td>{r.points}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
