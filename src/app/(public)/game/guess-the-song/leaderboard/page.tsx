import Link from 'next/link';
import { GuessLeaderboard } from './GuessLeaderboard';

export const metadata = { title: 'Guess the Song leaderboard — Cholo Bangladesh' };

export default function GuessLeaderboardPage() {
  return (
    <>
      <section className="wrap" style={{ paddingTop: 56, paddingBottom: 24, maxWidth: 960 }}>
        <Link href="/game/guess-the-song" className="gts-back">&larr; Guess the Song</Link>
        <p className="eyebrow rv" style={{ color: 'var(--muted-light)', marginTop: 18 }}>Guess the Song</p>
        <h1 className="display rv" style={{ '--d': 1, marginTop: 10, fontSize: 'clamp(44px, 7vw, 88px)', lineHeight: 0.95, letterSpacing: '-0.04em' } as React.CSSProperties}>
          Best ears<br />in the crowd.
        </h1>
      </section>
      <GuessLeaderboard />
    </>
  );
}
