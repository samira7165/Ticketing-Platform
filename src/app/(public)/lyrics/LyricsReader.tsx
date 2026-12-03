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
    <div className="wrap" style={{ paddingTop: 40, paddingBottom: 96, display: 'flex', flexWrap: 'wrap', gap: 28, alignItems: 'flex-start' }}>
      <nav aria-label="Songs" style={{ flex: '1 1 300px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <p className="eyebrow" style={{ color: 'var(--sun)', marginBottom: 8 }}>Set list · {songs.length} songs</p>
        {songs.map((s, i) => {
          const on = i === song;
          return (
            <button key={i} onClick={() => setSong(i)} aria-current={on ? 'true' : undefined}
              style={{ textAlign: 'left', minHeight: 64, padding: '12px 16px', borderRadius: 16, border: `2px solid ${on ? 'var(--sun)' : '#3A3E8C'}`, background: on ? 'var(--sun)' : 'transparent', color: on ? 'var(--ink)' : 'var(--paper)', display: 'flex', gap: 14, alignItems: 'center' }}>
              <span className="display" style={{ fontSize: 22, width: 28 }}>{i + 1}</span>
              <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span style={{ fontWeight: 700, fontSize: 16 }}>{s.title}</span>
                <span style={{ fontSize: 13, opacity: 0.85 }}>{s.band} · Night {s.night}</span>
              </span>
            </button>
          );
        })}
      </nav>

      <section
        tabIndex={0}
        aria-label="Lyrics reader"
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); go(line + 1); }
          if (e.key === 'ArrowUp') { e.preventDefault(); go(line - 1); }
        }}
        style={{ flex: '999 1 520px', minWidth: 0, background: 'var(--paper)', color: 'var(--ink)', borderRadius: 28, padding: 'clamp(24px, 4vw, 40px)' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 16, alignItems: 'flex-start' }}>
          <div>
            <p className="eyebrow" style={{ color: 'var(--indigo)' }}>{cur.band} · Night {cur.night}</p>
            <h1 className="display" style={{ marginTop: 8, fontSize: 'clamp(36px, 5vw, 56px)' }}>{cur.title}</h1>
          </div>
          <div style={{ display: 'flex', gap: 6, background: 'var(--sand)', borderRadius: 999, padding: 4 }}>
            <button className="bn" aria-pressed={bn} onClick={() => setBn(true)} style={{ minHeight: 40, padding: '0 16px', borderRadius: 999, border: 0, background: bn ? 'var(--ink)' : 'transparent', color: bn ? 'var(--paper)' : 'var(--ink)', fontWeight: 700, fontSize: 15 }}>বাংলা</button>
            <button aria-pressed={!bn} onClick={() => setBn(false)} style={{ minHeight: 40, padding: '0 16px', borderRadius: 999, border: 0, background: !bn ? 'var(--ink)' : 'transparent', color: !bn ? 'var(--paper)' : 'var(--ink)', fontWeight: 600, fontSize: 14 }}>Romanised</button>
          </div>
        </div>

        {scrollSing && <p style={{ margin: '20px 0 0', fontSize: 14, color: 'var(--muted-2)' }}>Scroll slowly. The line in the middle of your screen is the one to sing.</p>}
        <div className="lyric-lines" style={{ marginTop: 24, display: 'flex', flexDirection: 'column', gap: 6 }} aria-live="polite">
          {lines.map((t, i) => (
            <p key={i} ref={(el) => { lineEls.current[i] = el; }} data-i={i} className={`${bn ? 'bn' : 'display'} lyric-line${i === line ? ' is-on' : i < line ? ' is-past' : ''}`} onClick={() => go(i)}>
              {t}
            </p>
          ))}
        </div>

        <div style={{ marginTop: 32, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          <button className="btn btn-ghost" onClick={() => go(line - 1)} style={{ fontWeight: 600, fontSize: 15 }}>Previous line</button>
          <button className="btn btn-sun" onClick={() => go(line + 1)} style={{ fontSize: 15 }}>Sing next line</button>
          <span style={{ fontSize: 14, color: 'var(--muted-2)', marginLeft: 8 }}>Line {line + 1} of {lines.length} · ↑ ↓ keys work too</span>
        </div>
        <p style={{ margin: '28px 0 0', fontSize: 13, color: 'var(--muted-2)' }}>Lyrics shown with permission of the artists. [Credit line]</p>
      </section>
    </div>
  );
}
