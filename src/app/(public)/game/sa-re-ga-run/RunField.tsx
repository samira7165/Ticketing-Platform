'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { ballX, gateX, gateY, runNotes } from '@/lib/games/sing/game';

/** Live state the game writes every frame. The field only reads it. */
export type FieldSignal = {
  /** Ball height, percent of the arena. */
  y: number;
  /** Voice loudness 0–1 (practice mode uses a steady value). */
  level: number;
  /** Note the player is on, or -1 when between notes or silent. */
  note: number;
  /** Whether a pitch is currently being held. */
  voiced: boolean;
  /** Note the next gate asks for, or -1. */
  target: number;
  /** Distance travelled, in arena percent. */
  world: number;
  /** True while a run is in progress (records the pitch trace). */
  live: boolean;
  /** True while paused: keep the trace on screen without recording. */
  held: boolean;
  bursts: { kind: 'clear' | 'miss'; note: number }[];
  plucks: number[];
};

export const newFieldSignal = (): FieldSignal => ({
  y: gateY(0), level: 0, note: -1, voiced: false, target: -1, world: 0, live: false, held: false, bursts: [], plucks: [],
});

export const gateSpacing = gateX(0, 1) - gateX(0, 0);

// Tuned constants. Strings are modelled as fixed-end standing waves; each partial
// decays faster than the one below it, so a pluck starts bright and settles warm.
const SEED = 16; // one teental cycle
const PARTIALS = [1, 0.42, 0.24, 0.12, 0.07];
const DECAYS = [2.1, 3.4, 5, 7, 9];
const TRACE_POINTS = 260;
const MISS = '#fb705d';

