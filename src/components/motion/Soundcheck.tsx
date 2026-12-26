'use client';

// Soundcheck: a 15-second preview player for the hero. Files come from SOUNDCHECK in lib/event.ts.
// Never autoplays. A file that isn't there yet (the page checks public/ on the server) shows as
// "preview coming soon" with the play button disabled; so does one that fails to load.
// The disc spins and the EQ bars move only while audio plays (CSS: .soundcheck.is-playing).
import { useCallback, useEffect, useRef, useState } from 'react';
import type { SoundcheckTrack } from '@/lib/event';

const PREVIEW_SEC = 15;
type Avail = 'ready' | 'missing';
export type SoundcheckItem = SoundcheckTrack & { available: boolean };

export function Soundcheck({ tracks }: { tracks: SoundcheckItem[] }) {
  const [i, setI] = useState(0);
  const [avail, setAvail] = useState<Record<string, Avail>>({});
  const [playing, setPlaying] = useState(false);
  const audio = useRef<HTMLAudioElement | null>(null);
  const track = tracks[i];
  const state: Avail = !track ? 'missing' : avail[track.src] ?? (track.available ? 'ready' : 'missing');

  const stop = useCallback(() => {
    const a = audio.current;
    if (a) { a.pause(); a.currentTime = 0; }
    setPlaying(false);
  }, []);

  useEffect(() => () => { audio.current?.pause(); audio.current = null; }, []);

  async function toggle() {
    if (!track || state !== 'ready') return;
    if (playing) return stop();
    let a = audio.current;
    if (!a || !a.src.endsWith(track.src)) {
      a?.pause();
      a = new Audio(track.src);
      a.preload = 'auto';
      a.addEventListener('timeupdate', () => { if (a!.currentTime >= PREVIEW_SEC) stop(); });
      a.addEventListener('ended', stop);
      a.addEventListener('error', () => { setAvail((s) => ({ ...s, [track.src]: 'missing' })); stop(); });
      audio.current = a;
    }
    try {
      await a.play();
      setPlaying(true);
    } catch {
      setPlaying(false);
    }
  }

  function next() {
    stop();
    audio.current = null;
    setI((n) => (n + 1) % Math.max(tracks.length, 1));
  }

  if (!track) return null;
  const missing = state === 'missing';
  return (
    <div className={`soundcheck${playing ? ' is-playing' : ''}`} role="group" aria-label="Soundcheck preview player">
      <span className="sc-disc" aria-hidden="true" />
      <span className="sc-meta">
        <span className="label">Soundcheck · 15 s preview</span>
        <span className={`sc-track${missing ? ' is-missing' : ''}`}>
          {track.band} — {missing ? 'preview coming soon' : track.song}
        </span>
      </span>
      <span className="sc-eq" aria-hidden="true"><i /><i /><i /></span>
      <button type="button" className="sc-play" onClick={toggle} disabled={state !== 'ready'}
        aria-label={missing ? 'Preview not available yet' : playing ? `Pause ${track.band}` : `Play 15 seconds of ${track.band}`}>
        {playing ? (
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="2" width="3.5" height="12" rx="1" fill="currentColor" /><rect x="9.5" y="2" width="3.5" height="12" rx="1" fill="currentColor" /></svg>
        ) : (
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11a.8.8 0 0 0 1.2.7l8.6-5.5a.8.8 0 0 0 0-1.4L5.2 1.8A.8.8 0 0 0 4 2.5Z" fill="currentColor" /></svg>
        )}
      </button>
      {tracks.length > 1 && <button type="button" className="sc-next" onClick={next}>Next band</button>}
      <span className="sr-only" aria-live="polite">{playing ? `Playing ${track.band}` : ''}</span>
    </div>
  );
}
