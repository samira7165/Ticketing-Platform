import { DAYS } from '@/lib/event';
import { RequestBoard } from './RequestBoard';

export const metadata = { title: 'Request a song — Cholo Bangladesh' };

export default function RequestsPage() {
  return (
    <>
      <section className="wrap page-head" data-progress="exit" data-ghost="চলো" style={{ paddingTop: 72, paddingBottom: 28 }}>
        <p className="eyebrow rv" style={{ color: '#1B6FD1' }}>For pass holders</p>
        <h1 className="display rv" style={{ '--d': 1, marginTop: 10, fontSize: 'clamp(48px, 7vw, 96px)', lineHeight: 0.95, letterSpacing: '-0.04em' } as React.CSSProperties}>
          What should<br />they play?
        </h1>
        <p className="rv" style={{ '--d': 2, margin: '20px 0 0', fontSize: 18, lineHeight: 1.55, maxWidth: 600, color: 'var(--muted)' } as React.CSSProperties}>
          Request a song for your night, or +1 one that&apos;s already on the list. The bands see the most-wanted songs before the show.
        </p>
      </section>
      <RequestBoard nights={DAYS.map((d) => ({ id: d.id, label: `Night ${d.id}` }))} />
    </>
  );
}
