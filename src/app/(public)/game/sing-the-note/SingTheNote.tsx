'use client';

// Sing the Note: sing Sa Re Ga Ma… and the ball rises and falls with your voice. Wooden walls come down the road
// towards you, each with a window at one note: sing that note to send the ball through.
// Everything runs in the browser: microphone and camera are read locally and nothing is recorded or uploaded.
import { useCallback, useEffect, useRef, useState } from 'react';
import { BALL_X, HIGH, LIVES, LOW, NOTES, TOL, WALL_W, newGame, speedFor, step, upcoming, type Game, type Wall } from '@/lib/games/sing/game';
import { decimate, detectPitch, median, rms, semitonesFor } from '@/lib/games/sing/pitch';

type Phase = 'intro' | 'asking' | 'calibrate' | 'ready' | 'playing' | 'paused' | 'over' | 'error';
type Mode = 'mic' | 'practice';
type Cam = 'off' | 'starting' | 'on' | 'unavailable';
type Spark = { x: number; y: number; vx: number; vy: number; life: number };

const GATE = 0.004; // quieter than this is silence (quiet laptop mics sit around 0.005–0.03 when singing)
const CLARITY = 0.72; // less periodic than this is breath or noise
const HOLD_MS = 160; // keep the last pitch this long through consonants ("R" of "Re") before the ball drops
const CALIB_FRAMES = 36; // ~0.6 s of a steady note sets Sa
const CALIB_WOBBLE = 0.8; // semitones of wobble allowed while holding Sa
const BEST_KEY = 'gpc-sing-best';
const SA_KEY = 'gpc-sing-sa';
const CAM_KEY = 'gpc-sing-cam';
const PRESETS = [
  { label: 'Lower voice', hz: 130.81 }, // C3
  { label: 'Higher voice', hz: 261.63 }, // C4
];

// ───────── the 3D view ─────────
// World units: X across the road (0 = the ball's lane), Y up from the road, and depth z: 0 where the ball is,
// 1 where walls appear, negative once they've gone past the ball towards you.
const Z0 = 4; // distance from the camera to the ball
const SPAN = 22; // distance from the ball to where walls appear
const EYE = 2.2; // camera height
const BASE_Y = 0.35; // ball height for the lowest note shown
const RANGE_Y = 5.6; // ball travel from the lowest to the highest note shown
const ROAD_X = 2.6;
const WALL_HALF = 3.3; // wider than the road, like a gate across it
const WALL_TOP = 6.9;
const HOLE_HALF = 2.7; // the window runs almost the whole width
const BALL_WR = 0.21; // small enough to sit inside a window
const TRACK = 1.04 - BALL_X; // game.ts track length from spawn to the ball
const BOARD = 0.012; // how thick a wall looks (depth)
const FADE = 0.05; // how far past the ball a wall takes to fade out

type View = { w: number; h: number; horizon: number; vpX: number; s0: number };
const viewFor = (w: number, h: number): View => ({ w, h, horizon: h * 0.6, vpX: w * (h > w ? 0.56 : 0.6), s0: h * 0.135 });
const scaleAt = (v: View, z: number) => (v.s0 * Z0) / Math.max(0.35, Z0 + z * SPAN);
const sx = (v: View, X: number, z: number) => v.vpX + X * scaleAt(v, z);
const sy = (v: View, Y: number, z: number) => v.horizon + (EYE - Y) * scaleAt(v, z);
const worldY = (semi: number) => BASE_Y + ((semi - LOW) / (HIGH - LOW)) * RANGE_Y;
const zOf = (x: number) => (x - BALL_X) / TRACK;
const semiFromScreenY = (v: View, y: number) => {
  const Y = EYE - (y - v.horizon) / v.s0;
  return Math.min(HIGH - 0.3, Math.max(LOW + 0.3, LOW + ((Y - BASE_Y) / RANGE_Y) * (HIGH - LOW)));
};

const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const readNumber = (key: string) => { try { return Number(localStorage.getItem(key)) || 0; } catch { return 0; } };
const writeNumber = (key: string, v: number) => { try { localStorage.setItem(key, String(v)); } catch {} };
const camWanted = () => { try { return localStorage.getItem(CAM_KEY) !== 'off'; } catch { return true; } };

