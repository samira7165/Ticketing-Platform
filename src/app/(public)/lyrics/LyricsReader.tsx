'use client';

import { useEffect, useRef, useState } from 'react';
import type { Song } from '@/lib/event';

export function LyricsReader({ songs }: { songs: Song[] }) {
  const [song, setSong] = useState(0);
  const [line, setLine] = useState(0);
  const [bn, setBn] = useState(true);
  const cur = songs[song];
  const lines = bn ? cur.bn : cur.ro;

  const lineEls = useRef<(HTMLParagraphElement | null)[]>([]);
  const [scrollSing, setScrollSing] = useState(false);

  // Start from the top whenever a new song is picked.
  useEffect(() => setLine(0), [song]);

  // Phones: karaoke by scrolling. Whichever line crosses the middle band of the screen is the one to sing.
  useEffect(() => {
    const mq = matchMedia('(max-width: 899px)');
    const sync = () => setScrollSing(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);
  useEffect(() => {
    if (!scrollSing) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setLine(Number((e.target as HTMLElement).dataset.i));
      },
      { rootMargin: '-46% 0px -46% 0px' },
    );
    lineEls.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, [scrollSing, song, bn, lines.length]);

  // Buttons on phones scroll the next line to the middle (the observer then lights it); elsewhere they just step.
  const go = (to: number) => {
    const n = Math.max(0, Math.min(to, lines.length - 1));
    const el = lineEls.current[n];
    if (scrollSing && el) el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    setLine(n);
  };

  return (
    <div className="wrap lyr">
      <nav aria-label="Songs" className="lyr-list">
        <p className="label">Set list · {songs.length} songs</p>
        <ol>
          {songs.map((s, i) => {
            const on = i === song;
            return (
              <li key={i}>
                <button onClick={() => setSong(i)} aria-current={on ? 'true' : undefined} className={`lyr-song${on ? ' is-on' : ''}`}>
                  <span className="mono lyr-song-n">{String(i + 1).padStart(2, '0')}</span>
                  <span className="lyr-song-t">
                    <span className="display">{s.title}</span>
                    <span className="lyr-song-band">{s.band}</span>
                  </span>
                  <span className="lyr-dot" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <section
        tabIndex={0}
        aria-label="Lyrics reader"
        className="lyr-sheet on-paper"
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); go(line + 1); }
          if (e.key === 'ArrowUp') { e.preventDefault(); go(line - 1); }
        }}>
        <div className="lyr-sheet-head">
          <div style={{ minWidth: 0 }}>
            <p className="label">{cur.band}</p>
            <h2 className="display lyr-title">{cur.title}</h2>
          </div>
          <div className="lyr-toggle" role="group" aria-label="Lyrics script">
            <button className="bn" aria-pressed={bn} onClick={() => setBn(true)}>বাংলা</button>
            <button aria-pressed={!bn} onClick={() => setBn(false)}>Romanised</button>
          </div>
        </div>

        {scrollSing && <p className="lyr-note">Scroll slowly. The line in the middle of your screen is the one to sing.</p>}
        <div className="lyric-lines" aria-live="polite">
          {lines.map((t, i) => (
            <p key={i} ref={(el) => { lineEls.current[i] = el; }} data-i={i} className={`${bn ? 'bn' : ''} lyric-line${i === line ? ' is-on' : i < line ? ' is-past' : ''}`} onClick={() => go(i)}>
              {t}
            </p>
          ))}
        </div>

        <div className="lyr-ctrl">
          <button className="btn btn-ghost" onClick={() => go(line - 1)}>Previous line</button>
          <button className="btn btn-sun" onClick={() => go(line + 1)}>Next line</button>
          <span className="mono lyr-pos">Line {line + 1} of {lines.length}<span className="lyr-keys"> · ↑ ↓ keys work too</span></span>
        </div>
        <p className="lyr-credit">Lyrics shown with permission of the artists. [Credit line]</p>
      </section>
    </div>
  );
}
