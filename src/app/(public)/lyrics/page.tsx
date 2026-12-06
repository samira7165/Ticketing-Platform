import { withDatabase } from '@/lib/mysql';
import { getContent } from '@/lib/content';
import { LyricsReader } from './LyricsReader';

export const metadata = { title: 'Lyrics songbook — Cholo Bangladesh' };
export const dynamic = 'force-dynamic';

function renderLyricsPage() {
  const { songs } = getContent();
  return (
    <div style={{ background: 'var(--night)', color: 'var(--paper)', minHeight: 'calc(100vh - 72px)' }}>
      {songs.length ? (
        <LyricsReader songs={songs} />
      ) : (
        <div className="wrap" style={{ paddingTop: 72, paddingBottom: 96 }}>
          <p className="eyebrow" style={{ color: 'var(--sun)' }}>Songbook</p>
          <h1 className="display" style={{ marginTop: 10, fontSize: 'clamp(40px, 6vw, 72px)' }}>The lyrics are on their way.</h1>
          <p style={{ margin: '16px 0 0', fontSize: 18, color: 'var(--muted-dark)', maxWidth: 560 }}>Check back closer to the concert to learn the words.</p>
        </div>
      )}
    </div>
  );
}

export default async function LyricsPage() {
  return withDatabase(renderLyricsPage);
}