function hash(x: number, y: number) {
  let h = (x * 374761393 + y * 668265263 + SEED * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const u = (x - xi) ** 2 * (3 - 2 * (x - xi)), v = (y - yi) ** 2 * (3 - 2 * (y - yi));
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function mulberry(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Mote = { x: number; y: number; vx: number; vy: number; life: number; age: number; size: number; color: string; fall: boolean };

export function RunField({ signal, colors, interactive, onStringPress }: {
  signal: RefObject<FieldSignal>;
  colors: string[];
  interactive: boolean;
  onStringPress?: (note: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const strings = useRef(runNotes.map(() => ({ drive: 0, partials: PARTIALS.map(() => 0) })));
  const pointerY = useRef<number | null>(null);
  const press = useRef(onStringPress);
  useEffect(() => { press.current = onStringPress; });

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const pen: CanvasRenderingContext2D = context;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    const random = mulberry(SEED);
    const trace: { w: number; y: number; level: number; note: number }[] = [];
    const motes: Mote[] = [];
    let width = 0, height = 0, ratio = 1, frame = 0, previous = 0, fade = 1;

    const resize = () => {
      ratio = Math.min(2, window.devicePixelRatio || 1);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    function pluck(index: number, strength = 1) {
      const string = strings.current[index];
      if (string) string.partials = string.partials.map((value, n) => Math.max(value, PARTIALS[n] * strength));
    }

    function burst(kind: 'clear' | 'miss', note: number, scroll: number) {
      if (still.matches) return;
      const px = (ballX / 100) * width + scroll;
      const py = (kind === 'clear' ? gateY(note) : signal.current.y) / 100 * height;
      const count = kind === 'clear' ? 34 : 16;
      for (let i = 0; i < count; i++) {
        const angle = kind === 'clear' ? (random() - 0.5) * Math.PI * 1.4 : -Math.PI / 2 + (random() - 0.5) * 2.2;
        const speed = (kind === 'clear' ? 40 : 70) + random() * 90;
        motes.push({
          x: px, y: py + (random() - 0.5) * height * 0.06,
          vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
          life: 0.8 + random() * 0.9, age: 0, size: 0.8 + random() * 1.6,
          color: kind === 'clear' ? colors[note] : MISS, fall: kind === 'miss',
        });
      }
      if (motes.length > 400) motes.splice(0, motes.length - 400);
    }

    function draw(now: number) {
      frame = requestAnimationFrame(draw);
      const dt = previous ? Math.min(0.05, (now - previous) / 1000) : 0;
      previous = now;
      const t = now / 1000;
      const s = signal.current;
      const scroll = (s.world / 100) * width;
      const calm = still.matches;

      for (const index of s.plucks.splice(0)) pluck(index);
      for (const event of s.bursts.splice(0)) {
        burst(event.kind, event.note, scroll);
        if (event.kind === 'clear') pluck(event.note, 0.8);
      }

      // Record the sung contour while a run is live; let it fade out afterwards.
      if (trace.length && s.world < trace[trace.length - 1].w) trace.length = 0; // a new run began
      if (s.live) {
        fade = 1;
        const last = trace[trace.length - 1];
        if (!last || s.world - last.w > 0.12) {
          trace.push({ w: s.world, y: s.voiced ? s.y : NaN, level: s.level, note: s.note });
          if (trace.length > TRACE_POINTS) trace.shift();
        }
      } else if (!s.held) {
        fade = Math.max(0, fade - dt * 0.6);
        if (!fade) trace.length = 0;
      }

      pen.setTransform(ratio, 0, 0, ratio, 0, 0);
      pen.clearRect(0, 0, width, height);
      pen.lineCap = 'round';
      pen.lineJoin = 'round';

      // Strings. The note you hold drives its string by sympathy; others ring down.
      strings.current.forEach((string, index) => {
        const resonant = s.voiced && s.note === index;
        const goal = resonant ? 0.25 + s.level * 0.75 : 0;
        string.drive += (goal - string.drive) * (1 - Math.exp(-dt * (goal > string.drive ? 12 : 3)));
        string.partials = string.partials.map((value, n) =>
          Math.max(value * Math.exp(-dt * DECAYS[n]), string.drive * PARTIALS[n] * 0.7));
        const energy = string.partials.reduce((sum, value, n) => sum + value / PARTIALS[n], 0) / PARTIALS.length;
        const base = (gateY(index) / 100) * height;
        const isTarget = s.target === index;
        const omega = 7 * 2 ** (runNotes[index].semi / 12);
        pen.strokeStyle = colors[index];
        pen.globalAlpha = Math.min(0.95, 0.16 + (isTarget ? 0.2 : 0) + energy * 0.6);
        pen.lineWidth = 1 + energy * 1.2;
        pen.beginPath();
        const steps = calm ? 1 : 72;
        for (let step = 0; step <= steps; step++) {
          const u = step / steps;
          let y = 0;
          if (!calm) {
            for (let n = 0; n < PARTIALS.length; n++) {
              y += string.partials[n] * Math.sin((n + 1) * Math.PI * u) * Math.cos((n + 1) * omega * t + n * 1.3);
            }
            // Jawari: the bridge end buzzes a little when the string is excited.
            y += energy * 0.35 * (noise(u * 40, t * 30) - 0.5) * Math.max(0, 1 - u * 8);
          }
          const x = u * width;
          const py = base + y * height * 0.022;
          if (step) pen.lineTo(x, py); else pen.moveTo(x, py);
        }
        pen.stroke();
      });

      // Meend trace: the pitch actually sung, scrolling away with the gates.
      const ballPx = (ballX / 100) * width;
      pen.globalAlpha = 1;
      for (let i = 1; i < trace.length; i++) {
        const a = trace[i - 1], b = trace[i];
        if (Number.isNaN(a.y) || Number.isNaN(b.y)) continue;
        const xb = ballPx - ((s.world - b.w) / 100) * width;
        if (xb < 0) continue;
        const xa = ballPx - ((s.world - a.w) / 100) * width;
        pen.globalAlpha = fade * (0.12 + 0.7 * (xb / ballPx) ** 1.6);
        pen.strokeStyle = b.note >= 0 ? colors[b.note] : '#e8f3ec';
        pen.lineWidth = 1.2 + b.level * 4.5;
        pen.beginPath();
        pen.moveTo(xa, (a.y / 100) * height);
        pen.lineTo(xb, (b.y / 100) * height);
        pen.stroke();
      }

      // Motes ride a noise flow field and the world scroll.
      for (let i = motes.length - 1; i >= 0; i--) {
        const mote = motes[i];
        mote.age += dt;
        if (mote.age >= mote.life) { motes.splice(i, 1); continue; }
        const angle = noise(mote.x * 0.012, mote.y * 0.012 + t * 0.4) * Math.PI * 4;
        mote.vx += Math.cos(angle) * 60 * dt;
        mote.vy += (mote.fall ? 260 : Math.sin(angle) * 60) * dt;
        mote.vx *= 1 - dt * 2.2;
        mote.vy *= 1 - dt * (mote.fall ? 0.8 : 2.2);
        mote.x += mote.vx * dt;
        mote.y += mote.vy * dt;
        const k = 1 - mote.age / mote.life;
        pen.globalAlpha = k * k;
        pen.fillStyle = mote.color;
        pen.beginPath();
        pen.arc(mote.x - scroll, mote.y, mote.size * (0.6 + k * 0.6), 0, Math.PI * 2);
        pen.fill();
      }
      pen.globalAlpha = 1;
    }

    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [colors, signal]);

  function nearest(event: React.PointerEvent<HTMLCanvasElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const y = ((event.clientY - box.top) / box.height) * 100;
    let best = -1, distance = 7;
    runNotes.forEach((_, index) => {
      const d = Math.abs(gateY(index) - y);
      if (d < distance) { distance = d; best = index; }
    });
    return { y, best };
  }

  return (
    <canvas
      ref={canvasRef}
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', touchAction: 'none', cursor: interactive ? 'pointer' : 'default' }}
      onPointerMove={(event) => {
        // Strum: crossing a string plucks it softly.
        const { y } = nearest(event);
        const last = pointerY.current;
        pointerY.current = y;
        if (last === null) return;
        runNotes.forEach((_, index) => {
          const line = gateY(index);
          if ((last - line) * (y - line) < 0) {
            const string = strings.current[index];
            string.partials = string.partials.map((value, n) => Math.max(value, PARTIALS[n] * 0.55));
          }
        });
      }}
      onPointerLeave={() => { pointerY.current = null; }}
      onPointerDown={(event) => {
        if (!interactive) return;
        const { best } = nearest(event);
        if (best >= 0) press.current?.(best);
      }}
    />
  );
}
