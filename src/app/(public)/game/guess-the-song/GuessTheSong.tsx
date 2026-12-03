'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { MusicArt } from '@/components/MusicArt';
import { ApiError, gameApi, savePlayer, savedPasses, savedPlayer, signInWithPass, type PlayerSession } from '@/lib/player-client';
import { isGpNumber, normaliseBdNumber } from '@/lib/validate';
import { shareResultCard } from './shareCard';

type Difficulty = 'easy' | 'medium' | 'hard';
type Info = {
  game: {
    title: string; description: string; thumbnailUrl: string | null;
    schedule: { open: boolean; message: string };
    questions: number; scoring: { basePoints: number; bonusPerSecond: number };
    defaultDifficulty: Difficulty;
    difficulties: { id: Difficulty; clipSeconds: number; answerSeconds: number; maxScore: number; ready: boolean; unavailableReason?: string }[];
    nights: { id: number; label: string; headliner: string; ready: Record<string, boolean>; unavailableReasons?: Record<string, string> }[];
    passRequired: boolean; leaderboardEnabled: boolean; dailyAttemptLimit: number;
  };
  player: null | { name: string; gp: string; hasPass: boolean; stats: Record<string, { personalBest: number; gamesPlayed: number; attemptsToday: number; dailyLimit: number }> };
};
type Question = { id: string; number: number; total: number; options: { id: string; title: string }[]; audioUrl: string; clipMs: number; answerMs: number };
type NextRes = { done: false; question: Question; preloadUrl: string | null; score: number } | { done: true; score: number };
type StartRes = NextRes & { sessionId: string; difficulty: Difficulty; total: number };
type AnswerRes = { questionId: string; answered: boolean; correct: boolean; chosenOptionId: string | null; correctOptionId: string; correctTitle: string; artist: string; points: number; score: number; done: boolean };
export type Result = {
  score: number; questions: number; correct: number; incorrect: number; unanswered: number; accuracy: number; avgResponseMs: number;
  difficulty: Difficulty; maxScore: number; personalBest: number; newBest: boolean; rank: number | null; rankedPlayers: number; eligible: boolean;
  review: { title: string; artist: string; chosenTitle: string | null; correct: boolean; points: number; elapsedMs: number }[];
};
type Phase = 'loading' | 'landing' | 'signin' | 'countdown' | 'playing' | 'feedback' | 'result' | 'error';
type AudioState = 'idle' | 'loading' | 'playing' | 'ended' | 'blocked' | 'failed';

const LABEL: Record<Difficulty, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
const FEEDBACK_MS = 1400;
const LOAD_TIMEOUT_MS = 7000;
const pad = (n: number) => String(n).padStart(2, '0');
const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const buzz = (ms: number) => { try { if (matchMedia('(pointer: coarse)').matches) navigator.vibrate?.(ms); } catch {} };

// 0.1 s of silence: played inside the Play tap so mobile browsers allow audio for the rest of the game.
function silentWav() {
  const n = 800;
  const b = new DataView(new ArrayBuffer(44 + n * 2));
  const w = (o: number, s: string) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, 8000, true); b.setUint32(28, 16000, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, n * 2, true);
  let s = '';
  new Uint8Array(b.buffer).forEach((x) => { s += String.fromCharCode(x); });
  return `data:audio/wav;base64,${btoa(s)}`;
}

