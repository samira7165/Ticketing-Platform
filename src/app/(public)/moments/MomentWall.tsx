'use client';

// The public wall of approved moments, newest first, plus the upload card.
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import s from './moments.module.css';
import { MomentUpload } from './MomentUpload';

export type PublicMoment = { id: string; kind: 'photo' | 'video'; year: number; caption: string; name: string; createdAt: number; mediaUrl: string; thumbUrl: string };
type Page = { total: number; pageSize: number; moments: PublicMoment[] };
const API = `${process.env.NEXT_PUBLIC_API_BASE || ''}/api/moments`;

export function MomentWall() {
  const [items, setItems] = useState<PublicMoment[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [year, setYear] = useState<number | 'all'>('all');

  const load = useCallback(async (offset: number) => {
    setLoading(true);
    try {
      const r: Page = await fetch(`${API}?offset=${offset}`, { cache: 'no-store' }).then((res) => res.json());
      setItems((prev) => (offset ? [...prev, ...r.moments] : r.moments));
      setTotal(r.total);
      setError('');
    } catch {
      setError('Could not load moments. Refresh to try again.');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(0); }, [load]);

  const years = [...new Set(items.map((m) => m.year))].sort((a, b) => b - a);
  const shown = year === 'all' ? items : items.filter((m) => m.year === year);

  return (
    <div className={s.page}>
      <MomentUpload onUploaded={() => load(0)} />

      <section aria-labelledby="wall-title" className={s.wallSection}>
        <div className={s.wallHead}>
          <h2 id="wall-title" className="display" style={{ fontSize: 'clamp(28px, 4vw, 44px)' }}>The wall</h2>
          {years.length > 1 && (
            <div className={s.years} role="group" aria-label="Filter by year">
              <button type="button" className={s.yearChip} aria-pressed={year === 'all'} onClick={() => setYear('all')}>All</button>
              {years.map((y) => <button key={y} type="button" className={s.yearChip} aria-pressed={year === y} onClick={() => setYear(y)}>{y}</button>)}
            </div>
          )}
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        {!loading && !items.length && !error && <p className={s.muted}>No moments yet. Be the first to share one!</p>}
        <div className={s.wall}>
          {shown.map((m) => (
            <Link key={m.id} href={`/moments/${m.id}`} className={s.tile}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={m.thumbUrl} alt={m.caption || `${m.name}'s moment from ${m.year}`} loading="lazy" />
              {m.kind === 'video' && <span className={s.play} aria-label="Video">▶</span>}
              <span className={s.tileText}>
                {m.caption && <span className={s.tileCaption}>{m.caption}</span>}
                <span className={s.tileMeta}>{m.name} · {m.year}</span>
              </span>
            </Link>
          ))}
        </div>
        {items.length < total && (
          <button type="button" className="btn btn-ghost" style={{ justifySelf: 'center' }} disabled={loading} onClick={() => load(items.length)}>
            {loading ? 'Loading…' : 'Show more'}
          </button>
        )}
      </section>
    </div>
  );
}
