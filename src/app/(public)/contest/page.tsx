import { withDatabase } from '@/lib/mysql';
import { getContestConfig } from '@/lib/contest';
import { MusicContest } from './MusicContest';

export const metadata = { title: 'Music contest: make a song, win — Cholo Bangladesh' };
export const dynamic = 'force-dynamic';

function renderContestPage() {
  const c = getContestConfig();
  return (
    <>
      <section className="wrap page-head" data-progress="exit" data-ghost="চলো" style={{ paddingTop: 72, paddingBottom: 28 }}>
        <p className="eyebrow rv" style={{ color: '#1B6FD1' }}>Music contest · made with Suno</p>
        <h1 className="display rv" style={{ '--d': 1, marginTop: 10, fontSize: 'clamp(48px, 7vw, 96px)', lineHeight: 0.95, letterSpacing: '-0.04em' } as React.CSSProperties}>
          {c.title}
        </h1>
        {c.description && (
          <p className="rv" style={{ '--d': 2, margin: '20px 0 0', fontSize: 18, lineHeight: 1.55, maxWidth: 640, color: 'var(--muted)' } as React.CSSProperties}>{c.description}</p>
        )}
      </section>
      <section className="wrap" style={{ paddingBottom: 96, maxWidth: 880 }}>
        <MusicContest />
      </section>
    </>
  );
}

export default async function ContestPage() {
  return withDatabase(renderContestPage);
}
