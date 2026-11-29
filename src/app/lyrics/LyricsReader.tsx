'use client';

import { useEffect, useState } from 'react';
import type { Song } from '@/lib/event';

export function LyricsReader({ songs }: { songs: Song[] }) {
  const [song, setSong] = useState(0);
  const [line, setLine] = useState(0);
  const [bn, setBn] = useState(true);
  const cur = songs[song];
  const lines = bn ? cur.bn : cur.ro;

  // Start from the top whenever a new song is picked.
  useEffect(() => setLine(0), [song]);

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
          if (e.key === 'ArrowDown') { e.preventDefault(); setLine((l) => Math.min(l + 1, lines.length - 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setLine((l) => Math.max(l - 1, 0)); }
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

        <div style={{ marginTop: 32, display: 'flex', flexDirection: 'column', gap: 6 }} aria-live="polite">
          {lines.map((t, i) => (
            <p key={i} className={bn ? 'bn' : 'display'} onClick={() => setLine(i)}
              style={{ margin: 0, padding: '8px 14px', borderRadius: 12, fontWeight: 700, fontSize: i === line ? 34 : 26, lineHeight: 1.35, letterSpacing: 0, cursor: 'pointer', transition: 'all .2s ease', background: i === line ? 'var(--ink)' : 'transparent', color: i === line ? 'var(--sun)' : i < line ? '#6A707A' : 'var(--ink)' }}>
              {t}
            </p>
          ))}
        </div>

        <div style={{ marginTop: 32, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          <button className="btn btn-ghost" onClick={() => setLine((l) => Math.max(l - 1, 0))} style={{ fontWeight: 600, fontSize: 15 }}>Previous line</button>
          <button className="btn btn-sun" onClick={() => setLine((l) => Math.min(l + 1, lines.length - 1))} style={{ fontSize: 15 }}>Sing next line</button>
          <span style={{ fontSize: 14, color: 'var(--muted-2)', marginLeft: 8 }}>Line {line + 1} of {lines.length} · ↑ ↓ keys work too</span>
        </div>
        <p style={{ margin: '28px 0 0', fontSize: 13, color: 'var(--muted-2)' }}>Lyrics shown with permission of the artists. [Credit line]</p>
      </section>
    </div>
  );
}
