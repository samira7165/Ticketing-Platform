import { MomentWall } from './MomentWall';

export const metadata = {
  title: 'Moments — Cholo Bangladesh',
  description: 'Photos and videos fans took at past Cholo Bangladesh concerts. Share yours.',
};

export default function MomentsPage() {
  return (
    <>
      <section className="wrap page-head" data-progress="exit" data-ghost="চলো" style={{ paddingTop: 72, paddingBottom: 24 }}>
        <p className="eyebrow rv" style={{ color: '#1B6FD1' }}>From the crowd</p>
        <h1 className="display rv" style={{ '--d': 1, marginTop: 10, fontSize: 'clamp(48px, 7vw, 96px)', lineHeight: 0.95, letterSpacing: '-0.04em' } as React.CSSProperties}>
          Moments
        </h1>
        <p className="rv" style={{ '--d': 2, margin: '20px 0 0', fontSize: 18, lineHeight: 1.55, maxWidth: 620, color: 'var(--muted)' } as React.CSSProperties}>
          Were you there? Share a photo or video from a past concert. We add the year sticker, put it on the wall, and you can share it anywhere.
        </p>
      </section>
      <section className="wrap" style={{ paddingBottom: 96 }}>
        <MomentWall />
      </section>
    </>
  );
}
