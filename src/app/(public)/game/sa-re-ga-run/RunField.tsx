'use client';

import { useEffect, useRef, type RefObject } from 'react';
import {
  ballX, gateOpening, gateWidth, gateX, gateY, newSideRun, runnerNotePosition,
  runnerPickup, runNotes, runTravel, type RunnerDifficulty, type RunnerPower,
} from '@/lib/games/sing/game';
import styles from './run.module.css';

type Run = ReturnType<typeof newSideRun>;
export type ArcadeEffects = {
  bursts: { kind: 'clear' | 'miss'; note: number }[];
  previewNote: number;
};
type Spark = { x: number; y: number; vx: number; vy: number; life: number; color: string };
const stars = Array.from({ length: 48 }, (_, index) => ({
  x: ((index * 97 + 19) % 487) / 487,
  y: ((index * 37 + 7) % 251) / 251,
  depth: (index % 3 + 1) / 3,
}));
const powerMarks: Record<RunnerPower, string> = { shield: '⬡', slow: '◷', double: '×2', magnet: '∩' };
const wrap = (x: number, size: number) => ((x % size) + size) % size;

export function RunField({ run, effects, colors, phase, difficulty, onLane }: {
  run: RefObject<Run>;
  effects: RefObject<ArcadeEffects>;
  colors: readonly string[];
  phase: 'preview' | 'playing' | 'paused' | 'over';
  difficulty: RunnerDifficulty;
  onLane?: (note: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const phaseRef = useRef(phase);
  useEffect(() => { phaseRef.current = phase; }, [phase]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const pen: CanvasRenderingContext2D = context;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let width = 1, height = 1, ratio = 1, frame = 0, previous = 0;
    const previewRun = newSideRun(difficulty);
    let lastRun: Run | null = null;
    let track: { x: number; y: number }[] = [];
    const sparks: Spark[] = [];
    let lastPhase = phaseRef.current;
    let shake = 0;
    let groundGlow: CanvasGradient;
    let haze: CanvasGradient;

    const resize = () => {
      width = Math.max(1, canvas.clientWidth);
      height = Math.max(1, canvas.clientHeight);
      ratio = Math.min(2, devicePixelRatio || 1);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      haze = pen.createRadialGradient(width * .68, height * .52, 0, width * .68, height * .52, width * .61);
      haze.addColorStop(0, '#402076');
      haze.addColorStop(.58, '#1b123d');
      haze.addColorStop(1, '#100b23');
      groundGlow = pen.createLinearGradient(0, height * .7, 0, height);
      groundGlow.addColorStop(0, '#19103200');
      groundGlow.addColorStop(1, '#813de154');
      track = [];
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    function drawWorld(scroll: number, time: number) {
      pen.fillStyle = haze;
      pen.fillRect(0, 0, width, height);
      pen.fillStyle = '#d9c9ff';
      for (const star of stars) {
        const x = wrap(star.x * width - scroll * star.depth * .14, width);
        pen.globalAlpha = (.12 + .35 * star.depth) * (.8 + Math.sin(time * 1.6 + star.x * 16) * .2);
        pen.fillRect(x, star.y * height * .89, star.depth + .5, star.depth + .5);
      }
      pen.globalAlpha = 1;
      const horizon = height * .71;
      const span = Math.max(66, width * .125);
      for (let i = -1; i < width / span + 1; i++) {
        const x = i * span - wrap(scroll * .27, span);
        const peak = height * (.19 + ((i + Math.floor(scroll * .27 / span) + 20) % 4) * .065);
        pen.fillStyle = '#231443';
        pen.strokeStyle = '#ab6bff22';
        pen.beginPath();
        pen.moveTo(x, horizon);
        pen.lineTo(x + span * .25, horizon - peak);
        pen.lineTo(x + span * .68, horizon - peak);
        pen.lineTo(x + span, horizon);
        pen.closePath();
        pen.fill();
        pen.stroke();
      }
      pen.fillStyle = groundGlow;
      pen.fillRect(0, horizon, width, height - horizon);
      pen.strokeStyle = '#a971f632';
      pen.beginPath();
      for (let i = 0; i < 8; i++) {
        const y = horizon + (height - horizon) * (i / 8) ** 2;
        pen.moveTo(0, y);
        pen.lineTo(width, y);
      }
      const gridStep = Math.max(32, width * .075);
      const drift = wrap(scroll * .62, gridStep);
      for (let i = -2; i < width / gridStep + 2; i++) {
        const x = i * gridStep - drift;
        pen.moveTo(width * .56 + (x - width * .56) * .37, horizon);
        pen.lineTo(x, height);
      }
      pen.stroke();
      pen.fillStyle = '#c796ff55';
      pen.fillRect(0, 0, width, 1);
      pen.fillRect(0, height * .975, width, 1);
    }

    function gateBlock(x: number, y: number, w: number, h: number, color: string, bottomLip: boolean, kind: string, angle: number) {
      if (h <= 0) return;
      const bevel = Math.min(w * (kind === 'narrow' ? .42 : .24), h * .24, 18);
      const lip = bottomLip ? y + h : y;
      const far = bottomLip ? y : y + h;
      const direction = bottomLip ? -1 : 1;
      const core = x + w / 2;
      const shoulder = lip + direction * Math.min(h * .53, w * .82);
      const neck = lip + direction * Math.min(h * .82, w * 1.28);
      const inset = w * (kind === 'musical' ? .13 : .23);
      pen.fillStyle = color + '1c';
      pen.fillRect(x, y, w, h);
      const body = pen.createLinearGradient(x, 0, x + w, 0);
      body.addColorStop(0, '#170e2d');
      body.addColorStop(.19, color + '98');
      body.addColorStop(.22, '#2a1a48');
      body.addColorStop(.78, '#211536');
      body.addColorStop(1, color + '76');
      pen.beginPath();
      pen.moveTo(x + inset, far);
      pen.lineTo(x + inset, neck);
      if (kind === 'moving') {
        pen.bezierCurveTo(core - w * .11, shoulder, x, shoulder, x, lip + bevel * direction * 2);
        pen.quadraticCurveTo(x, lip, x + bevel, lip);
      } else if (kind === 'rotating') {
        pen.lineTo(x, shoulder);
        pen.lineTo(x, lip + bevel * direction * 2);
        pen.quadraticCurveTo(x, lip, x + bevel, lip);
      } else {
        pen.lineTo(x, shoulder);
        pen.lineTo(x, lip + bevel * direction);
        pen.lineTo(x + bevel, lip);
      }
      pen.lineTo(x + w - bevel, lip);
      if (kind === 'moving') {
        pen.quadraticCurveTo(x + w, lip, x + w, lip + bevel * direction * 2);
        pen.bezierCurveTo(x + w, shoulder, core + w * .11, shoulder, x + w - inset, neck);
      } else if (kind === 'rotating') {
        pen.quadraticCurveTo(x + w, lip, x + w, lip + bevel * direction * 2);
        pen.lineTo(x + w, shoulder);
      } else {
        pen.lineTo(x + w, lip + bevel * direction);
        pen.lineTo(x + w, shoulder);
      }
      pen.lineTo(x + w - inset, neck);
      pen.lineTo(x + w - inset, far);
      pen.closePath();
      pen.fillStyle = body;
      pen.fill();
      pen.strokeStyle = color + 'd9';
      pen.lineWidth = 1.1;
      pen.stroke();
      pen.save();
      pen.clip();
      pen.strokeStyle = color + '36';
      for (let row = 0; row < h; row += kind === 'musical' ? 9 : 15) {
        const line = far - direction * row;
        pen.beginPath();
        pen.moveTo(x + w * .25, line);
        pen.lineTo(x + w * .77, line + direction * 4);
        pen.stroke();
      }
      if (kind === 'rotating') {
        const rotor = Math.min(w * .36, h * .3);
        pen.translate(x + w / 2, lip + direction * (rotor + bevel));
        pen.rotate(angle);
        pen.strokeStyle = color;
        pen.beginPath();
        pen.arc(0, 0, rotor, 0, Math.PI * 2);
        pen.moveTo(-rotor, 0);
        pen.lineTo(rotor, 0);
        pen.moveTo(0, -rotor);
        pen.lineTo(0, rotor);
        pen.stroke();
      }
      pen.restore();
      pen.strokeStyle = color;
      pen.shadowColor = color;
      pen.shadowBlur = 13;
      pen.lineWidth = kind === 'musical' ? 4 : 2;
      pen.beginPath();
      pen.moveTo(x + bevel, lip);
      pen.lineTo(x + w - bevel, lip);
      pen.stroke();
      pen.shadowBlur = 0;
    }

    function token(x: number, y: number, color: string, symbol: string, size: number, pulse: number) {
      pen.save();
      pen.translate(x, y + pulse);
      pen.strokeStyle = color;
      pen.fillStyle = '#17112c';
      pen.shadowColor = color;
      pen.shadowBlur = 12;
      pen.lineWidth = 1.3;
      pen.beginPath();
      pen.moveTo(0, -size);
      pen.lineTo(size, 0);
      pen.lineTo(0, size);
      pen.lineTo(-size, 0);
      pen.closePath();
      pen.fill();
      pen.stroke();
      pen.shadowBlur = 0;
      pen.fillStyle = color;
      pen.textAlign = 'center';
      pen.textBaseline = 'middle';
      pen.font = '700 ' + Math.round(size * 1.13) + 'px system-ui';
      pen.fillText(symbol, 0, -.3);
      pen.restore();
    }

    function draw(now: number) {
      frame = requestAnimationFrame(draw);
      const dt = previous ? Math.min(.045, (now - previous) / 1000) : 0;
      previous = now;
      const phase = phaseRef.current;
      const preview = phase === 'preview';
      if (phase !== lastPhase || run.current !== lastRun) {
        if (lastPhase !== 'playing' || preview) track = [];
        lastPhase = phase;
        lastRun = run.current;
      }
      const current = preview ? previewRun : run.current;
      const seconds = reduced.matches ? 0 : now / 1000;
      const travel = runTravel(current.progress, current.score);
      const scroll = travel * width / 100;
      const demoInset = preview && width > 650 ? .40 : 0;
      const scale = demoInset ? .47 : 1;
      const project = (x: number) => (demoInset + x / 100 * scale) * width;
      const px = project(ballX);
      const selected = effects.current.previewNote;
      const py = (preview && selected >= 0 ? gateY(selected) : current.y) * height / 100;
      const color = colors[preview && selected >= 0 ? selected : current.queue[0]];
      const radius = Math.max(8, Math.min(width * .025, height * .035, 15));

      pen.setTransform(ratio, 0, 0, ratio, 0, 0);
      drawWorld(scroll, seconds);
      for (const event of effects.current.bursts.splice(0)) {
        if (reduced.matches) continue;
        if (event.kind === 'miss') shake = .24;
        for (let i = 0; i < 18; i++) {
          const a = i * 2.4;
          sparks.push({ x: px, y: py, vx: Math.cos(a) * (36 + i * 5), vy: Math.sin(a) * (44 + i * 4),
            life: .38 + i * .018, color: event.kind === 'miss' ? '#ff86bd' : colors[event.note] });
        }
      }
      pen.save();
      if (shake > 0) {
        shake = Math.max(0, shake - dt);
        pen.translate(Math.sin(now * .12) * shake * 23, 0);
      }
      const gates = [current.previous, ...current.queue];
      for (let index = 0; index < gates.length; index++) {
        const note = gates[index];
        if (note == null) continue;
        const offset = index - 1;
        const number = current.score + offset;
        const x = project(gateX(current.progress, offset, current.score));
        const w = gateWidth * width * scale / 100;
        if (x + w < 0 || x - w > width) continue;
        const opening = gateOpening(note, number, current.clock, current.difficulty);
        const top = opening.top * height / 100;
        const bottom = opening.bottom * height / 100;
        gateBlock(x - w / 2, 0, w, top, colors[note], true, opening.kind, opening.angle);
        gateBlock(x - w / 2, bottom, w, height - bottom, colors[note], false, opening.kind, opening.angle);
        pen.fillStyle = colors[note];
        pen.textAlign = 'center';
        pen.textBaseline = 'bottom';
        pen.font = '800 ' + Math.min(15, Math.max(10, w * .27)) + 'px system-ui';
        pen.fillText(runNotes[note].name, x, top - 7);
        if (offset < 0) continue;
        const bob = Math.sin(seconds * 4 + number) * 3;
        const size = Math.min(14, Math.max(9, width * .017));
        if (offset > 0 || !current.noteTaken) {
          const p = runnerNotePosition(note, number, travel, current.y, current.powers.magnet > current.clock);
          const pickupX = project(p.x);
          if (pickupX > 0 && pickupX < width) token(pickupX, p.y * height / 100, colors[note], '♪', size, bob);
        }
        const bonus = runnerPickup(note, number, true);
        if (bonus.power && (offset > 0 || !current.powerTaken)) {
          const pickupX = project(bonus.x - travel);
          if (pickupX > 0 && pickupX < width) token(pickupX, bonus.y * height / 100, '#e8adff', powerMarks[bonus.power], size * .9, -bob);
        }
      }

      if (!reduced.matches && phase === 'playing' && current.speed > 0) {
        const stride = Math.max(1, width * dt * (.16 + current.speed * .06));
        track = track.map(point => ({ x: point.x - stride, y: point.y }));
        track.push({ x: px, y: py });
        if (track.length > 26) track.shift();
      } else if (phase === 'playing') {
        track.shift();
      }
      const last = track.length - 1;
      if (last > 0) {
        pen.lineCap = 'round';
        pen.shadowColor = color;
        pen.shadowBlur = 10;
        for (let i = 1; i <= last; i++) {
          const t = i / last;
          pen.globalAlpha = t * t * .66;
          pen.strokeStyle = color;
          pen.lineWidth = radius * t * .85;
          pen.beginPath();
          pen.moveTo(track[i - 1].x, track[i - 1].y);
          pen.lineTo(track[i].x, track[i].y);
          pen.stroke();
        }
        pen.globalAlpha = 1;
        pen.shadowBlur = 0;
      }
      const orb = pen.createRadialGradient(px - radius * .34, py - radius * .39, 0, px, py, radius);
      orb.addColorStop(0, '#fff');
      orb.addColorStop(.43, '#f3eaff');
      orb.addColorStop(.72, color);
      orb.addColorStop(1, '#8154e0');
      pen.fillStyle = orb;
      pen.shadowColor = color;
      pen.shadowBlur = 24;
      pen.beginPath();
      pen.arc(px, py, radius, 0, Math.PI * 2);
      pen.fill();
      pen.shadowBlur = 0;
      if (current.powers.shield > current.clock) {
        pen.strokeStyle = '#78f7e8';
        pen.lineWidth = 1.5;
        pen.beginPath();
        pen.arc(px, py, radius + 6, 0, Math.PI * 2);
        pen.stroke();
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const spark = sparks[i];
        spark.life -= dt;
        if (spark.life <= 0) { sparks.splice(i, 1); continue; }
        spark.x += spark.vx * dt;
        spark.y += spark.vy * dt;
        pen.globalAlpha = Math.min(1, spark.life * 2);
        pen.fillStyle = spark.color;
        pen.fillRect(spark.x, spark.y, 2.2, 2.2);
      }
      pen.globalAlpha = 1;
      pen.restore();
    }

    frame = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); };
  }, [colors, difficulty, effects, run]);

  return <canvas ref={canvasRef} className={styles.gameCanvas} aria-hidden="true" onPointerDown={onLane ? (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const y = (event.clientY - rect.top) * 100 / rect.height;
    const closest = runNotes.reduce((best, _, index) => Math.abs(gateY(index) - y) < Math.abs(gateY(best) - y) ? index : best, 0);
    onLane(closest);
  } : undefined} />;
}

