import { withDatabase } from '@/lib/mysql';
import { getContent } from '@/lib/content';
import { LyricsReader } from './LyricsReader';

export const metadata = { title: 'Lyrics songbook — Cholo Bangladesh' };
export const dynamic = 'force-dynamic';

function renderLyricsPage() {
  const { songs } = getContent();
  return (
    <div className="stage lyr-page">
      <header className="wrap lyr-head">
        <p className="label">Songbook — Sing every word</p>
        <h1 className="display lyr-h1">{songs.length ? 'Learn the words before the lights go down.' : 'The lyrics are on their way.'}</h1>
        {!songs.length && <p className="lyr-intro">Check back closer to the concert to learn the words.</p>}
      </header>
      {songs.length > 0 && <LyricsReader songs={songs} />}
    </div>
  );
}

export default async function LyricsPage() {
  return withDatabase(renderLyricsPage);
}
