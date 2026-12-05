'use client';

// Sing the Note: sing Sa Re Ga Ma… and the ball rises and falls with your voice. Fit it through the gap in each wall.
// Everything runs in the browser: the microphone is read with the Web Audio API and nothing is recorded or uploaded.
import { useCallback, useEffect, useRef, useState } from 'react';
import { BALL_R, BALL_X, HIGH, LIVES, LOW, NOTES, TOL, WALL_W, newGame, step, upcoming, type Game } from '@/lib/games/sing/game';
import { decimate, detectPitch, median, rms, semitonesFor } from '@/lib/games/sing/pitch';

type Phase = 'intro' | 'asking' | 'calibrate' | 'ready' | 'playing' | 'paused' | 'over' | 'error';
type Mode = 'mic' | 'practice';
type Spark = { x: number; y: number; vx: number; vy: number; life: number };

const GATE = 0.01; // quieter than this is silence
const CLARITY = 0.8; // less periodic than this is breath or noise
const HOLD_MS = 160; // keep the last pitch this long through consonants ("R" of "Re") before the ball drops
const CALIB_FRAMES = 45; // ~0.75 s of a steady note sets Sa
const BEST_KEY = 'gpc-sing-best';
const SA_KEY = 'gpc-sing-sa';
const PRESETS = [
  { label: 'Lower voice', hz: 130.81 }, // C3
  { label: 'Higher voice', hz: 261.63 }, // C4
];

const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const readNumber = (key: string) => { try { return Number(localStorage.getItem(key)) || 0; } catch { return 0; } };
const writeNumber = (key: string, v: number) => { try { localStorage.setItem(key, String(v)); } catch {} };

