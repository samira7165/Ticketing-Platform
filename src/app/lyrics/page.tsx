import { SONGS } from '@/lib/event';
import { LyricsReader } from './LyricsReader';

export const metadata = { title: 'Lyrics songbook — Cholo Bangladesh' };

export default function LyricsPage() {
  return (
    <div style={{ background: 'var(--night)', color: 'var(--paper)', minHeight: 'calc(100vh - 72px)' }}>
      <LyricsReader songs={SONGS} />
    </div>
  );
}
