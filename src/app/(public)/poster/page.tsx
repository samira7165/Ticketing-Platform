import { PosterMaker } from './PosterMaker';

export const metadata = { title: 'Make your fan poster — Cholo Bangladesh' };

export default function PosterPage() {
  return (
    <>
      <section className="wrap page-head" data-progress="exit" data-ghost="চলো" style={{ paddingTop: 72, paddingBottom: 24 }}>
        <p className="eyebrow rv" style={{ color: '#1B6FD1' }}>Show your love</p>
        <h1 className="display rv" style={{ '--d': 1, marginTop: 10, fontSize: 'clamp(48px, 7vw, 96px)', lineHeight: 0.95, letterSpacing: '-0.04em' } as React.CSSProperties}>
          Fan poster
        </h1>
        <p className="rv" style={{ '--d': 2, margin: '20px 0 0', fontSize: 18, lineHeight: 1.55, maxWidth: 620, color: 'var(--muted)' } as React.CSSProperties}>
          Pick a template, add your photos and stickers, then draw, paint and write all over it. Download it and share it with your friends.
        </p>
      </section>
      <section className="wrap" style={{ paddingBottom: 96 }}>
        <PosterMaker />
      </section>
    </>
  );
}
