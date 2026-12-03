import Link from 'next/link';
import { GuessTheSong } from './GuessTheSong';

export const metadata = { title: 'Guess the Song — Cholo Bangladesh' };

export default function GuessTheSongPage() {
  return (
    <>
      <section className="wrap" style={{ paddingTop: 56, paddingBottom: 24, maxWidth: 960 }}>
        <Link href="/game" className="gts-back">&larr; All games</Link>
        <p className="eyebrow rv" style={{ color: '#1B6FD1', marginTop: 18 }}>Music game</p>
        <h1 className="display rv" style={{ '--d': 1, marginTop: 10, fontSize: 'clamp(44px, 7vw, 88px)', lineHeight: 0.95, letterSpacing: '-0.04em' } as React.CSSProperties}>
          Name that<br />tune.
        </h1>
      </section>
      <section className="wrap" style={{ paddingBottom: 96, maxWidth: 960 }}>
        <GuessTheSong />
      </section>
    </>
  );
}
