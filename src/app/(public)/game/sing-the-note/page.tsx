import { SingTheNote } from './SingTheNote';

export const metadata = { title: 'Sing the Note: a sargam voice game — Cholo Bangladesh' };

export default function SingTheNotePage() {
  return (
    <>
      <section className="wrap" style={{ paddingTop: 72, paddingBottom: 28 }}>
        <p className="eyebrow rv" style={{ color: '#1B6FD1' }}>Voice game · use your microphone</p>
        <h1 className="display rv" style={{ '--d': 1, marginTop: 10, fontSize: 'clamp(48px, 7vw, 96px)', lineHeight: 0.95, letterSpacing: '-0.04em' } as React.CSSProperties}>
          Sing<br />the note.
        </h1>
        <p className="rv" style={{ '--d': 2, margin: '20px 0 0', fontSize: 18, lineHeight: 1.55, maxWidth: 600, color: 'var(--muted)' } as React.CSSProperties}>
          Sa, Re, Ga, Ma… sing the note on each wall and your voice lifts the ball through the gap. The higher you sing, the higher it goes.
        </p>
      </section>
      <section className="wrap" style={{ paddingBottom: 96, maxWidth: 980 }}>
        <SingTheNote />
      </section>
    </>
  );
}