export function VoiceWaveform({ samples, active }: { samples: RefObject<Float32Array>; active: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const pen: CanvasRenderingContext2D = context;
    let frame = 0, width = 0, height = 0, ratio = 1;
    let gradient: CanvasGradient;
    const resize = () => {
      ratio = Math.min(2, devicePixelRatio || 1);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      gradient = pen.createLinearGradient(0, 0, width, 0);
      gradient.addColorStop(0, '#a47aff');
      gradient.addColorStop(.5, '#6cf5cf');
      gradient.addColorStop(1, '#9bbdff');
      if (!active) paint();
    };
    function paint() {
      pen.setTransform(ratio, 0, 0, ratio, 0, 0);
      pen.clearRect(0, 0, width, height);
      pen.strokeStyle = active ? gradient : '#79668e';
      pen.lineWidth = 1.5;
      pen.beginPath();
      for (let index = 0; index < samples.current.length; index++) {
        const x = index * width / (samples.current.length - 1);
        const y = height / 2 - (active ? Math.max(-.46, Math.min(.46, samples.current[index] * 4)) * height : 0);
        if (index) pen.lineTo(x, y); else pen.moveTo(x, y);
      }
      pen.stroke();
    }
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    const draw = () => {
      paint();
      frame = requestAnimationFrame(draw);
    };
    if (active) draw();
    return () => { cancelAnimationFrame(frame); observer.disconnect(); };
  }, [active, samples]);

  return <canvas ref={ref} className={styles.waveform} aria-hidden="true" />;
}
