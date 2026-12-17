'use client';

// Live registration count for the hero: how many fans already have their pass.
// Shows the server's number straight away, then refreshes from /api/days every 30 s while the tab is visible and counts up to new numbers.
import { useEffect, useRef, useState } from 'react';

type Day = { taken: number; capacity: number; left: number; status: 'open' | 'upcoming' | 'closed' };

const REFRESH_MS = 30_000;
const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

export function RegCounter({ taken, capacity, left }: { taken: number; capacity: number; left: number }) {
  const [data, setData] = useState({ taken, capacity, left });
  const [shown, setShown] = useState(taken);
  const from = useRef(taken); // the page already shows the real number, so only later changes animate

  // When a refresh brings a new number, count up to it. Reduced motion: jump straight there.
  useEffect(() => {
    const target = data.taken;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { setShown(target); from.current = target; return; }
    const start = from.current;
    const t0 = performance.now();
    if (start === target) return;
    const ms = 700;
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      setShown(start + (target - start) * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = target;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [data.taken]);

  useEffect(() => {
    let stop = false;
    const refresh = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const r = await fetch('/api/days', { cache: 'no-store' });
        if (!r.ok) return;
        const day = ((await r.json()) as { days: Day[] }).days[0];
        if (day && !stop) setData({ taken: day.taken, capacity: day.capacity, left: day.left });
      } catch {
        // offline for a moment: keep the last number
      }
    };
    const id = setInterval(refresh, REFRESH_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => { stop = true; clearInterval(id); document.removeEventListener('visibilitychange', refresh); };
  }, []);

  const pct = data.capacity > 0 ? Math.min(1, data.taken / data.capacity) : 0;
  return (
    <div className="hero-count">
      <p className="hero-count-row">
        <span className="hero-count-num" aria-hidden="true">{fmt(shown)}</span>
        <span className="hero-count-label">{data.taken === 1 ? 'fan has' : 'fans have'} registered</span>
        {/* Screen readers get the real number once, not every animation frame */}
        <span className="sr-only">{fmt(data.taken)} {data.taken === 1 ? 'fan has' : 'fans have'} registered.</span>
      </p>
      <span className="hero-count-bar" aria-hidden="true"><span style={{ transform: `scaleX(${Math.max(pct, 0.02)})` }} /></span>
      <p className="hero-count-left">{data.left > 0 ? `${fmt(data.left)} free passes left` : 'All passes are claimed'}</p>
    </div>
  );
}
