import { Leaderboard } from './Leaderboard';

export const metadata = { title: 'Game leaderboard — Cholo Bangladesh' };

export default function LeaderboardPage() {
  return (
    <>
      <section className="wrap page-head" data-progress="exit" data-ghost="চলো" style={{ paddingTop: 72, paddingBottom: 28, maxWidth: 880 }}>
        <p className="eyebrow rv" style={{ color: '#1B6FD1' }}>Finish the Line</p>
        <h1 className="display rv" style={{ '--d': 1, marginTop: 10, fontSize: 'clamp(48px, 7vw, 96px)', lineHeight: 0.95, letterSpacing: '-0.04em' } as React.CSSProperties}>
          Who knows<br />every word?
        </h1>
        <p className="rv" style={{ '--d': 2, margin: '20px 0 0', fontSize: 18, lineHeight: 1.55, maxWidth: 600, color: 'var(--muted)' } as React.CSSProperties}>
          The daily board resets at midnight in Dhaka. The all-time board adds up every day you play.
        </p>
      </section>
      <Leaderboard />
    </>
  );
}
