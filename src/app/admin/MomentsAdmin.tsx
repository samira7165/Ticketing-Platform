'use client';

// Admin → Fan moments: review photos and videos fans shared from past concerts before they go on the public wall.
import { useCallback, useEffect, useState } from 'react';
import { adminApi } from './adminFetch';

type Status = 'processing' | 'pending' | 'approved' | 'hidden' | 'failed';
type Filter = Status | 'all';
type AdminMoment = {
  id: string; gp: string; name: string; kind: 'photo' | 'video'; year: number; caption: string; status: Status; error?: string; createdAt: number;
  mediaUrl: string | null; thumbUrl: string | null;
};
type Data = { autoPublish: boolean; counts: Record<Status, number>; total: number; pageSize: number; moments: AdminMoment[] };

const BASE = process.env.NEXT_PUBLIC_API_BASE || '';
const hint: React.CSSProperties = { margin: 0, fontSize: 13, color: 'var(--muted)' };
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'pending', label: 'Waiting for review' },
  { id: 'approved', label: 'On the wall' },
  { id: 'hidden', label: 'Hidden' },
  { id: 'processing', label: 'Converting' },
  { id: 'failed', label: 'Failed' },
  { id: 'all', label: 'All' },
];
const STATUS_LABEL: Record<Status, { text: string; bg: string }> = {
  pending: { text: 'Waiting for review', bg: '#fff4cc' },
  approved: { text: 'On the wall', bg: '#dcf5e6' },
  hidden: { text: 'Hidden', bg: '#eceff3' },
  processing: { text: 'Converting video…', bg: '#e5efff' },
  failed: { text: 'Failed', bg: '#fde2e1' },
};
const fmt = (t: number) => new Date(t).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });

export function MomentsAdmin() {
  const [filter, setFilter] = useState<Filter>('pending');
  const [data, setData] = useState<Data | null>(null);
  const [extra, setExtra] = useState<AdminMoment[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setData(await adminApi<Data>(`/moments?status=${filter}`));
      setExtra([]);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, [filter]);
  useEffect(() => { void load(); }, [load]);

  // While videos are converting, check again every 10 seconds.
  useEffect(() => {
    if (!data?.counts.processing) return;
    const t = setInterval(() => void load(), 10_000);
    return () => clearInterval(t);
  }, [data?.counts.processing, load]);

  async function act(id: string, run: () => Promise<unknown>) {
    setBusy(id);
    try {
      await run();
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }
  const setStatus = (m: AdminMoment, status: 'approved' | 'hidden') => act(m.id, () => adminApi(`/moments/${m.id}`, { method: 'PATCH', body: { status } }));
  const remove = (m: AdminMoment) => { if (confirm('Delete this moment and its file? This cannot be undone.')) void act(m.id, () => adminApi(`/moments/${m.id}`, { method: 'DELETE' })); };
  const setAuto = (on: boolean) => act('auto', () => adminApi('/moments', { method: 'PATCH', body: { autoPublish: on } }));

  async function more() {
    if (!data) return;
    try {
      const next = await adminApi<Data>(`/moments?status=${filter}&offset=${data.moments.length + extra.length}`);
      setExtra((x) => [...x, ...next.moments]);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!data) return error ? <p className="error" role="alert">{error}</p> : <p style={hint}>Loading…</p>;
  const list = [...data.moments, ...extra];

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      <section className="card" style={{ padding: 20, display: 'grid', gap: 8 }}>
        <label style={{ display: 'flex', gap: 10, alignItems: 'center', fontWeight: 700 }}>
          <input type="checkbox" checked={data.autoPublish} disabled={busy === 'auto'} onChange={(e) => setAuto(e.target.checked)} />
          Publish new moments immediately, without review
        </label>
        <p style={hint}>
          {data.autoPublish
            ? 'New photos and videos go straight on the public wall. You can still hide or delete them here.'
            : 'New photos and videos wait here until you approve them. Fans see a “waiting for review” message.'}
          {' '}The fan’s GP number is only shown here, never on the website.
        </p>
      </section>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }} role="group" aria-label="Show">
        {FILTERS.map((f) => (
          <button key={f.id} className={filter === f.id ? 'btn btn-sun' : 'btn btn-ghost'} style={{ minHeight: 36 }} onClick={() => setFilter(f.id)}>
            {f.label}{f.id !== 'all' ? ` (${data.counts[f.id]})` : ''}
          </button>
        ))}
      </div>

      {error && <p className="error" role="alert">{error}</p>}
      {!list.length && <p style={hint}>Nothing here.</p>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 16 }}>
        {list.map((m) => (
          <article key={m.id} className="card" style={{ padding: 12, display: 'grid', gap: 8, alignContent: 'start' }}>
            {m.thumbUrl ? (
              <a href={`${BASE}${m.mediaUrl}`} target="_blank" rel="noreferrer" title="Open full size" style={{ position: 'relative', display: 'block' }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`${BASE}${m.thumbUrl}`} alt="" loading="lazy" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', display: 'block', borderRadius: 8, background: 'var(--sand)' }} />
                {m.kind === 'video' && <span style={{ position: 'absolute', top: 8, left: 8, background: 'rgba(0,0,0,.7)', color: '#fff', borderRadius: 999, padding: '2px 10px', fontSize: 12, fontWeight: 700 }}>▶ Video</span>}
              </a>
            ) : (
              <div style={{ aspectRatio: '1', display: 'grid', placeItems: 'center', borderRadius: 8, background: 'var(--sand)', fontSize: 13, textAlign: 'center', padding: 12 }}>
                {m.status === 'failed' ? m.error || 'Failed' : 'Converting video…'}
              </div>
            )}
            <span style={{ justifySelf: 'start', background: STATUS_LABEL[m.status].bg, borderRadius: 999, padding: '2px 10px', fontSize: 12, fontWeight: 700 }}>{STATUS_LABEL[m.status].text}</span>
            {m.caption && <strong style={{ fontSize: 14 }}>{m.caption}</strong>}
            <span style={hint}>{m.name} · GP {m.gp} · {m.year}</span>
            <span style={hint}>Shared {fmt(m.createdAt)}</span>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(m.status === 'pending' || m.status === 'hidden') && <button className="btn btn-sun" style={{ minHeight: 34 }} disabled={busy === m.id} onClick={() => setStatus(m, 'approved')}>Approve</button>}
              {(m.status === 'pending' || m.status === 'approved') && <button className="btn btn-ghost" style={{ minHeight: 34 }} disabled={busy === m.id} onClick={() => setStatus(m, 'hidden')}>Hide</button>}
              {m.mediaUrl && <a className="btn btn-ghost" style={{ minHeight: 34 }} href={`${BASE}${m.mediaUrl}?download=1`}>Download</a>}
              {m.status === 'approved' && <a className="btn btn-ghost" style={{ minHeight: 34 }} href={`/moments/${m.id}`} target="_blank" rel="noreferrer">View</a>}
              <button className="btn btn-ghost" style={{ minHeight: 34, color: '#b42318' }} disabled={busy === m.id} onClick={() => remove(m)}>Delete</button>
            </div>
          </article>
        ))}
      </div>
      {list.length < data.total && <button className="btn btn-ghost" style={{ justifySelf: 'start' }} onClick={more}>Show more</button>}
    </div>
  );
}
