'use client';

// Delta Chorus, still: every pass ID becomes its own river. Strands fall from one line (the matra
// every Bangla letter hangs from) and braid through a field seeded by the ID. Where they cross the
// off-centre disc they change colour, so the disc only shows as a place the river runs through.
// Same ID, same art, on every device.
import { useEffect, useRef } from 'react';
import { field, hashSeed, NIGHT_HUES, PALETTE, rng } from '@/lib/delta';

export function PassArt({ id, night = 1, height = 88, radius = 0 }: { id: string; night?: number; height?: number; radius?: number | string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const draw = () => {
      const w = canvas.clientWidth;
      if (!w) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const W = Math.round(w * dpr), H = Math.round(height * dpr);
      canvas.width = W;
      canvas.height = H;

      const seed = hashSeed(id);
      const r = rng(seed);
      const F = field({ seed, flow: Math.PI / 2 + (r() - 0.5) * 0.6, scale: 2.2, warp: 1.1, turn: 1.5 });
      const [current, flare] = NIGHT_HUES[night] ?? NIGHT_HUES[1];

      ctx.fillStyle = PALETTE.ink;
      ctx.fillRect(0, 0, W, H);

      // Field coordinates use the strip's height so meanders keep their size on any width.
      const S = H;
      const matraY = H * 0.16;
      const disc = { x: W * (0.28 + r() * 0.44), y: H * (0.5 + r() * 0.22), rad: H * (0.3 + r() * 0.1) };
      const count = Math.round(W / (2.4 * dpr));
      const strands: Path2D[] = [];
      const stepLen = 1.1 * dpr;
      for (let i = 0; i < count; i++) {
        const p = new Path2D();
        let x = ((i + 0.5 + (r() - 0.5) * 0.8) / count) * W;
        let y = matraY;
        p.moveTo(x, y);
        for (let s = 0; s < 260 && y < H + 2 && x > -2 && x < W + 2; s++) {
          const a = F(x / S, y / S, 0);
          x += Math.cos(a) * stepLen;
          y += Math.max(0.15 * stepLen, Math.sin(a) * stepLen); // always downstream: strands hang, never climb
          p.lineTo(x, y);
        }
        strands.push(p);
      }

      ctx.lineWidth = 0.9 * dpr;
      ctx.globalAlpha = 0.42;
      ctx.strokeStyle = current;
      for (const p of strands) ctx.stroke(p);

      // Inside the disc the same strands burn in the flare colour.
      ctx.save();
      ctx.beginPath();
      ctx.arc(disc.x, disc.y, disc.rad, 0, Math.PI * 2);
      ctx.clip();
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = flare;
      for (const p of strands) ctx.stroke(p);
      ctx.restore();

      // The matra: one paper line everything hangs from.
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = PALETTE.paper;
      ctx.fillRect(W * 0.05, matraY - dpr, W * 0.9, 2 * dpr);
      ctx.globalAlpha = 1;
    };

    draw();
    let last = canvas.clientWidth;
    const ro = new ResizeObserver(() => { if (canvas.clientWidth !== last) { last = canvas.clientWidth; draw(); } });
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [id, night, height]);

  return (
    <canvas ref={ref} role="img" aria-label="Pass artwork, unique to this pass"
      style={{ display: 'block', width: '100%', height, borderRadius: radius, background: PALETTE.ink }} />
  );
}
