import Link from 'next/link';
import { GAMES } from '@/lib/games/registry';
import { MusicArt } from '@/components/MusicArt';

export const metadata = { title: 'Music games — Cholo Bangladesh' };

// Games hub: one card per live game from lib/games/registry.ts. Games marked 'soon' stay off the page.
export default function GamesHub() {
  return (
    <>
      <section className="wrap page-head" style={{ paddingTop: 72, paddingBottom: 28 }}>
        <h1 className="display rv" style={{ '--d': 1, marginTop: 10, fontSize: 'clamp(48px, 7vw, 96px)', lineHeight: 0.95, letterSpacing: '-0.04em' } as React.CSSProperties}>
          Music<br />games.
        </h1>
        <p className="rv" style={{ '--d': 2, margin: '20px 0 0', fontSize: 18, lineHeight: 1.55, maxWidth: 600, color: 'var(--muted)' } as React.CSSProperties}>
          Quick games built on the songs of the line-up. Play, climb the leaderboard, and earn merch.
        </p>
      </section>
      <section className="wrap games-grid" style={{ paddingBottom: 96 }}>
        {GAMES.filter((g) => g.status === 'live').map((g, i) => (
          <article key={g.id} className="game-card rv" style={{ '--d': i, background: g.bg, color: g.fg } as React.CSSProperties}>
            <div className="game-card-art" aria-hidden="true">
              <MusicArt variant={g.id} accent={g.accent} />
              {g.badge && <span className="game-card-badge" style={{ background: g.accent, color: g.accent === 'var(--ink)' ? 'var(--paper)' : 'var(--ink)' }}>{g.badge}</span>}
            </div>
            <div style={{ display: 'grid', gap: 10, padding: '22px 24px 24px' }}>
              <h2 className="display" style={{ fontSize: 34 }}>{g.title}</h2>
              <p style={{ margin: 0, lineHeight: 1.5, opacity: 0.85 }}>{g.tagline}</p>
              {g.status === 'live' ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 8 }}>
                  <Link className="btn btn-sun" href={g.href}>Play now</Link>
                  {g.leaderboardHref && <Link className="btn" href={g.leaderboardHref} style={{ border: `2px solid ${g.fg}`, color: g.fg }}>Leaderboard</Link>}
                </div>
              ) : (
                <p style={{ margin: '8px 0 0', fontWeight: 700 }}>Coming soon</p>
              )}
            </div>
          </article>
        ))}
      </section>
    </>
  );
}
