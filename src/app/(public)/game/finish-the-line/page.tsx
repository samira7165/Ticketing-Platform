import { MERCH } from '@/lib/event';
import { FinishTheLine } from './FinishTheLine';

export const metadata = { title: 'Finish the Line: daily lyrics game — Cholo Bangladesh' };

export default function GamePage() {
  const unlocks = MERCH.filter((m) => m.unlockPoints)
    .map((m) => ({ title: m.title, points: m.unlockPoints! }))
    .sort((a, b) => a.points - b.points);
  return (
    <>
      <section className="wrap page-head" data-progress="exit" data-ghost="চলো" style={{ paddingTop: 72, paddingBottom: 28 }}>
        <p className="eyebrow rv" style={{ color: '#1B6FD1' }}>Daily game for pass holders</p>
        <h1 className="display rv" style={{ '--d': 1, marginTop: 10, fontSize: 'clamp(48px, 7vw, 96px)', lineHeight: 0.95, letterSpacing: '-0.04em' } as React.CSSProperties}>
          Finish<br />the line.
        </h1>
        <p className="rv" style={{ '--d': 2, margin: '20px 0 0', fontSize: 18, lineHeight: 1.55, maxWidth: 600, color: 'var(--muted)' } as React.CSSProperties}>
          Five lyrics from the line-up, each missing its ending. Pick the right one before the clock runs out. Everyone gets the same lines each day, and your points unlock free merch.
        </p>
      </section>
      <section className="wrap" style={{ paddingBottom: 96, maxWidth: 880 }}>
        <FinishTheLine unlocks={unlocks} />
      </section>
    </>
  );
}
