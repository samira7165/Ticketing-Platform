'use client';

// 7 · Light up the crowd, and Look around 360°. The count is the real number of passes taken (GET /api/days); your
// own light adds one on this device. Once your light is on, the "I'm going" clip maker is one tap away.
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { Icon } from './icons';

const KEY = 'gpc-light';

export function CrowdActions({ look, onLook, onGoing }: { look: boolean; onLook: () => void; onGoing: () => void }) {
  const [lit, setLit] = useState(false);
  const [base, setBase] = useState<number | null>(null);
  const [pop, setPop] = useState(false);

  useEffect(() => {
    try { setLit(localStorage.getItem(KEY) === '1'); } catch {}
    api<{ days: { taken: number }[] }>('/days').then((r) => setBase(r.days.reduce((n, d) => n + d.taken, 0))).catch(() => setBase(0));
  }, []);

  const toggle = () => {
    const on = !lit;
    setLit(on);
    setPop(on);
    try { localStorage.setItem(KEY, on ? '1' : '0'); } catch {}
  };
  const count = base === null ? null : base + (lit ? 1 : 0);

  return (
    <div className="hud-actions">
      <button type="button" className={`hud-glass hud-light${lit ? ' is-lit' : ''}${pop ? ' is-pop' : ''}`} aria-pressed={lit} onClick={toggle} onAnimationEnd={() => setPop(false)}>
        <span className="hud-light-icon"><Icon name="phone" size={18} /></span>
        <span className="hud-light-text">
          <strong>{lit ? 'Your light is on' : 'Light up the crowd'}</strong>
          <span className="hud-label">{count === null ? '— lights on' : `${count.toLocaleString('en-US')} lights on`}</span>
        </span>
      </button>
      {lit && <button type="button" className="hud-glass hud-pill hud-going" onClick={onGoing}>Make your I&apos;m going clip</button>}
      <div className="hud-actions-row">
        <button type="button" className={`hud-pill ${look ? 'hud-sun' : 'hud-glass'}`} aria-pressed={look} onClick={onLook}>
          {look ? 'Back to the show' : 'Look around 360°'}
        </button>
      </div>
    </div>
  );
}
