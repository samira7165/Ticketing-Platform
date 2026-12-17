import { GoingClip } from './GoingClip';

export const metadata = { title: "I'm going! Make your concert clip — Cholo Bangladesh" };

export default function GoingPage() {
  return (
    <>
      <section className="wrap page-head" data-progress="exit" data-ghost="চলো" style={{ paddingTop: 72, paddingBottom: 28 }}>
        <p className="eyebrow rv" style={{ color: '#1B6FD1' }}>Show your friends</p>
        <h1 className="display rv" style={{ '--d': 1, marginTop: 10, fontSize: 'clamp(48px, 7vw, 96px)', lineHeight: 0.95, letterSpacing: '-0.04em' } as React.CSSProperties}>
          I&apos;m<br />going!
        </h1>
        <p className="rv" style={{ '--d': 2, margin: '20px 0 0', fontSize: 18, lineHeight: 1.55, maxWidth: 600, color: 'var(--muted)' } as React.CSSProperties}>
          Take a selfie, pick a vibe, and our AI puts you at the concert in a short clip. Download it as a GIF or video and share it.
        </p>
      </section>
      <section className="wrap" style={{ paddingBottom: 96, maxWidth: 880 }}>
        <GoingClip />
      </section>
    </>
  );
}