export function GuessTheSong() {
  const [phase, setPhase] = useState<Phase>('loading');
  const [info, setInfo] = useState<Info | null>(null);
  const [player, setPlayer] = useState<PlayerSession | null>(null);
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [night, setNight] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [count, setCount] = useState(3);
  const [session, setSession] = useState<{ id: string; total: number } | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const [score, setScore] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<AnswerRes | null>(null);
  const [audioState, setAudioState] = useState<AudioState>('idle');
  const [secs, setSecs] = useState(0);
  const [live, setLive] = useState('');
  const [muted, setMuted] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);

  const audio = useRef<HTMLAudioElement | null>(null);
  const preloader = useRef<HTMLAudioElement | null>(null);
  const startedAt = useRef(0); // performance.now() when the clip started playing
  const answering = useRef(false);
  const failed = useRef(false);
  const watchdog = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const sessionRef = useRef<{ id: string; total: number } | null>(null);
  const questionRef = useRef<Question | null>(null);
  const mutedRef = useRef(false);
  sessionRef.current = session;
  questionRef.current = question;
  mutedRef.current = muted;

  const loadInfo = useCallback(async () => {
    try {
      const r = await gameApi<Info>('/games/guess-the-song');
      setInfo(r);
      setDifficulty((d) => (r.game.difficulties.some((x) => x.id === d) ? d : r.game.defaultDifficulty));
      if (!r.player && savedPlayer()) { savePlayer(null); setPlayer(null); }
      setPhase((p) => (p === 'loading' ? 'landing' : p));
    } catch (e) {
      setError((e as Error).message);
      setPhase('error');
    }
  }, []);

  useEffect(() => {
    setPlayer(savedPlayer());
    try { setMuted(localStorage.getItem('gpc-sound') === 'off'); } catch {}
    loadInfo();
    return () => { audio.current?.pause(); preloader.current?.pause(); if (watchdog.current) clearTimeout(watchdog.current); };
  }, [loadInfo]);

  // ───────── audio ─────────

  function unlockAudio() {
    if (!audio.current) {
      audio.current = new Audio();
      audio.current.preload = 'auto';
      preloader.current = new Audio();
      preloader.current.preload = 'auto';
    }
    const a = audio.current;
    a.muted = mutedRef.current;
    a.src = silentWav();
    a.play().catch(() => {});
  }

  const clearWatchdog = () => { if (watchdog.current) clearTimeout(watchdog.current); watchdog.current = null; };

  const failClip = useCallback(async (reason: string) => {
    const s = sessionRef.current;
    const q = questionRef.current;
    if (!s || !q || failed.current || answering.current) return;
    failed.current = true;
    clearWatchdog();
    audio.current?.pause();
    setAudioState('failed');
    setLive("That clip didn't load. Skipping it, no points lost.");
    try {
      await gameApi(`/games/guess-the-song/sessions/${s.id}/void`, { questionId: q.id, reason });
      setNotice("A clip didn't load, so we swapped in another song. No points lost.");
      await advance();
    } catch (e) {
      const err = e as ApiError;
      setError(err.data?.tooManyFailures ? "We're having trouble playing audio on your connection. Your game was stopped without counting against you. Please try again later." : err.message);
      await gameApi(`/games/guess-the-song/sessions/${s.id}/exit`, {}).catch(() => {});
      setPhase('error');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const playClip = useCallback((q: Question) => {
    const a = audio.current;
    if (!a) return;
    failed.current = false;
    answering.current = false;
    startedAt.current = 0;
    setAudioState('loading');
    if (!a.src.endsWith(q.audioUrl)) { a.src = q.audioUrl; a.load(); }
    a.currentTime = 0;
    a.muted = mutedRef.current;
    clearWatchdog();
    watchdog.current = setTimeout(() => { if (!startedAt.current) failClip('timeout'); }, LOAD_TIMEOUT_MS);
    a.play().catch((e: Error) => {
      if (e.name === 'NotAllowedError') { clearWatchdog(); setAudioState('blocked'); }
    });
  }, [failClip]);

  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    const onPlaying = () => {
      const q = questionRef.current;
      const s = sessionRef.current;
      if (!q || !s || startedAt.current || !a.src.endsWith(q.audioUrl)) return;
      clearWatchdog();
      startedAt.current = performance.now();
      setAudioState('playing');
      gameApi(`/games/guess-the-song/sessions/${s.id}/start`, { questionId: q.id }).catch(() => {});
    };
    const onEnded = () => { if (startedAt.current) setAudioState('ended'); };
    const onError = () => { const q = questionRef.current; if (q && a.src.endsWith(q.audioUrl) && !startedAt.current) failClip('error'); };
    a.addEventListener('playing', onPlaying);
    a.addEventListener('ended', onEnded);
    a.addEventListener('error', onError);
    return () => { a.removeEventListener('playing', onPlaying); a.removeEventListener('ended', onEnded); a.removeEventListener('error', onError); };
  }, [phase, failClip]);

  function toggleSound() {
    const next = !muted;
    setMuted(next);
    if (audio.current) audio.current.muted = next;
    try { localStorage.setItem('gpc-sound', next ? 'off' : 'on'); } catch {}
  }

  // ───────── flow ─────────

  async function ensurePlayer(): Promise<PlayerSession | null> {
    const existing = savedPlayer();
    if (existing) return existing;
    const viaPass = savedPasses().length ? await signInWithPass() : null;
    if (viaPass) { setPlayer(viaPass); return viaPass; }
    return null;
  }

  async function play() {
    unlockAudio(); // must happen inside the tap
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const p = await ensurePlayer();
      if (!p) { setPhase('signin'); return; }
      await startGame();
    } finally {
      setBusy(false);
    }
  }

  async function startGame() {
    setResult(null);
    setScore(0);
    setFeedback(null);
    setPicked(null);
    try {
      const r = await gameApi<StartRes>('/games/guess-the-song/sessions', { difficulty, night });
      setSession({ id: r.sessionId, total: r.total });
      sessionRef.current = { id: r.sessionId, total: r.total };
      if (r.done) return finish(r.sessionId);
      // Load the first clip during the countdown.
      setQuestion(r.question);
      questionRef.current = r.question;
      if (audio.current) { audio.current.src = r.question.audioUrl; audio.current.load(); }
      if (r.preloadUrl && preloader.current) { preloader.current.src = r.preloadUrl; preloader.current.load(); }
      setPhase('countdown');
      setCount(3);
    } catch (e) {
      const err = e as ApiError;
      if (err.status === 401) { setPlayer(null); setPhase('signin'); return; }
      setError(err.message);
      setPhase('landing');
      loadInfo();
    }
  }

  // 3-2-1, then the first clip.
  useEffect(() => {
    if (phase !== 'countdown') return;
    if (count === 0) {
      setPhase('playing');
      if (questionRef.current) playClip(questionRef.current);
      return;
    }
    const t = setTimeout(() => setCount((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [phase, count, playClip]);

  async function advance() {
    const s = sessionRef.current;
    if (!s) return;
    try {
      const r = await gameApi<NextRes>(`/games/guess-the-song/sessions/${s.id}/next`, {});
      setScore(r.score);
      if (r.done) return finish(s.id);
      setQuestion(r.question);
      questionRef.current = r.question;
      setFeedback(null);
      setPicked(null);
      setLive('');
      setPhase('playing');
      if (r.preloadUrl && preloader.current) { preloader.current.src = r.preloadUrl; preloader.current.load(); }
      playClip(r.question);
      stageRef.current?.focus({ preventScroll: true });
    } catch (e) {
      const err = e as ApiError;
      if (err.data?.status === 'completed') return finish(s.id);
      setError(err.message);
      setPhase('error');
    }
  }

  const submit = useCallback(async (optionId: string | null) => {
    const s = sessionRef.current;
    const q = questionRef.current;
    if (!s || !q || answering.current || failed.current) return;
    answering.current = true;
    clearWatchdog();
    const elapsed = startedAt.current ? performance.now() - startedAt.current : q.answerMs;
    audio.current?.pause();
    setPicked(optionId);
    setPhase('feedback');
    let r: AnswerRes | null = null;
    for (let attempt = 0; attempt < 3 && !r; attempt++) {
      try {
        r = await gameApi<AnswerRes>(`/games/guess-the-song/sessions/${s.id}/answer`, { questionId: q.id, optionId, clientElapsedMs: Math.round(elapsed) });
      } catch (e) {
        const err = e as ApiError;
        if (err.status && err.status < 500 && err.status !== 429) { setError(err.message); setPhase('error'); return; }
        await new Promise((res) => setTimeout(res, 600 * (attempt + 1)));
      }
    }
    if (!r) { setError('We lost the connection. Your answers so far are saved. Try again in a moment.'); setPhase('error'); return; }
    setFeedback(r);
    setScore(r.score);
    buzz(r.correct ? 12 : 35);
    setLive(r.correct ? `Correct! ${r.correctTitle}. Plus ${r.points} points.` : !r.answered ? `Time's up. It was ${r.correctTitle}.` : `Not this time. It was ${r.correctTitle}.`);
    setTimeout(() => { if (r!.done) finish(s.id); else advance(); }, FEEDBACK_MS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function finish(id: string) {
    audio.current?.pause();
    try {
      const r = await gameApi<{ ok: true } & Result>(`/games/guess-the-song/sessions/${id}/result`);
      setResult(r);
      setPhase('result');
      loadInfo();
    } catch (e) {
      setError((e as Error).message);
      setPhase('error');
    }
  }

  async function exitGame() {
    const s = sessionRef.current;
    clearWatchdog();
    audio.current?.pause();
    setConfirmExit(false);
    if (s) await gameApi(`/games/guess-the-song/sessions/${s.id}/exit`, {}).catch(() => {});
    setSession(null);
    setQuestion(null);
    setPhase('landing');
    loadInfo();
  }

  // Timer: runs from the moment the clip starts playing. The bar moves without re-rendering every frame.
  useEffect(() => {
    if (phase !== 'playing' || !question) return;
    let raf = 0;
    const stepped = reducedMotion();
    const tick = () => {
      const elapsed = startedAt.current ? performance.now() - startedAt.current : 0;
      const left = Math.max(0, question.answerMs - elapsed);
      const share = stepped ? Math.ceil(left / 1000) / (question.answerMs / 1000) : left / question.answerMs;
      if (fillRef.current) {
        fillRef.current.style.transform = `scaleX(${share})`;
        fillRef.current.classList.toggle('is-low', left <= 3000);
      }
      setSecs(Math.ceil(left / 1000));
      if (startedAt.current && left <= 0) return void submit(null);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase, question, submit]);

  // Keys 1–4 answer.
  useEffect(() => {
    if (phase !== 'playing' || !question) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || confirmExit) return;
      const n = Number(e.key);
      if (n >= 1 && n <= question.options.length) { e.preventDefault(); submit(question.options[n - 1].id); }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [phase, question, submit, confirmExit]);

  // Leaving mid-game: ask first.
  useEffect(() => {
    if (phase !== 'playing' && phase !== 'feedback' && phase !== 'countdown') return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [phase]);

  // ───────── screens ─────────

  if (phase === 'loading') return <div className="gts-stage"><p style={{ margin: 0 }}>Loading the game…</p></div>;

  if (phase === 'error' || !info) {
    return (
      <div className="gts-stage" style={{ display: 'grid', gap: 14, justifyItems: 'start' }}>
        <p role="alert" style={{ margin: 0, fontWeight: 600, fontSize: 18 }}>{error || "We couldn't load the game right now."}</p>
        <button className="btn btn-sun" onClick={() => { setError(''); setPhase('loading'); loadInfo(); }}>Back to the game</button>
      </div>
    );
  }

  const g = info.game;
  const mode = g.difficulties.find((d) => d.id === difficulty) ?? g.difficulties[0];

  if (phase === 'signin') {
    return <SignIn onDone={(p) => { setPlayer(p); unlockAudio(); startGame(); }} onCancel={() => setPhase('landing')} passRequired={g.passRequired} />;
  }

  if (phase === 'landing') {
    const stats = info.player?.stats[difficulty];
    const selectedNight = g.nights.find((n) => n.id === night);
    const nightReady = night === null ? mode?.ready : selectedNight?.ready[difficulty];
    const unavailableReason = night === null ? mode?.unavailableReason : selectedNight?.unavailableReasons?.[difficulty];
    const limitHit = !!stats && stats.dailyLimit > 0 && stats.attemptsToday >= stats.dailyLimit;
    const canPlay = g.schedule.open && !!mode && !!nightReady && !limitHit;
    return (
      <article className="gts-card">
        <div className="gts-card-art">
          {g.thumbnailUrl ? <img src={g.thumbnailUrl} alt="" /> : <MusicArt variant="guess-the-song" />}
        </div>
        <div className="gts-card-body">
          <div>
            <h2 className="display" style={{ fontSize: 'clamp(34px, 6vw, 52px)' }}>{g.title}</h2>
            <p style={{ margin: '10px 0 0', fontSize: 18, lineHeight: 1.5, color: 'var(--muted)' }}>{g.description}</p>
          </div>

          <div className="gts-stats">
            <div><span>Personal best</span><strong>{stats ? stats.personalBest.toLocaleString() : '—'}</strong></div>
            <div><span>Games played</span><strong>{stats ? stats.gamesPlayed : '—'}</strong></div>
            <div><span>Today</span><strong>{stats ? (stats.dailyLimit ? `${stats.attemptsToday}/${stats.dailyLimit}` : stats.attemptsToday) : '—'}</strong></div>
          </div>

          <details className="gts-how" open={!info.player}>
            <summary>How to play</summary>
            <ol>
              <li>Press Play and get ready: a 3-second countdown, then the music starts.</li>
              <li>Listen to a {mode?.clipSeconds ?? 5}-second clip and pick the right song from 4 titles. Keys 1 to 4 work too.</li>
              <li>You have {mode?.answerSeconds ?? 10} seconds from when the music starts.</li>
              <li>Right: {g.scoring.basePoints} points plus {g.scoring.bonusPerSecond} for every second left. Wrong or too slow: 0.</li>
              <li>{g.questions} songs a game, never the same song twice.{g.dailyAttemptLimit ? ` Up to ${g.dailyAttemptLimit} games a day; your best one counts.` : ' Your best game counts.'}</li>
            </ol>
          </details>

          {g.difficulties.length > 1 && (
            <div role="radiogroup" aria-label="Difficulty" className="gts-seg">
              {g.difficulties.map((d) => (
                <button key={d.id} role="radio" aria-checked={difficulty === d.id} onClick={() => setDifficulty(d.id)}>
                  <strong>{LABEL[d.id]}</strong><small>{d.clipSeconds}s clip · {d.answerSeconds}s</small>
                </button>
              ))}
            </div>
          )}
          {g.nights.length > 0 && (
            <label className="field" style={{ maxWidth: 360 }}>
              Songs from
              <select className="input" value={night ?? 'all'} onChange={(e) => setNight(e.target.value === 'all' ? null : Number(e.target.value))} style={{ height: 48 }}>
                <option value="all">The whole line-up</option>
                {g.nights.map((n) => <option key={n.id} value={n.id} disabled={!n.ready[difficulty]}>{n.label}{n.headliner ? ` · ${n.headliner}` : ''}{n.ready[difficulty] ? '' : ' (coming soon)'}</option>)}
              </select>
            </label>
          )}

          {!g.schedule.open ? <p className="gts-note" role="status">{g.schedule.message}</p>
            : !nightReady ? <div className="gts-note">
              <span role="status">{unavailableReason || 'This song selection is unavailable right now.'}</span>{' '}
              <button className="gts-link" onClick={loadInfo}>Check again</button>
            </div>
            : limitHit ? <p className="gts-note" role="status">You&apos;ve played all {stats!.dailyLimit} games for today. Come back tomorrow, or check where you stand on the leaderboard.</p>
            : null}
          {notice && <p className="gts-note" role="status">{notice}</p>}
          {error && <p className="error" role="alert">{error}</p>}

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
            <button className="btn btn-sun" onClick={play} disabled={!canPlay || busy} style={{ minHeight: 56, fontSize: 18, paddingInline: 36 }}>
              {busy ? 'Getting ready…' : 'Play now'}
            </button>
            {g.leaderboardEnabled && <Link className="btn btn-ghost" href="/game/guess-the-song/leaderboard">Leaderboard</Link>}
          </div>
          <p style={{ margin: 0, fontSize: 14, color: 'var(--muted-2)' }}>
            {player && info.player ? (
              <>Playing as <strong>{info.player.name}</strong> · {info.player.gp} · <button className="gts-link" onClick={() => { savePlayer(null); setPlayer(null); loadInfo(); }}>Not you?</button></>
            ) : g.passRequired ? 'You need a concert pass to play.' : 'Free to play. We just check your GP number so scores are fair.'}
          </p>
        </div>
      </article>
    );
  }

  if (phase === 'result' && result) return <ResultScreen result={result} name={info.player?.name ?? player?.name ?? ''} title={g.title} onAgain={() => { setPhase('landing'); }} />;

  // countdown / playing / feedback
  const q = question;
  const total = session?.total ?? g.questions;
  return (
    <div className="gts-stage gts-play" ref={stageRef} tabIndex={-1} aria-label={`${g.title}, question ${q?.number ?? 1} of ${total}`}>
      <div className="gts-top">
        <div>
          <p className="eyebrow" style={{ color: 'var(--sun)' }}>{g.title} · {LABEL[difficulty]}</p>
          <p className="gts-progress" aria-label={`Question ${q?.number ?? 1} of ${total}`}>{pad(q?.number ?? 1)}<span>/{pad(total)}</span></p>
        </div>
        <div className="gts-top-right">
          <span className="gts-score" aria-label={`Score ${score}`}>{score.toLocaleString()}<small> pts</small></span>
          <button className="gts-icon" onClick={toggleSound} aria-pressed={!muted} aria-label={muted ? 'Sound off. Turn sound on' : 'Sound on. Turn sound off'}>
            <SoundIcon on={!muted} />
          </button>
          <button className="gts-icon" onClick={() => setConfirmExit(true)} aria-label="Exit game"><span aria-hidden="true" style={{ fontSize: 22, lineHeight: 1 }}>&times;</span></button>
        </div>
      </div>

      {phase === 'countdown' ? (
        <div className="gts-countdown" aria-live="assertive">
          <span key={count} className="gts-count">{count || 'Go'}</span>
          <p style={{ margin: 0, color: 'var(--muted-dark)' }}>Get ready to listen{muted ? ' (sound is off)' : ''}…</p>
        </div>
      ) : q && (
        <>
          <div className="gts-timer-row">
            <div className="game-timer" role="timer" aria-label={`${secs} seconds left`} style={{ flex: 1 }}>
              <div ref={fillRef} className={`game-timer-fill${phase === 'feedback' && !feedback?.answered ? ' is-out' : ''}`} />
            </div>
            <span className="gts-secs" aria-hidden="true">{phase === 'feedback' ? (feedback ? `+${feedback.points}` : '') : audioState === 'playing' || audioState === 'ended' ? secs : '…'}</span>
          </div>

          <div className="gts-viz-wrap">
            <div className={`gts-viz${audioState === 'playing' && !muted ? ' is-on' : ''}`} aria-hidden="true">
              {Array.from({ length: 28 }).map((_, i) => <span key={i} style={{ '--i': i } as React.CSSProperties} />)}
            </div>
            <p className="gts-audio-status" role="status">
              {audioState === 'loading' && 'Loading the clip…'}
              {audioState === 'playing' && (muted ? 'Clip playing (sound is off)' : 'Listen…')}
              {audioState === 'ended' && 'Clip over. Pick your answer!'}
              {audioState === 'failed' && "That clip didn't load. Skipping, no points lost."}
              {audioState === 'blocked' && (
                <button className="btn btn-sun" onClick={() => { audio.current?.play().catch(() => {}); setAudioState('loading'); }}>Tap to play the clip</button>
              )}
            </p>
          </div>

          <div className="gts-opts">
            {q.options.map((o, i) => {
              let cls = '';
              if (feedback) cls = o.id === feedback.correctOptionId ? ' is-right' : o.id === picked ? ' is-wrong' : ' is-dim';
              else if (phase === 'feedback') cls = o.id === picked ? '' : ' is-dim';
              return (
                <button key={o.id} className={`game-opt${cls}`} disabled={phase !== 'playing' || audioState === 'loading' || audioState === 'failed'} onClick={() => submit(o.id)}
                  aria-label={`${i + 1}: ${o.title}${feedback && o.id === feedback.correctOptionId ? ', correct answer' : ''}${feedback && o.id === picked && !feedback.correct ? ', your answer' : ''}`}>
                  <span className="game-key" aria-hidden="true">{i + 1}</span>
                  <span>{o.title}</span>
                </button>
              );
            })}
          </div>
          <p role="status" aria-live="polite" className="gts-live" style={{ color: feedback?.correct ? 'var(--go)' : 'var(--sun)' }}>
            {phase === 'feedback' && !feedback ? 'Checking…' : live}
          </p>
        </>
      )}

      {confirmExit && (
        <div className="gts-confirm" role="alertdialog" aria-modal="true" aria-labelledby="exit-title">
          <div>
            <p id="exit-title" className="display" style={{ fontSize: 26 }}>Leave this game?</p>
            <p style={{ margin: '8px 0 0', color: 'var(--muted-dark)' }}>It counts as one of today&apos;s games and won&apos;t go on the leaderboard. The clock keeps running while you decide.</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 16 }}>
              <button className="btn btn-sun" autoFocus onClick={() => setConfirmExit(false)}>Keep playing</button>
              <button className="btn btn-ghost-light" onClick={exitGame}>Leave game</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SoundIcon({ on }: { on: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11 5 6 9H3v6h3l5 4z" fill="currentColor" />
      {on ? <><path d="M15.5 8.5a5 5 0 0 1 0 7" /><path d="M18.5 5.5a9 9 0 0 1 0 13" /></> : <><path d="m16 9 6 6" /><path d="m22 9-6 6" /></>}
    </svg>
  );
}

// ───────── sign in (GP number + OTP, same check as registration) ─────────

function SignIn({ onDone, onCancel, passRequired }: { onDone: (p: PlayerSession) => void; onCancel: () => void; passRequired: boolean }) {
  const [name, setName] = useState('');
  const [gp, setGp] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'details' | 'code'>('details');
  const [devCode, setDevCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (passRequired) {
    return (
      <div className="gts-stage" style={{ display: 'grid', gap: 14, justifyItems: 'start' }}>
        <p className="display" style={{ fontSize: 30 }}>This game is for pass holders.</p>
        <p style={{ margin: 0, color: 'var(--muted-dark)' }}>Grab a free pass for any night on this phone, then come back to play.</p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Link className="btn btn-sun" href="/register">Get your pass</Link>
          <button className="btn btn-ghost-light" onClick={onCancel}>Back</button>
        </div>
      </div>
    );
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (name.trim().length < 2) return setError('Please enter your name.');
    if (!isGpNumber(gp)) return setError('Enter an 11-digit Grameenphone number starting 017 or 013.');
    setBusy(true);
    try {
      const r = await gameApi<{ devCode?: string }>('/player/otp/send', { name, gp });
      setDevCode(r.devCode ?? '');
      setStep('code');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const r = await gameApi<PlayerSession>('/player/otp/verify', { gp: normaliseBdNumber(gp), code });
      const p = { token: r.token, gp: r.gp, name: r.name };
      savePlayer(p);
      onDone(p);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="gts-stage" style={{ display: 'grid', gap: 16, maxWidth: 560 }}>
      <div>
        <p className="eyebrow" style={{ color: 'var(--sun)' }}>One quick check</p>
        <p className="display" style={{ fontSize: 30, marginTop: 8 }}>{step === 'details' ? 'Who’s playing?' : 'Enter your code'}</p>
        <p style={{ margin: '8px 0 0', color: 'var(--muted-dark)', lineHeight: 1.5 }}>
          {step === 'details'
            ? 'We send a one-time code to your GP number so every score on the leaderboard belongs to a real player. Already have a pass? Open this page on the phone you registered with.'
            : `We sent a 6-digit code to ${gp}. It expires in 5 minutes.`}
        </p>
      </div>
      {step === 'details' ? (
        <form onSubmit={send} style={{ display: 'grid', gap: 12 }}>
          <label className="field" style={{ color: 'var(--paper)' }}>Your name
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" maxLength={80} />
          </label>
          <label className="field" style={{ color: 'var(--paper)' }}>GP number
            <input className="input" value={gp} onChange={(e) => setGp(e.target.value)} inputMode="tel" autoComplete="tel" placeholder="017XXXXXXXX" />
          </label>
          {error && <p className="error" role="alert" style={{ color: '#FF9C8F' }}>{error}</p>}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button className="btn btn-sun" type="submit" disabled={busy}>{busy ? 'Sending…' : 'Send code'}</button>
            <button className="btn btn-ghost-light" type="button" onClick={onCancel}>Back</button>
          </div>
        </form>
      ) : (
        <form onSubmit={verify} style={{ display: 'grid', gap: 12 }}>
          <label className="field" style={{ color: 'var(--paper)' }}>6-digit code
            <input className="input" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" autoFocus />
          </label>
          {devCode && <p style={{ margin: 0, fontSize: 14, color: 'var(--sun)' }}>Dev mode code: {devCode}</p>}
          {error && <p className="error" role="alert" style={{ color: '#FF9C8F' }}>{error}</p>}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button className="btn btn-sun" type="submit" disabled={busy || code.length !== 6}>{busy ? 'Checking…' : 'Verify and play'}</button>
            <button className="btn btn-ghost-light" type="button" onClick={() => setStep('details')}>Change number</button>
          </div>
        </form>
      )}
    </div>
  );
}

// ───────── result ─────────

function ResultScreen({ result: r, name, title, onAgain }: { result: Result; name: string; title: string; onAgain: () => void }) {
  const [shared, setShared] = useState('');
  const celebrate = r.newBest || r.score >= r.maxScore * 0.7;
  const headline = r.newBest ? 'New personal best!' : r.correct === r.questions && r.questions > 0 ? 'Perfect game!' : r.correct >= r.questions / 2 ? 'Nice ears!' : 'Keep listening!';

  async function share() {
    setShared('');
    try {
      setShared(await shareResultCard(r, name, title));
    } catch {
      setShared("Couldn't share right now. Take a screenshot instead!");
    }
  }

  return (
    <div className="gts-stage gts-result">
      {celebrate && <Confetti />}
      <p className="eyebrow" style={{ color: 'var(--sun)' }}>{title} · {LABEL[r.difficulty]}</p>
      <p className="display" style={{ fontSize: 'clamp(30px, 6vw, 44px)', marginTop: 8 }}>{headline}</p>
      <p className="game-score" aria-label={`Final score ${r.score} out of ${r.maxScore}`}>{r.score.toLocaleString()}</p>
      <p style={{ margin: 0, color: 'var(--muted-dark)' }}>out of {r.maxScore.toLocaleString()}</p>

      <dl className="gts-result-grid">
        <div><dt>Correct</dt><dd>{r.correct}</dd></div>
        <div><dt>Wrong</dt><dd>{r.incorrect}</dd></div>
        <div><dt>No answer</dt><dd>{r.unanswered}</dd></div>
        <div><dt>Accuracy</dt><dd>{Math.round(r.accuracy)}%</dd></div>
        <div><dt>Avg answer</dt><dd>{r.avgResponseMs ? `${(r.avgResponseMs / 1000).toFixed(1)}s` : '—'}</dd></div>
        <div><dt>Personal best</dt><dd>{r.personalBest.toLocaleString()}</dd></div>
        <div className="is-wide"><dt>Leaderboard</dt><dd>{r.rank ? `#${r.rank} of ${r.rankedPlayers}` : r.eligible ? 'Not ranked yet' : 'This game doesn’t count'}</dd></div>
      </dl>

      <ol className="gts-review" aria-label="Your answers">
        {r.review.map((x, i) => (
          <li key={i} className={x.correct ? 'is-right' : 'is-wrong'}>
            <span className="gts-review-n">{i + 1}</span>
            <span style={{ minWidth: 0 }}>
              <strong>{x.title}</strong> <span style={{ opacity: 0.8 }}>· {x.artist}</span>
              <small>{x.correct ? `Right in ${(x.elapsedMs / 1000).toFixed(1)}s` : x.chosenTitle ? `You picked “${x.chosenTitle}”` : 'No answer'}</small>
            </span>
            <span className="gts-review-pts">+{x.points}</span>
          </li>
        ))}
      </ol>

      <div className="gts-result-actions">
        <button className="btn btn-sun" onClick={onAgain}>Play again</button>
        <Link className="btn btn-ghost-light" href="/game/guess-the-song/leaderboard">View leaderboard</Link>
        <button className="btn btn-ghost-light" onClick={share}>Share result</button>
        <Link className="btn btn-ghost-light" href="/">Back to concert</Link>
      </div>
      <p role="status" aria-live="polite" style={{ margin: 0, minHeight: 20, fontSize: 14, color: 'var(--muted-dark)' }}>{shared}</p>
    </div>
  );
}

function Confetti() {
  const colors = ['var(--sun)', 'var(--gp)', 'var(--go)', 'var(--paper)'];
  return (
    <div className="gts-confetti" aria-hidden="true">
      {Array.from({ length: 36 }).map((_, i) => (
        <span key={i} style={{ '--x': `${(i * 37) % 100}%`, '--d': `${(i % 9) * 0.12}s`, '--r': `${(i * 47) % 360}deg`, background: colors[i % colors.length] } as React.CSSProperties} />
      ))}
    </div>
  );
}
