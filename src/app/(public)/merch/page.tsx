import { MERCH } from '@/lib/event';
import { MerchGrid } from './MerchGrid';

export const metadata = { title: 'Digital merch — Cholo Bangladesh' };

export default function MerchPage() {
  return (
    <>
      <section className="wrap page-head" data-progress="exit" data-ghost="চলো" style={{ paddingTop: 72, paddingBottom: 32 }}>
        <p className="eyebrow rv" style={{ color: '#1B6FD1' }}>Free with your pass</p>
        <h1 className="display rv" style={{ '--d': 1, marginTop: 10, fontSize: 'clamp(48px, 7vw, 96px)', lineHeight: 0.95, letterSpacing: '-0.04em' } as React.CSSProperties}>
          The digital<br />merch drop.
        </h1>
        <p className="rv" style={{ '--d': 2, margin: '20px 0 0', fontSize: 18, lineHeight: 1.55, maxWidth: 600, color: 'var(--muted)' } as React.CSSProperties}>
          Unlock items with your verified GP pass. Some are free right away, some unlock after you check in at the gate, and some you earn with points from the daily lyrics game.
        </p>
      </section>
      <MerchGrid items={MERCH} />
    </>
  );
}
