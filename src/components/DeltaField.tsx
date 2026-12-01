'use client';

// Delta Chorus, live: a crowd of particles braiding downstream through a seeded noise river.
// Every bar a beat ring rolls out from the "sun" and the voices it passes flare yellow.
// Tap the hero to drop your own beat; scroll faster and the crowd surges.
// Fills its positioned parent. Pauses off screen and in background tabs. Reduced motion: one still frame.
import { useEffect, useRef } from 'react';
import { field, noise3, PALETTE } from '@/lib/delta';

const BEAT_MS = 1250; // 96 bpm, every second beat
const DECAY = 0.045; // how fast trails fade into the ink
const SEED = 20251203;

type Ring = { x: number; y: number; r: number; amp: number };

export function DeltaField({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const host = canvas?.parentElement;
    if (!canvas || !host) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const phone = matchMedia('(max-width: 899px)').matches;
    const F = field({ seed: SEED, flow: 1.25, scale: 1.6, warp: 0.9 });
    // Channels: particles are drawn toward the zero-contours of a second noise, stretched along the flow.
    // Those contours meander, split and rejoin, which is what turns a drizzle of voices into a braided delta.
    const C = noise3(SEED + 7);
    const CS = 2.4, EPS = 0.01;

    let W = 0, H = 0, S = 1, dpr = 1, N = 0;
    let xs = new Float32Array(0), ys = new Float32Array(0), heat = new Float32Array(0), tone = new Uint8Array(0), age = new Uint16Array(0);
    const rings: Ring[] = [];
    // Deterministic per page load: particles are seeded too, so the opening frame is composed, not random.
    let r = 0x9e3779b9;
    const rand = () => ((r = (Math.imul(r ^ (r >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0) / 4294967296);

    const sun = () => (W >= 900 * dpr ? { x: W * 0.7, y: H * 0.46 } : { x: W * 0.5, y: H * 0.6 });

    const spawn = (i: number, anywhere: boolean) => {
      xs[i] = (rand() * 1.3 - 0.3) * W; // flow leans right, so start some off the left edge
      ys[i] = anywhere ? rand() * H : -rand() * H * 0.08;
      heat[i] = 0;
      age[i] = 0;
    };

    const resize = () => {
      const rect = host.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, phone ? 1.5 : 2);
      W = Math.max(1, Math.round(rect.width * dpr));
      H = Math.max(1, Math.round(rect.height * dpr));
      S = Math.min(W, H);
      canvas.width = W;
      canvas.height = H;
      N = Math.min(phone ? 520 : 1000, Math.round((rect.width * rect.height) / 900));
      xs = new Float32Array(N); ys = new Float32Array(N); heat = new Float32Array(N); tone = new Uint8Array(N); age = new Uint16Array(N);
      for (let i = 0; i < N; i++) { tone[i] = rand() < 0.3 ? 0 : 1; spawn(i, true); }
      ctx.fillStyle = PALETTE.ink;
      ctx.fillRect(0, 0, W, H);
    };

    // Buckets by colour so each frame is four strokes, not hundreds.
    const COLORS = [PALETTE.indigo, PALETTE.gp, PALETTE.sun, PALETTE.paper];
    const paths: Path2D[] = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];

    let t = 0;
    let energy = 1;
    const step = (fade: boolean) => {
      if (fade) {
        ctx.globalAlpha = DECAY;
        ctx.fillStyle = PALETTE.ink;
        ctx.fillRect(0, 0, W, H);
      }
      for (let k = 0; k < 4; k++) paths[k] = new Path2D();
      const speed = 0.0024 * S * energy;
      const band = S * 0.06;

      for (let i = 0; i < N; i++) {
        const x0 = xs[i], y0 = ys[i];
        const a = F(x0 / S, y0 / S, t);
        let h = heat[i] * 0.968; // a voice hit by the beat keeps glowing for about half a second
        let x = x0 + Math.cos(a) * speed * (1 + h * 2.2);
        let y = y0 + Math.sin(a) * speed * (1 + h * 2.2);
        const cx = (x0 / S) * CS, cy = (y0 / S) * CS * 0.55;
        const c = C(cx, cy, t * 0.6);
        const gx = C(cx + EPS, cy, t * 0.6) - c, gy = C(cx, cy + EPS, t * 0.6) - c;
        const gl = Math.hypot(gx, gy) || 1;
        const k = Math.max(-1, Math.min(1, c * 9)) * speed * 0.85;
        x -= (gx / gl) * k;
        y -= (gy / gl) * k;
        for (const ring of rings) {
          const dx = x - ring.x, dy = y - ring.y;
          const d = Math.hypot(dx, dy) || 1;
          const off = Math.abs(d - ring.r);
          if (off < band) {
            const f = (1 - off / band) * ring.amp;
            x += (dx / d) * f * S * 0.012;
            y += (dy / d) * f * S * 0.012;
            if (f > h) h = f;
          }
        }
        heat[i] = h;
        xs[i] = x; ys[i] = y;
        age[i]++;
        const b = h > 0.8 ? 3 : h > 0.28 ? 2 : tone[i];
        paths[b].moveTo(x0, y0);
        paths[b].lineTo(x, y);
        if (y > H + 4 || x > W + 4 || x < -W * 0.35 || age[i] > 900) spawn(i, false);
      }

      ctx.lineCap = 'round';
      for (let k = 0; k < 4; k++) {
        ctx.lineWidth = (k >= 2 ? 2 : 1.25) * dpr;
        ctx.globalAlpha = k === 0 ? 0.6 : k === 1 ? 0.55 : 0.9;
        ctx.strokeStyle = COLORS[k];
        ctx.stroke(paths[k]);
      }
      ctx.globalAlpha = 1;

      for (let k = rings.length - 1; k >= 0; k--) {
        const ring = rings[k];
        ring.r += S * 0.011;
        ring.amp *= 0.986;
        if (ring.r > Math.hypot(W, H) || ring.amp < 0.05) rings.splice(k, 1);
      }
      t += 0.0035 * energy;
    };

    resize();

    if (reduced) {
      // One composed still: let the river settle, no fading, no beats.
      ctx.globalAlpha = 1;
      for (let s = 0; s < 120; s++) step(false);
      return;
    }

    let raf = 0, running = false, visible = true, lastBeat = performance.now(), lastY = window.scrollY;
    const frame = (now: number) => {
      const y = window.scrollY;
      const dy = Math.abs(y - lastY);
      lastY = y;
      energy += (1 + Math.min(dy * 0.05, 2.2) - energy) * 0.08;
      if (now - lastBeat > BEAT_MS) {
        lastBeat = now;
        const s = sun();
        rings.push({ x: s.x, y: s.y, r: 0, amp: 0.85 });
      }
      step(true);
      raf = requestAnimationFrame(frame);
    };
    const sync = () => {
      const should = visible && !document.hidden;
      if (should && !running) { running = true; lastY = window.scrollY; raf = requestAnimationFrame(frame); }
      if (!should && running) { running = false; cancelAnimationFrame(raf); }
    };

    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync(); });
    io.observe(canvas);
    document.addEventListener('visibilitychange', sync);

    let resizeTimer = 0;
    const ro = new ResizeObserver(() => { clearTimeout(resizeTimer); resizeTimer = window.setTimeout(resize, 120); });
    ro.observe(host);

    // Tap anywhere on the hero (not on a link or button) to drop a beat there.
    const tap = (e: PointerEvent) => {
      if ((e.target as Element).closest('a, button')) return;
      const rect = host.getBoundingClientRect();
      rings.push({ x: (e.clientX - rect.left) * dpr, y: (e.clientY - rect.top) * dpr, r: 0, amp: 1.25 });
      try { if (e.pointerType === 'touch') navigator.vibrate?.(8); } catch {}
    };
    host.addEventListener('pointerdown', tap);

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      clearTimeout(resizeTimer);
      document.removeEventListener('visibilitychange', sync);
      host.removeEventListener('pointerdown', tap);
    };
  }, []);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