/** A tileable wood texture, drawn once. 60 texture pixels = 1 world unit. */
function woodTexture() {
  const c = document.createElement('canvas');
  c.width = 240;
  c.height = 240;
  const g = c.getContext('2d')!;
  g.fillStyle = '#d9a96c';
  g.fillRect(0, 0, 240, 240);
  for (let x = 0; x < 240; x += 1) {
    const n = Math.sin(x * 0.21) * 0.5 + Math.sin(x * 0.047 + 1.3) * 0.35 + Math.sin(x * 0.9) * 0.15;
    g.fillStyle = n > 0.25 ? 'rgba(150,96,45,.22)' : n < -0.35 ? 'rgba(255,230,180,.18)' : 'rgba(0,0,0,0)';
    g.fillRect(x, 0, 1, 240);
  }
  for (let i = 0; i < 26; i++) {
    const x0 = (i * 37) % 240;
    g.strokeStyle = 'rgba(120,74,32,.28)';
    g.lineWidth = 1;
    g.beginPath();
    for (let y = 0; y <= 240; y += 6) g.lineTo(x0 + Math.sin(y * 0.05 + i) * 2.5, y);
    g.stroke();
  }
  g.fillStyle = 'rgba(110,66,28,.35)'; // plank seams
  for (const x of [0, 80, 160]) g.fillRect(x, 0, 2, 240);
  return c;
}