export function SingTheNote() {
  const [phase, setPhaseState] = useState<Phase>('intro');
  const [mode, setMode] = useState<Mode>('mic');
  const [error, setError] = useState('');
  const [sa, setSa] = useState(0);
  const [calib, setCalib] = useState({ progress: 0, hz: 0 });
  const [hud, setHud] = useState({ score: 0, lives: LIVES, combo: 0, next: -1 });
  const [best, setBest] = useState(0);
  const [newBest, setNewBest] = useState(false);
  const [live, setLive] = useState('');

  const phaseRef = useRef<Phase>('intro');
  const modeRef = useRef<Mode>('mic');
  const saRef = useRef(0);
  const game = useRef<Game>(newGame());
  const sparks = useRef<Spark[]>([]);
  const trail = useRef<number[]>([]);
  const shake = useRef(0);

  // Audio
  const ctxRef = useRef<AudioContext | null>(null);
  const analyser = useRef<AnalyserNode | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const voice = useRef({ hz: 0, level: 0, history: [] as number[], lastVoiced: 0 });
  const calibRef = useRef<number[]>([]);

  // Practice controls (no microphone)
  const practice = useRef({ target: 0, up: false, down: false });

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const size = useRef({ w: 0, h: 0, dpr: 1 });
  const fonts = useRef({ display: 'system-ui, sans-serif', bn: 'sans-serif' });

  const setPhase = useCallback((p: Phase) => { phaseRef.current = p; setPhaseState(p); }, []);
  const showStage = phase === 'ready' || phase === 'playing' || phase === 'paused' || phase === 'over';

  useEffect(() => {
    setBest(readNumber(BEST_KEY));
    const css = getComputedStyle(document.documentElement);
    fonts.current = {
      display: css.getPropertyValue('--display').trim() || fonts.current.display,
      bn: css.getPropertyValue('--bn').trim() || fonts.current.bn,
    };
  }, []);

  // Stop the microphone when leaving the page.
  useEffect(() => () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    ctxRef.current?.close().catch(() => {});
  }, []);

  // ───────── microphone and Sa ─────────

  async function startMic() {
    setError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('This browser can’t use the microphone on this address. Open the site over https (or on localhost) and try again.');
      setPhase('error');
      return;
    }
    setPhase('asking');
    // Made (and resumed) during the tap itself: iOS keeps an audio context silent if it starts after the permission prompt.
    const ctx = ctxRef.current ?? new AudioContext();
    ctxRef.current = ctx;
    ctx.resume().catch(() => {});
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      await ctx.resume();
      const an = ctx.createAnalyser();
      an.fftSize = 2048;
      ctx.createMediaStreamSource(s).connect(an);
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = s;
      analyser.current = an;
      modeRef.current = 'mic';
      setMode('mic');
      const saved = readNumber(SA_KEY);
      if (saved >= 70 && saved <= 800) applySa(saved);
      else beginCalibration();
    } catch (e) {
      const name = (e as Error).name;
      setError(name === 'NotAllowedError' || name === 'SecurityError'
        ? 'Microphone access was blocked. Allow it from the icon next to the address bar, then try again.'
        : name === 'NotFoundError' ? 'We couldn’t find a microphone on this device.' : 'We couldn’t start the microphone. Try again.');
      setPhase('error');
    }
  }

  function startPractice() {
    modeRef.current = 'practice';
    setMode('practice');
    practice.current.target = 0;
    saRef.current = 0;
    setSa(0);
    game.current = newGame();
    setPhase('ready');
  }

  function beginCalibration() {
    calibRef.current = [];
    setCalib({ progress: 0, hz: 0 });
    setPhase('calibrate');
  }

  function applySa(hz: number) {
    saRef.current = hz;
    setSa(hz);
    writeNumber(SA_KEY, hz);
    game.current = newGame();
    trail.current = [];
    setPhase('ready');
  }

  function playScale() {
    const ctx = ctxRef.current ?? (ctxRef.current = new AudioContext());
    ctx.resume().catch(() => {});
    const base = saRef.current || 196;
    const t0 = ctx.currentTime + 0.05;
    NOTES.forEach((n, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.value = base * 2 ** (n.semi / 12);
      const t = t0 + i * 0.5;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.22, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.46);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.5);
    });
  }

  // ───────── game flow ─────────

  function startGame() {
    game.current = newGame();
    game.current.ball = modeRef.current === 'practice' ? practice.current.target : 0;
    sparks.current = [];
    trail.current = [];
    setHud({ score: 0, lives: LIVES, combo: 0, next: 0 });
    setNewBest(false);
    setLive(`Go. First note: ${NOTES[0].name}.`);
    setPhase('playing');
    canvasRef.current?.focus({ preventScroll: true });
  }

  const togglePause = useCallback(() => {
    if (phaseRef.current === 'playing') setPhase('paused');
    else if (phaseRef.current === 'paused') setPhase('playing');
  }, [setPhase]);

  // Pause when the tab is hidden; keyboard: Space/P/Esc pause, arrows and 1–8 move the ball in practice.
  useEffect(() => {
    const onVisible = () => { if (document.hidden && phaseRef.current === 'playing') setPhase('paused'); };
    const onKey = (e: KeyboardEvent, down: boolean) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const p = phaseRef.current;
      if (e.key === ' ' && e.target instanceof HTMLButtonElement) return; // the button's own click handles it
      if (down && (e.key === 'Escape' || e.key === 'p' || e.key === 'P' || (e.key === ' ' && (p === 'playing' || p === 'paused')))) {
        if (p === 'playing' || p === 'paused') { e.preventDefault(); togglePause(); }
        return;
      }
      if (modeRef.current !== 'practice' || (p !== 'playing' && p !== 'ready')) return;
      if (e.key === 'ArrowUp') { practice.current.up = down; e.preventDefault(); }
      if (e.key === 'ArrowDown') { practice.current.down = down; e.preventDefault(); }
      const n = Number(e.key);
      if (down && n >= 1 && n <= NOTES.length) practice.current.target = NOTES[n - 1].semi;
    };
    const kd = (e: KeyboardEvent) => onKey(e, true);
    const ku = (e: KeyboardEvent) => onKey(e, false);
    document.addEventListener('visibilitychange', onVisible);
    addEventListener('keydown', kd);
    addEventListener('keyup', ku);
    return () => { document.removeEventListener('visibilitychange', onVisible); removeEventListener('keydown', kd); removeEventListener('keyup', ku); };
  }, [setPhase, togglePause]);

  // Keep the canvas sharp at any size.
  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const fit = () => {
      const w = wrap.clientWidth;
      const h = Math.round(Math.min(560, Math.max(340, w * (w < 600 ? 1.05 : 0.6))));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.height = `${h}px`;
      size.current = { w, h, dpr };
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [showStage]); // the canvas only exists while the play area is on screen

  // ───────── the frame loop: listen, move, draw ─────────

  useEffect(() => {
    const reduced = reducedMotion();
    let raf = 0;
    let last = performance.now();
    let buf: Float32Array<ArrayBuffer> | null = null;
    let half: Float32Array<ArrayBuffer> | null = null;
    let calibShown = -1;
    let hzShown = -1;

    const listen = (now: number) => {
      const an = analyser.current;
      const ctx = ctxRef.current;
      const v = voice.current;
      if (!an || !ctx || modeRef.current !== 'mic') { v.hz = 0; v.level = 0; return; }
      if (!buf || buf.length !== an.fftSize) { buf = new Float32Array(an.fftSize); half = new Float32Array(an.fftSize / 2); }
      an.getFloatTimeDomainData(buf);
      v.level = rms(buf);
      let r = null;
      if (v.level > GATE) {
        r = ctx.sampleRate > 32000 ? detectPitch(decimate(buf, half!), ctx.sampleRate / 2) : detectPitch(buf, ctx.sampleRate);
      }
      if (r && r.clarity >= CLARITY && r.hz >= 70 && r.hz <= 1100) {
        v.lastVoiced = now;
        v.history.push(r.hz);
        if (v.history.length > 5) v.history.shift();
      } else if (now - v.lastVoiced > HOLD_MS) {
        v.history = [];
      }
      v.hz = v.history.length >= 2 ? median(v.history) : 0;
    };

    const calibrate = () => {
      const v = voice.current;
      const list = calibRef.current;
      if (v.hz && v.history.length >= 3) {
        list.push(12 * Math.log2(v.hz / 440));
        if (list.length > CALIB_FRAMES) list.shift();
        // Restart the count if the note wobbles more than half a semitone.
        const mid = median(list);
        if (list.some((x) => Math.abs(x - mid) > 0.5)) list.splice(0, list.length - 1);
      } else if (!v.hz) {
        list.length = 0;
      }
      const progress = Math.round((list.length / CALIB_FRAMES) * 20) / 20;
      const hzNow = Math.round(v.hz / 2) * 2; // steadier number on screen
      if (progress !== calibShown || hzNow !== hzShown) { calibShown = progress; hzShown = hzNow; setCalib({ progress, hz: hzNow }); }
      if (list.length >= CALIB_FRAMES) {
        const hz = 440 * 2 ** (median(list) / 12);
        if (hz >= 70 && hz <= 800) applySaRef.current(hz);
        else list.length = 0;
      }
    };

    // Where the voice (or the practice control) puts the ball, in semitones. Null when silent.
    const inputSemi = (dt: number, target: number | null) => {
      if (modeRef.current === 'practice') {
        const p = practice.current;
        if (p.up) p.target += 9 * dt;
        if (p.down) p.target -= 9 * dt;
        p.target = Math.min(HIGH - 0.3, Math.max(LOW + 0.3, p.target));
        return p.target;
      }
      const hz = voice.current.hz;
      return hz && saRef.current ? semitonesFor(hz, saRef.current, target) : null;
    };

    const burst = (g: Game) => {
      if (reduced) return;
      const { w, h } = size.current;
      for (let i = 0; i < 14; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = 60 + Math.random() * 140;
        sparks.current.push({ x: BALL_X * w, y: yOf(g.ball, h), vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.5 });
      }
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const p = phaseRef.current;
      if (p === 'calibrate' || p === 'ready' || p === 'playing') listen(now);
      if (p === 'calibrate') calibrate();
      const g = game.current;
      if (p === 'ready') {
        // Warm-up: no walls, the ball just follows your voice.
        const semi = inputSemi(dt, null);
        if (semi !== null) g.ball += (semi - g.ball) * (1 - Math.exp(-dt * 14));
        else if (modeRef.current === 'mic') g.ball = Math.max(LOW + 0.3, g.ball - 7 * dt);
      }
      if (p === 'playing') {
        const next = upcoming(g);
        const events = step(g, dt, { semi: inputSemi(dt, next ? NOTES[next.note].semi : null), gravity: modeRef.current === 'mic' });
        for (const e of events) {
          if (e.kind === 'pass') { burst(g); setLive(`Yes! ${NOTES[e.note].name}, plus ${e.points}.`); }
          if (e.kind === 'hit') { shake.current = reduced ? 0 : 0.35; setLive(`Missed ${NOTES[e.note].name}. ${g.lives} ${g.lives === 1 ? 'life' : 'lives'} left.`); }
          if (e.kind === 'over') {
            if (modeRef.current === 'mic' && g.score > readNumber(BEST_KEY)) { writeNumber(BEST_KEY, g.score); setBest(g.score); setNewBest(true); }
            setLive(`Game over. ${g.score} points.`);
            setPhase('over');
          }
        }
        const after = upcoming(g);
        const nextNote = after ? after.note : -1;
        setHud((h) => (h.score === g.score && h.lives === g.lives && h.combo === g.combo && h.next === nextNote ? h : { score: g.score, lives: g.lives, combo: g.combo, next: nextNote }));
      }
      if (p === 'ready' || p === 'playing') {
        trail.current.push(g.ball);
        if (trail.current.length > 14) trail.current.shift();
      }
      shake.current = Math.max(0, shake.current - dt);
      for (const s of sparks.current) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 300 * dt; s.life -= dt; }
      sparks.current = sparks.current.filter((s) => s.life > 0);
      if (p === 'ready' || p === 'playing' || p === 'paused' || p === 'over') draw();
      raf = requestAnimationFrame(frame);
    };

    const draw = () => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;
      const { w, h, dpr } = size.current;
      const g = game.current;
      const f = fonts.current;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      if (shake.current > 0) ctx.translate((Math.random() - 0.5) * 14 * shake.current, (Math.random() - 0.5) * 14 * shake.current);

      // Background and the note lines (the next note's line is highlighted).
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#171b24');
      bg.addColorStop(1, '#0e1116');
      ctx.fillStyle = bg;
      ctx.fillRect(-20, -20, w + 40, h + 40);
      const next = upcoming(g);
      const meterW = 58;
      NOTES.forEach((n, i) => {
        const y = yOf(n.semi, h);
        const hot = next?.note === i && phaseRef.current !== 'ready';
        ctx.strokeStyle = hot ? 'rgba(255,210,63,.55)' : 'rgba(246,243,236,.08)';
        ctx.lineWidth = hot ? 2 : 1;
        ctx.setLineDash(hot ? [6, 6] : []);
        ctx.beginPath();
        ctx.moveTo(meterW, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      });
      ctx.setLineDash([]);

      // Walls.
      for (const wall of g.walls) {
        const x = wall.x * w;
        const ww = WALL_W * w;
        const note = NOTES[wall.note];
        const gapTop = yOf(note.semi + TOL, h);
        const gapBottom = yOf(note.semi - TOL, h);
        const hit = wall.state === 'hit';
        const passed = wall.state === 'passed';
        ctx.globalAlpha = hit ? 0.45 + wall.flash : 1;
        const fill = hit ? '#ff6b5b' : passed && wall.flash > 0 ? '#3ddc84' : '#e4dfd3';
        for (const [top, bottom] of [[-20, gapTop], [gapBottom, h + 20]]) {
          ctx.fillStyle = fill;
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(x, top, ww, bottom - top, top < 0 ? [0, 0, 10, 10] : [10, 10, 0, 0]);
          else ctx.rect(x, top, ww, bottom - top);
          ctx.fill();
          // A little wood grain.
          ctx.strokeStyle = 'rgba(14,17,22,.08)';
          ctx.lineWidth = 1;
          for (let k = 1; k < 4; k++) {
            const gx = x + (ww * k) / 4 + Math.sin(k * 3.1) * 3;
            ctx.beginPath();
            ctx.moveTo(gx, Math.max(top, 0));
            ctx.lineTo(gx, Math.min(bottom, h));
            ctx.stroke();
          }
        }
        ctx.globalAlpha = 1;
        // The note name goes in the taller block; its Bangla name in the other one if there's room.
        const topRoom = gapTop;
        const bottomRoom = h - gapBottom;
        const size1 = Math.min(30, ww * 0.42);
        ctx.fillStyle = '#0e1116';
        ctx.textAlign = 'center';
        ctx.font = `800 ${size1}px ${f.display}`;
        const nameY = topRoom >= bottomRoom ? gapTop - 14 : gapBottom + 14 + size1 * 0.8;
        ctx.fillText(note.name, x + ww / 2, nameY);
        const bnRoom = topRoom >= bottomRoom ? bottomRoom : topRoom;
        if (bnRoom > size1 + 16) {
          ctx.font = `700 ${size1 * 0.8}px ${f.bn}`;
          ctx.fillText(note.bn, x + ww / 2, topRoom >= bottomRoom ? gapBottom + 12 + size1 * 0.75 : gapTop - 12);
        }
      }

      // Ball, with a short trail.
      const bx = BALL_X * w;
      const br = Math.max(11, BALL_R * w * 0.9, h * 0.028);
      trail.current.forEach((s, i) => {
        ctx.fillStyle = `rgba(255,210,63,${(i / trail.current.length) * 0.25})`;
        ctx.beginPath();
        ctx.arc(bx - (trail.current.length - i) * 5, yOf(s, h), br * (0.4 + (i / trail.current.length) * 0.5), 0, Math.PI * 2);
        ctx.fill();
      });
      const by = yOf(g.ball, h);
      const grad = ctx.createRadialGradient(bx - br * 0.35, by - br * 0.35, br * 0.1, bx, by, br);
      grad.addColorStop(0, '#fff3b8');
      grad.addColorStop(1, '#ffd23f');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0e1116';
      ctx.lineWidth = 2;
      ctx.stroke();

      for (const s of sparks.current) {
        ctx.fillStyle = `rgba(61,220,132,${Math.min(1, s.life * 2)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Pitch meter on the left: the note ladder, where your voice is, and how loud.
      ctx.fillStyle = 'rgba(14,17,22,.92)';
      ctx.fillRect(0, 0, meterW, h);
      ctx.strokeStyle = 'rgba(246,243,236,.12)';
      ctx.beginPath();
      ctx.moveTo(meterW + 0.5, 0);
      ctx.lineTo(meterW + 0.5, h);
      ctx.stroke();
      ctx.textAlign = 'left';
      NOTES.forEach((n, i) => {
        const y = yOf(n.semi, h);
        const hot = next?.note === i && phaseRef.current !== 'ready';
        ctx.fillStyle = hot ? '#ffd23f' : 'rgba(246,243,236,.6)';
        ctx.font = `800 ${hot ? 15 : 13}px ${f.display}`;
        ctx.fillText(n.name, 18, y + 5);
      });
      const v = voice.current;
      const level = Math.min(1, v.level * 8);
      ctx.fillStyle = '#2a2f38';
      ctx.fillRect(6, 10, 5, h - 20);
      ctx.fillStyle = level > 0.75 ? '#ffd23f' : '#3ddc84';
      ctx.fillRect(6, 10 + (h - 20) * (1 - level), 5, (h - 20) * level);
      if (modeRef.current === 'mic' && v.hz && saRef.current) {
        const y = yOf(Math.min(HIGH, Math.max(LOW, semitonesFor(v.hz, saRef.current, next ? NOTES[next.note].semi : null))), h);
        ctx.fillStyle = '#ffd23f';
        ctx.beginPath();
        ctx.moveTo(meterW - 2, y);
        ctx.lineTo(meterW - 12, y - 6);
        ctx.lineTo(meterW - 12, y + 6);
        ctx.fill();
      }

      if (phaseRef.current === 'paused') {
        ctx.fillStyle = 'rgba(14,17,22,.6)';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#f6f3ec';
        ctx.textAlign = 'center';
        ctx.font = `800 34px ${f.display}`;
        ctx.fillText('Paused', w / 2, h / 2);
      }
    };

    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [setPhase]);

  // The frame loop is set up once; it reaches applySa through a ref so it always gets the current one.
  const applySaRef = useRef(applySa);
  applySaRef.current = applySa;

  // Practice: drag on the play area to move the ball.
  function onPointer(e: React.PointerEvent<HTMLCanvasElement>) {
    if (modeRef.current !== 'practice' || (e.type === 'pointermove' && !e.buttons)) return;
    const rect = e.currentTarget.getBoundingClientRect();
    practice.current.target = semiOf(e.clientY - rect.top, rect.height);
  }

  // ───────── screens ─────────

  const nextNote = hud.next >= 0 ? NOTES[hud.next] : null;

  return (
    <div className="game-stage sing-stage" style={{ display: 'grid', gap: 18 }}>
      <p role="status" aria-live="polite" className="sr-only">{live}</p>

      {phase === 'intro' && (
        <div style={{ display: 'grid', gap: 18, justifyItems: 'start' }}>
          <p className="eyebrow" style={{ color: 'var(--sun)' }}>How to play</p>
          <p className="display" style={{ fontSize: 'clamp(30px, 6vw, 48px)', lineHeight: 1.05 }}>Sing the note on the wall. Your voice moves the ball.</p>
          <ul style={{ margin: 0, paddingLeft: 20, color: 'var(--muted-dark)', lineHeight: 1.7, maxWidth: 620 }}>
            <li>First, hold a comfortable “Saaa” so the game learns your Sa.</li>
            <li>Each wall shows a note: <span className="bn">সা রে গা মা পা ধা নি র্সা</span>. Sing it and the ball rises to fit the gap.</li>
            <li>Higher note, higher ball. Stop singing and the ball drops.</li>
            <li>Three misses and the game ends. Walls speed up as you go.</li>
          </ul>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            <button className="btn btn-sun" onClick={startMic} style={{ minHeight: 56, fontSize: 18, paddingInline: 28 }}>Play with my voice</button>
            <button className="btn btn-ghost-light" onClick={startPractice}>Practise without a mic</button>
          </div>
          <p style={{ margin: 0, fontSize: 14, color: 'var(--muted-dark)' }}>Your voice stays on this phone. Nothing is recorded or uploaded. Headphones help in a noisy room.</p>
        </div>
      )}

      {phase === 'asking' && <p style={{ margin: 0, fontSize: 18 }}>Allow the microphone when your browser asks…</p>}

      {phase === 'error' && (
        <div style={{ display: 'grid', gap: 14, justifyItems: 'start' }}>
          <p role="alert" style={{ margin: 0, fontWeight: 600 }}>{error}</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            <button className="btn btn-sun" onClick={startMic}>Try again</button>
            <button className="btn btn-ghost-light" onClick={startPractice}>Practise without a mic</button>
          </div>
        </div>
      )}

      {phase === 'calibrate' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <p className="eyebrow" style={{ color: 'var(--sun)' }}>Find your Sa</p>
          <p className="display" style={{ fontSize: 'clamp(30px, 6vw, 48px)', lineHeight: 1.05 }}>
            Sing a comfortable “Saaa” and hold it. <span className="bn" style={{ fontWeight: 700 }}>সা</span>
          </p>
          <div className="game-timer" role="progressbar" aria-label="Holding the note" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(calib.progress * 100)}>
            <div className="game-timer-fill" style={{ transform: `scaleX(${calib.progress})`, transition: 'transform .1s linear' }} />
          </div>
          <p style={{ margin: 0, color: 'var(--muted-dark)', minHeight: 24 }}>
            {calib.hz ? `Hearing ${calib.hz} Hz. Keep it steady…` : 'Listening… sing a little louder if nothing happens.'}
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
            <span style={{ fontSize: 14, color: 'var(--muted-dark)' }}>Or pick one:</span>
            {PRESETS.map((p) => <button key={p.label} className="btn btn-ghost-light" onClick={() => applySa(p.hz)} style={{ minHeight: 44 }}>{p.label}</button>)}
          </div>
        </div>
      )}

      {showStage && (
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <span className="game-pill">{hud.score.toLocaleString()} pts</span>
              <span className="game-pill" aria-label={`${hud.lives} lives`}>{'●'.repeat(Math.max(0, hud.lives))}{'○'.repeat(Math.max(0, LIVES - hud.lives))}</span>
              {hud.combo > 1 && <span className="game-pill" style={{ background: 'var(--go)', color: 'var(--ink)' }}>{hud.combo} in a row</span>}
              {mode === 'mic' ? <span className="game-pill">Best {best.toLocaleString()}</span> : <span className="game-pill">Practice</span>}
            </div>
            {(phase === 'playing' || phase === 'paused') && (
              <button className="btn btn-ghost-light" onClick={togglePause} style={{ minHeight: 44 }}>{phase === 'paused' ? 'Resume' : 'Pause'}</button>
            )}
          </div>

          {phase === 'playing' && nextNote && (
            <p className="sing-prompt" aria-hidden="true">
              Sing <strong>{nextNote.name}</strong> <span className="bn">{nextNote.bn}</span>
            </p>
          )}

          <div ref={wrapRef} style={{ position: 'relative' }}>
            <canvas
              ref={canvasRef}
              className="sing-canvas"
              tabIndex={0}
              role="img"
              aria-label={mode === 'practice'
                ? 'Play area. Use the arrow keys, keys 1 to 8, or drag to move the ball.'
                : 'Play area. The ball follows the note you sing.'}
              onPointerDown={onPointer}
              onPointerMove={onPointer}
            />
          </div>

          {phase === 'ready' && (
            <div style={{ display: 'grid', gap: 12, justifyItems: 'start' }}>
              <p style={{ margin: 0, color: 'var(--muted-dark)', lineHeight: 1.5 }}>
                {mode === 'mic'
                  ? <>Your Sa is {Math.round(sa)} Hz. Warm up: sing <span className="bn">সা রে গা মা</span> and watch the ball climb the ladder.</>
                  : <>Practice: hold ↑ / ↓, press 1–8 for Sa to Sa’, or drag on the play area.</>}
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                <button className="btn btn-sun" onClick={startGame} style={{ minHeight: 56, fontSize: 18, paddingInline: 28 }}>Start</button>
                <button className="btn btn-ghost-light" onClick={playScale}>Hear the scale</button>
                {mode === 'mic' && <button className="btn btn-ghost-light" onClick={beginCalibration}>Set my Sa again</button>}
              </div>
            </div>
          )}

          {phase === 'over' && (
            <div style={{ display: 'grid', gap: 10, justifyItems: 'start' }}>
              <p className="eyebrow" style={{ color: 'var(--sun)' }}>{newBest ? 'New best!' : 'Game over'}</p>
              <p className="game-score">{hud.score}</p>
              <p style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>
                {game.current.passed} {game.current.passed === 1 ? 'wall' : 'walls'} cleared{mode === 'mic' ? ` · best ${best.toLocaleString()}` : ''}
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 6 }}>
                <button className="btn btn-sun" onClick={startGame}>Play again</button>
                {mode === 'mic' ? (
                  <button className="btn btn-ghost-light" onClick={beginCalibration}>Set my Sa again</button>
                ) : (
                  <button className="btn btn-ghost-light" onClick={startMic}>Play with my voice</button>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

const PAD = 14;
/** Height on screen for a semitone value (higher note → higher on screen). */
function yOf(semi: number, h: number) {
  return PAD + ((HIGH - semi) / (HIGH - LOW)) * (h - 2 * PAD);
}
function semiOf(y: number, h: number) {
  return Math.min(HIGH - 0.3, Math.max(LOW + 0.3, HIGH - ((y - PAD) / (h - 2 * PAD)) * (HIGH - LOW)));
}