export function SingTheNote() {
  const [phase, setPhaseState] = useState<Phase>('intro');
  const [mode, setMode] = useState<Mode>('mic');
  const [cam, setCam] = useState<Cam>('off');
  const [error, setError] = useState('');
  const [sa, setSa] = useState(0);
  const [calib, setCalib] = useState({ progress: 0, hz: 0, level: 0, quietFor: 0, soundNoNote: false, suspended: false });
  const [hud, setHud] = useState({ score: 0, lives: LIVES, combo: 0, next: -1 });
  const [best, setBest] = useState(0);
  const [newBest, setNewBest] = useState(false);
  const [live, setLive] = useState('');

  const phaseRef = useRef<Phase>('intro');
  const modeRef = useRef<Mode>('mic');
  const camRef = useRef<Cam>('off');
  const saRef = useRef(0);
  const game = useRef<Game>(newGame());
  const sparks = useRef<Spark[]>([]);
  const shake = useRef(0);
  const travel = useRef(0); // how far the road has scrolled (world units)

  // Audio and camera
  const ctxRef = useRef<AudioContext | null>(null);
  const analyser = useRef<AnalyserNode | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const camStream = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const voice = useRef({ hz: 0, level: 0, history: [] as number[], lastVoiced: 0, lastLoud: 0 });
  const calibRef = useRef<number[]>([]);
  const calibStart = useRef(0);

  // Practice controls (no microphone)
  const practice = useRef({ target: 0, up: false, down: false });

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const size = useRef({ w: 0, h: 0, dpr: 1 });
  const fonts = useRef({ display: 'system-ui, sans-serif', bn: 'sans-serif' });

  const setPhase = useCallback((p: Phase) => { phaseRef.current = p; setPhaseState(p); }, []);
  const setCamState = useCallback((c: Cam) => { camRef.current = c; setCam(c); }, []);
  const showStage = phase === 'ready' || phase === 'playing' || phase === 'paused' || phase === 'over';

  useEffect(() => {
    setBest(readNumber(BEST_KEY));
    const css = getComputedStyle(document.documentElement);
    fonts.current = {
      display: css.getPropertyValue('--display').trim() || fonts.current.display,
      bn: css.getPropertyValue('--bn').trim() || fonts.current.bn,
    };
  }, []);

  // Stop the microphone and camera when leaving the page.
  useEffect(() => () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    camStream.current?.getTracks().forEach((t) => t.stop());
    ctxRef.current?.close().catch(() => {});
  }, []);

  // ───────── microphone, camera and Sa ─────────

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
      await ctx.resume().catch(() => {});
      const an = ctx.createAnalyser();
      an.fftSize = 2048;
      ctx.createMediaStreamSource(s).connect(an);
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = s;
      analyser.current = an;
      modeRef.current = 'mic';
      setMode('mic');
      if (camWanted() && camRef.current !== 'on') void startCamera();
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

  async function startCamera() {
    if (!navigator.mediaDevices?.getUserMedia) return setCamState('unavailable');
    setCamState('starting');
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      camStream.current?.getTracks().forEach((t) => t.stop());
      camStream.current = s;
      const v = videoRef.current;
      if (v) { v.srcObject = s; await v.play().catch(() => {}); }
      try { localStorage.setItem(CAM_KEY, 'on'); } catch {}
      setCamState('on');
    } catch {
      setCamState('unavailable');
    }
  }

  function stopCamera() {
    camStream.current?.getTracks().forEach((t) => t.stop());
    camStream.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    try { localStorage.setItem(CAM_KEY, 'off'); } catch {}
    setCamState('off');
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
    calibStart.current = performance.now();
    setCalib({ progress: 0, hz: 0, level: 0, quietFor: 0, soundNoNote: false, suspended: false });
    setPhase('calibrate');
  }

  function applySa(hz: number) {
    saRef.current = hz;
    setSa(hz);
    writeNumber(SA_KEY, hz);
    game.current = newGame();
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

  // Keep the canvas sharp at any size: tall like a phone screen on phones, wide on computers.
  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const fit = () => {
      const w = wrap.clientWidth;
      const tallest = Math.max(420, window.innerHeight * 0.8);
      const h = Math.round(w < 600 ? Math.min(tallest, Math.max(480, w * 1.5)) : Math.min(660, Math.max(460, w * 0.62)));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.height = `${h}px`;
      size.current = { w, h, dpr };
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);
    addEventListener('resize', fit);
    return () => { ro.disconnect(); removeEventListener('resize', fit); };
  }, [showStage]); // the canvas only exists while the play area is on screen

  // ───────── the frame loop: listen, move, draw ─────────

  useEffect(() => {
    const reduced = reducedMotion();
    let raf = 0;
    let last = performance.now();
    let buf: Float32Array<ArrayBuffer> | null = null;
    let half: Float32Array<ArrayBuffer> | null = null;
    let calibShownAt = 0;
    let wood: HTMLCanvasElement | null = null;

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
        v.lastLoud = now;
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

    const calibrate = (now: number) => {
      const v = voice.current;
      const list = calibRef.current;
      if (v.hz && v.history.length >= 3) {
        const x = 12 * Math.log2(v.hz / 440);
        // Keep only the run of readings close to the note being held now.
        const kept = list.filter((y) => Math.abs(y - x) <= CALIB_WOBBLE);
        list.length = 0;
        list.push(...kept.slice(-(CALIB_FRAMES - 1)), x);
      } else if (now - v.lastVoiced > 400) {
        list.length = 0;
      }
      if (now - calibShownAt > 90) {
        calibShownAt = now;
        const ctx = ctxRef.current;
        setCalib({
          progress: Math.min(1, list.length / CALIB_FRAMES),
          hz: Math.round(v.hz),
          level: Math.min(1, Math.sqrt(v.level) * 3.2),
          quietFor: v.lastLoud ? (now - v.lastLoud) / 1000 : (now - calibStart.current) / 1000,
          soundNoNote: now - v.lastLoud < 600 && now - v.lastVoiced > 1500 && now - calibStart.current > 3000,
          suspended: ctx?.state === 'suspended',
        });
      }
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
      const v = viewFor(size.current.w, size.current.h);
      const x = sx(v, 0, 0);
      const y = sy(v, worldY(g.ball), 0);
      for (let i = 0; i < 22; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = 80 + Math.random() * 220;
        sparks.current.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60, life: 0.6 });
      }
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const p = phaseRef.current;
      if (p === 'calibrate' || p === 'ready' || p === 'playing') listen(now);
      if (p === 'calibrate') calibrate(now);
      const g = game.current;
      if (p === 'ready') {
        // Warm-up: no walls, the ball just follows your voice.
        const semi = inputSemi(dt, null);
        if (semi !== null) g.ball += (semi - g.ball) * (1 - Math.exp(-dt * 14));
        else if (modeRef.current === 'mic') g.ball = Math.max(LOW + 0.3, g.ball - 7 * dt);
        travel.current += 2 * dt;
      }
      if (p === 'playing') {
        travel.current += (speedFor(g.passed) / TRACK) * SPAN * dt;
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
      shake.current = Math.max(0, shake.current - dt);
      for (const s of sparks.current) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 420 * dt; s.life -= dt; }
      sparks.current = sparks.current.filter((s) => s.life > 0);
      if (p === 'ready' || p === 'playing' || p === 'paused' || p === 'over') draw();
      raf = requestAnimationFrame(frame);
    };

    // ── drawing ──

    const quad = (ctx: CanvasRenderingContext2D, pts: [number, number][]) => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
    };

    const drawBackground = (ctx: CanvasRenderingContext2D, v: View) => {
      const video = videoRef.current;
      if (camRef.current === 'on' && video && video.readyState >= 2 && video.videoWidth) {
        // Your camera, mirrored like a selfie, filling the frame.
        const k = Math.max(v.w / video.videoWidth, v.h / video.videoHeight);
        const dw = video.videoWidth * k;
        const dh = video.videoHeight * k;
        ctx.save();
        ctx.translate(v.w, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(video, (v.w - dw) / 2, (v.h - dh) / 2, dw, dh);
        ctx.restore();
      } else {
        // A soft-lit room when the camera is off.
        const bg = ctx.createLinearGradient(0, 0, 0, v.horizon);
        bg.addColorStop(0, '#9aa3ad');
        bg.addColorStop(1, '#d8d4cb');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, v.w, v.h);
        const glow = ctx.createRadialGradient(v.w * 0.3, v.h * 0.25, 10, v.w * 0.3, v.h * 0.25, v.w * 0.7);
        glow.addColorStop(0, 'rgba(255,255,255,.35)');
        glow.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, v.w, v.h);
        ctx.fillStyle = '#b9b4a9';
        ctx.fillRect(0, v.horizon, v.w, v.h - v.horizon);
      }
    };

    const drawRoad = (ctx: CanvasRenderingContext2D, v: View) => {
      const zNear = -0.16;
      const zFar = 1.35;
      // Pavements on both sides, then the road.
      for (const side of [-1, 1]) {
        const a = side * ROAD_X;
        const b = side * (ROAD_X + 1.3);
        ctx.fillStyle = '#d4d6da';
        quad(ctx, [[sx(v, a, zNear), sy(v, 0, zNear)], [sx(v, b, zNear), sy(v, 0, zNear)], [sx(v, b, zFar), sy(v, 0, zFar)], [sx(v, a, zFar), sy(v, 0, zFar)]]);
        ctx.fill();
        // Tile joints: along the pavement, and across it scrolling towards you.
        ctx.strokeStyle = 'rgba(120,124,132,.45)';
        ctx.lineWidth = 1;
        for (const X of [a + side * 0.65]) {
          ctx.beginPath(); ctx.moveTo(sx(v, X, zNear), sy(v, 0, zNear)); ctx.lineTo(sx(v, X, zFar), sy(v, 0, zFar)); ctx.stroke();
        }
        const off = travel.current % 0.65;
        for (let d = -3.5; d < SPAN * zFar; d += 0.65) {
          const z = (d - off) / SPAN;
          if (z < zNear || z > zFar) continue;
          ctx.beginPath(); ctx.moveTo(sx(v, a, z), sy(v, 0, z)); ctx.lineTo(sx(v, b, z), sy(v, 0, z)); ctx.stroke();
        }
        // Kerb.
        ctx.fillStyle = '#a7abb2';
        const k = side * (ROAD_X + 0.12);
        quad(ctx, [[sx(v, a, zNear), sy(v, 0, zNear)], [sx(v, k, zNear), sy(v, 0, zNear)], [sx(v, k, zFar), sy(v, 0, zFar)], [sx(v, a, zFar), sy(v, 0, zFar)]]);
        ctx.fill();
      }
      const asphalt = ctx.createLinearGradient(0, sy(v, 0, zFar), 0, v.h);
      asphalt.addColorStop(0, '#8d9096');
      asphalt.addColorStop(1, '#55585e');
      ctx.fillStyle = asphalt;
      quad(ctx, [[sx(v, -ROAD_X, zNear), sy(v, 0, zNear)], [sx(v, ROAD_X, zNear), sy(v, 0, zNear)], [sx(v, ROAD_X, zFar), sy(v, 0, zFar)], [sx(v, -ROAD_X, zFar), sy(v, 0, zFar)]]);
      ctx.fill();
      // White edge lines and moving centre dashes.
      ctx.fillStyle = 'rgba(255,255,255,.9)';
      for (const X of [-ROAD_X + 0.25, ROAD_X - 0.25]) {
        quad(ctx, [[sx(v, X - 0.06, zNear), sy(v, 0, zNear)], [sx(v, X + 0.06, zNear), sy(v, 0, zNear)], [sx(v, X + 0.06, zFar), sy(v, 0, zFar)], [sx(v, X - 0.06, zFar), sy(v, 0, zFar)]]);
        ctx.fill();
      }
      const off = travel.current % 3;
      for (let d = -4; d < SPAN * zFar; d += 3) {
        const z1 = (d - off) / SPAN;
        const z2 = (d - off + 1.3) / SPAN;
        if (z2 < zNear || z1 > zFar) continue;
        const a = Math.max(z1, zNear);
        quad(ctx, [[sx(v, -0.07, a), sy(v, 0, a)], [sx(v, 0.07, a), sy(v, 0, a)], [sx(v, 0.07, z2), sy(v, 0, z2)], [sx(v, -0.07, z2), sy(v, 0, z2)]]);
        ctx.fill();
      }
      if (camRef.current === 'on') return;
      // Haze where the road meets the distance.
      const fogY = sy(v, 0, zFar);
      const fog = ctx.createLinearGradient(0, fogY - 30, 0, fogY + 40);
      fog.addColorStop(0, 'rgba(230,230,230,0)');
      fog.addColorStop(0.5, 'rgba(230,230,230,.55)');
      fog.addColorStop(1, 'rgba(230,230,230,0)');
      ctx.fillStyle = fog;
      ctx.fillRect(0, fogY - 30, v.w, 70);
    };

    /** The window in a wall, in world heights. */
    const holeOf = (w: Wall) => ({ top: worldY(NOTES[w.note].semi + TOL), bottom: worldY(NOTES[w.note].semi - TOL) });

    const drawTunnel = (ctx: CanvasRenderingContext2D, v: View, w: Wall, zN: number, zF: number) => {
      const { top, bottom } = holeOf(w);
      const c = (X: number, Y: number, z: number): [number, number] => [sx(v, X, z), sy(v, Y, z)];
      // Inside faces of the window: sides always face the camera; the ceiling only when above eye level, the sill only below.
      ctx.fillStyle = '#9c6834';
      quad(ctx, [c(-HOLE_HALF, top, zN), c(-HOLE_HALF, bottom, zN), c(-HOLE_HALF, bottom, zF), c(-HOLE_HALF, top, zF)]);
      ctx.fill();
      quad(ctx, [c(HOLE_HALF, top, zN), c(HOLE_HALF, bottom, zN), c(HOLE_HALF, bottom, zF), c(HOLE_HALF, top, zF)]);
      ctx.fill();
      if (top > EYE) {
        ctx.fillStyle = '#7d5128';
        quad(ctx, [c(-HOLE_HALF, top, zN), c(HOLE_HALF, top, zN), c(HOLE_HALF, top, zF), c(-HOLE_HALF, top, zF)]);
        ctx.fill();
      }
      if (bottom < EYE) {
        ctx.fillStyle = '#c08b4f';
        quad(ctx, [c(-HOLE_HALF, bottom, zN), c(HOLE_HALF, bottom, zN), c(HOLE_HALF, bottom, zF), c(-HOLE_HALF, bottom, zF)]);
        ctx.fill();
      }
    };

    const drawFace = (ctx: CanvasRenderingContext2D, v: View, w: Wall, zN: number, withLabels: boolean) => {
      const s = scaleAt(v, zN);
      const { top, bottom } = holeOf(w);
      const L = sx(v, -WALL_HALF, zN);
      const R = sx(v, WALL_HALF, zN);
      const T = sy(v, WALL_TOP, zN);
      const B = sy(v, 0, zN);
      const hl = sx(v, -HOLE_HALF, zN);
      const hr = sx(v, HOLE_HALF, zN);
      const ht = sy(v, top, zN);
      const hb = sy(v, bottom, zN);
      const facePath = () => {
        ctx.beginPath();
        ctx.rect(L, T, R - L, B - T);
        ctx.rect(hl, ht, hr - hl, hb - ht);
      };
      // Shadow on the road.
      ctx.fillStyle = 'rgba(0,0,0,.18)';
      ctx.beginPath();
      ctx.ellipse((L + R) / 2, B, (R - L) * 0.56, Math.max(2, s * 0.18), 0, 0, Math.PI * 2);
      ctx.fill();
      // Wooden face with the window cut out.
      wood ??= woodTexture();
      const pattern = ctx.createPattern(wood, 'repeat');
      if (pattern) {
        pattern.setTransform(new DOMMatrix().translateSelf(L, T).scaleSelf(s / 60, s / 60));
        ctx.fillStyle = pattern;
      } else {
        ctx.fillStyle = '#d9a96c';
      }
      facePath();
      ctx.fill('evenodd');
      if (w.flash > 0 && (w.state === 'hit' || w.state === 'passed')) {
        ctx.fillStyle = w.state === 'hit' ? `rgba(255,70,50,${Math.min(0.6, w.flash)})` : `rgba(61,220,132,${Math.min(0.5, w.flash)})`;
        facePath();
        ctx.fill('evenodd');
      }
      ctx.strokeStyle = 'rgba(92,56,22,.55)';
      ctx.lineWidth = Math.max(1, s * 0.03);
      ctx.strokeRect(L, T, R - L, B - T);
      ctx.strokeRect(hl, ht, hr - hl, hb - ht);
      if (!withLabels) return;
      // Note name in big outlined letters above the window (below it when there's no room), Bangla on the other side.
      const note = NOTES[w.note];
      const f = fonts.current;
      const room = 1.3;
      const nameAbove = top + room <= WALL_TOP;
      const fs = Math.max(8, s * 0.95);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      const label = (text: string, Y: number, font: string) => {
        ctx.font = font;
        ctx.lineWidth = Math.max(2, fs * 0.12);
        ctx.strokeStyle = 'rgba(60,40,20,.75)';
        ctx.strokeText(text, (L + R) / 2, sy(v, Y, zN));
        ctx.fillStyle = '#ffffff';
        ctx.fillText(text, (L + R) / 2, sy(v, Y, zN));
      };
      label(note.name, nameAbove ? top + 0.7 : bottom - 0.7, `800 ${fs}px ${f.display}`);
      const bnY = nameAbove ? bottom - 0.65 : top + 0.65;
      if (nameAbove ? bottom > 1.1 : top + 1.1 <= WALL_TOP) label(note.bn, bnY, `700 ${fs * 0.75}px ${f.bn}`);
      ctx.textBaseline = 'alphabetic';
    };

    const drawBall = (ctx: CanvasRenderingContext2D, v: View, g: Game) => {
      const x = sx(v, 0, 0);
      const Y = worldY(g.ball);
      const y = sy(v, Y, 0);
      const r = BALL_WR * v.s0;
      // Aim ring: where the ball has to be for the next window (far windows look higher or lower because of
      // perspective, so this shows the target at the ball's own distance). Green when your voice is on the note.
      const next = phaseRef.current === 'playing' ? upcoming(g) : undefined;
      if (next) {
        const semi = NOTES[next.note].semi;
        const on = Math.abs(g.ball - semi) <= TOL;
        const ay = sy(v, worldY(semi), 0);
        const half = sy(v, worldY(semi - TOL), 0) - ay;
        ctx.strokeStyle = on ? 'rgba(61,220,132,.95)' : 'rgba(255,210,63,.9)';
        ctx.lineWidth = 3;
        ctx.setLineDash([7, 6]);
        ctx.beginPath();
        ctx.ellipse(x, ay, r * 2.2, Math.max(r * 1.25, half), 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = on ? 'rgba(61,220,132,.16)' : 'rgba(255,210,63,.12)';
        ctx.fill();
      }
      // Shadow on the road, smaller and fainter the higher the ball.
      const k = Math.max(0.25, 1 - Y / 8);
      ctx.fillStyle = `rgba(0,0,0,${0.28 * k})`;
      ctx.beginPath();
      ctx.ellipse(x, sy(v, 0, 0), r * 1.1 * k, r * 0.3 * k, 0, 0, Math.PI * 2);
      ctx.fill();
      // A glowing orange ball.
      const glow = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 1.9);
      glow.addColorStop(0, 'rgba(255,160,40,.45)');
      glow.addColorStop(1, 'rgba(255,160,40,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, r * 1.9, 0, Math.PI * 2);
      ctx.fill();
      const body = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
      body.addColorStop(0, '#ffd08a');
      body.addColorStop(0.45, '#ff9a2e');
      body.addColorStop(1, '#e0660f');
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      // Peel dimples.
      ctx.fillStyle = 'rgba(200,80,10,.35)';
      for (let i = 0; i < 18; i++) {
        const a = i * 2.4;
        const d = r * (0.25 + ((i * 37) % 60) / 100);
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, Math.max(0.8, r * 0.05), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,.55)';
      ctx.beginPath();
      ctx.ellipse(x - r * 0.38, y - r * 0.42, r * 0.22, r * 0.13, -0.6, 0, Math.PI * 2);
      ctx.fill();
    };

    const drawMeter = (ctx: CanvasRenderingContext2D, v: View, next: Wall | undefined) => {
      // A glass tube on the left: the note ladder at the same heights as the ball, filled up to where your voice is.
      const x = 16;
      const tw = 14;
      const top = sy(v, worldY(HIGH - 0.3), 0);
      const bottom = sy(v, worldY(LOW + 0.3), 0);
      const f = fonts.current;
      ctx.fillStyle = 'rgba(255,255,255,.3)';
      ctx.strokeStyle = 'rgba(255,255,255,.6)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, top, tw, bottom - top, tw / 2); else ctx.rect(x, top, tw, bottom - top);
      ctx.fill();
      ctx.stroke();
      let level: number | null = null;
      if (modeRef.current === 'practice') level = practice.current.target;
      else if (voice.current.hz && saRef.current) level = semitonesFor(voice.current.hz, saRef.current, next ? NOTES[next.note].semi : null);
      if (level !== null) {
        const yv = Math.max(top, Math.min(bottom, sy(v, worldY(Math.max(LOW, Math.min(HIGH, level))), 0)));
        const fill = ctx.createLinearGradient(0, bottom, 0, top);
        fill.addColorStop(0, '#3ddc84');
        fill.addColorStop(0.6, '#d8f25a');
        fill.addColorStop(1, '#ffd23f');
        ctx.fillStyle = fill;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x + 2, yv, tw - 4, bottom - yv - 2, (tw - 4) / 2); else ctx.rect(x + 2, yv, tw - 4, bottom - yv - 2);
        ctx.fill();
      }
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      NOTES.forEach((n, i) => {
        const y = sy(v, worldY(n.semi), 0);
        const hot = next?.note === i && phaseRef.current !== 'ready';
        ctx.fillStyle = hot ? '#ffd23f' : 'rgba(255,255,255,.85)';
        ctx.fillRect(x + tw + 2, y - 1, hot ? 10 : 6, 2);
        ctx.font = `800 ${hot ? 15 : 12}px ${f.display}`;
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(0,0,0,.55)';
        ctx.strokeText(n.name, x + tw + 15, y);
        ctx.fillText(n.name, x + tw + 15, y);
      });
      ctx.textBaseline = 'alphabetic';
    };

    const draw = () => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx || !size.current.w) return;
      const { w, h, dpr } = size.current;
      const v = viewFor(w, h);
      const g = game.current;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      if (shake.current > 0) ctx.translate((Math.random() - 0.5) * 16 * shake.current, (Math.random() - 0.5) * 16 * shake.current);
      drawBackground(ctx, v);
      drawRoad(ctx, v);

      // Walls far to near, each drawn as a thin board at the middle of the stretch where it can hit the ball,
      // so the ball sits in the window right as it's scored. A wall fades out as soon as it's past the ball.
      const walls = g.walls
        .map((wall) => {
          const zc = zOf(wall.x + WALL_W / 2);
          return { wall, zc, zN: zc - BOARD / 2, zF: zc + BOARD / 2 };
        })
        .filter((o) => o.zc > -FADE && o.zc < 1.4)
        .sort((a, b) => b.zc - a.zc);
      let ballDrawn = false;
      for (const o of walls) {
        if (!ballDrawn && o.zc < 0) { drawBall(ctx, v, g); ballDrawn = true; }
        ctx.globalAlpha = o.zc < 0 ? Math.max(0, 1 + o.zc / FADE) : Math.min(1, (1.3 - o.zc) * 4);
        drawTunnel(ctx, v, o.wall, o.zN, o.zF);
        drawFace(ctx, v, o.wall, o.zN, o.zc >= 0);
        ctx.globalAlpha = 1;
      }
      if (!ballDrawn) drawBall(ctx, v, g);

      for (const s of sparks.current) {
        ctx.fillStyle = `rgba(255,${180 + Math.round(s.life * 100)},60,${Math.min(1, s.life * 2)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      drawMeter(ctx, v, upcoming(g));

      if (phaseRef.current === 'paused') {
        ctx.fillStyle = 'rgba(14,17,22,.6)';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#f6f3ec';
        ctx.textAlign = 'center';
        ctx.font = `800 34px ${fonts.current.display}`;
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
    practice.current.target = semiFromScreenY(viewFor(rect.width, rect.height), e.clientY - rect.top);
  }

  // ───────── screens ─────────

  const nextNote = hud.next >= 0 ? NOTES[hud.next] : null;
  const micHint = calib.suspended
    ? 'Sound is paused in this browser.'
    : calib.quietFor > 5
      ? 'We can’t hear anything from your microphone. Check it isn’t muted, and that the right one is chosen (microphone icon in the address bar).'
      : calib.soundNoNote
        ? 'We hear you, but not a clear note yet. Sing a long, steady “aaa” instead of speaking.'
        : '';

  return (
    <div className="game-stage sing-stage" style={{ display: 'grid', gap: 18 }}>
      <p role="status" aria-live="polite" className="sr-only">{live}</p>
      {/* The camera picture is drawn into the play area; this element only receives it. */}
      <video ref={videoRef} className="sing-video" playsInline muted aria-hidden="true" />

      {phase === 'intro' && (
        <div style={{ display: 'grid', gap: 18, justifyItems: 'start' }}>
          <p className="eyebrow" style={{ color: 'var(--sun)' }}>How to play</p>
          <p className="display" style={{ fontSize: 'clamp(30px, 6vw, 48px)', lineHeight: 1.05 }}>Sing the note on the wall. Your voice moves the ball.</p>
          <ul style={{ margin: 0, paddingLeft: 20, color: 'var(--muted-dark)', lineHeight: 1.7, maxWidth: 620 }}>
            <li>First, hold a comfortable “Saaa” so the game learns your Sa.</li>
            <li>Wooden walls come down the road, each with a window at one note: <span className="bn">সা রে গা মা পা ধা নি র্সা</span>.</li>
            <li>Sing higher and the ball rises; stop and it drops. Fit it through the window.</li>
            <li>Three misses and the game ends. Walls speed up as you go.</li>
          </ul>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            <button className="btn btn-sun" onClick={startMic} style={{ minHeight: 56, fontSize: 18, paddingInline: 28 }}>Play with my voice</button>
            <button className="btn btn-ghost-light" onClick={startPractice}>Practise without a mic</button>
          </div>
          <p style={{ margin: 0, fontSize: 14, color: 'var(--muted-dark)' }}>We’ll ask for your microphone, and your camera for the background (you can say no to the camera). Nothing is recorded or uploaded.</p>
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
          <div style={{ display: 'grid', gap: 6 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--muted-dark)' }}>Microphone</span>
            <div className="sing-level" role="meter" aria-label="Microphone level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(calib.level * 100)}>
              <div style={{ transform: `scaleX(${calib.level})` }} />
            </div>
          </div>
          <div style={{ display: 'grid', gap: 6 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--muted-dark)' }}>Holding your note</span>
            <div className="game-timer" role="progressbar" aria-label="Holding the note" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(calib.progress * 100)}>
              <div className="game-timer-fill" style={{ transform: `scaleX(${calib.progress})`, transition: 'transform .1s linear' }} />
            </div>
          </div>
          <p style={{ margin: 0, color: 'var(--muted-dark)', minHeight: 24 }}>
            {calib.hz ? `Hearing ${calib.hz} Hz. Keep it steady…` : 'Listening…'}
          </p>
          {micHint && (
            <p role="status" style={{ margin: 0, padding: '10px 14px', borderRadius: 12, background: 'var(--line)', lineHeight: 1.5 }}>
              {micHint}{' '}
              {calib.suspended && <button className="gts-link" onClick={() => ctxRef.current?.resume()}>Turn sound on</button>}
            </p>
          )}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
            <span style={{ fontSize: 14, color: 'var(--muted-dark)' }}>Or skip it and pick one:</span>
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
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {cam !== 'unavailable' && (
                <button className="btn btn-ghost-light" onClick={() => (cam === 'on' ? stopCamera() : startCamera())} disabled={cam === 'starting'} style={{ minHeight: 44 }}>
                  {cam === 'on' ? 'Camera off' : cam === 'starting' ? 'Starting camera…' : 'Camera on'}
                </button>
              )}
              {(phase === 'playing' || phase === 'paused') && (
                <button className="btn btn-ghost-light" onClick={togglePause} style={{ minHeight: 44 }}>{phase === 'paused' ? 'Resume' : 'Pause'}</button>
              )}
            </div>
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
                  ? <>Your Sa is {Math.round(sa)} Hz. Warm up: sing <span className="bn">সা রে গা মা</span> and watch the ball and the bar on the left climb.</>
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
