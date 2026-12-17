'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GENRES, LIBRARY_GAMES, type AdminSong } from '@/lib/music/types';
import { adminApi, adminUpload, fmtBytes, fmtSec } from './adminFetch';

type ListRes = { songs: AdminSong[]; total: number; ffmpeg: boolean; queue: { waiting: number; running: boolean }; renditionSeconds: number[]; maxUploadMb: number };
// One concert day. Night tags and filters only appear when there is more than one night.
const NIGHTS = [1];
const MULTI_NIGHT = NIGHTS.length > 1;
const hint: React.CSSProperties = { margin: 0, fontSize: 13, color: 'var(--muted)' };
const head: React.CSSProperties = { padding: '20px 20px 16px', display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between', borderBottom: '2px solid var(--ink)' };

const STATUS: Record<string, { bg: string; label: string }> = {
  processing: { bg: 'var(--gp)', label: 'Processing' },
  ready: { bg: 'var(--sun)', label: 'Needs approval' },
  approved: { bg: 'var(--go)', label: 'Approved' },
  failed: { bg: '#FF9C8F', label: 'Failed' },
};
const Chip = ({ bg, children }: { bg: string; children: React.ReactNode }) => (
  <span style={{ display: 'inline-block', background: bg, border: '2px solid var(--ink)', borderRadius: 999, padding: '2px 10px', fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap' }}>{children}</span>
);

function songState(song: AdminSong) {
  if (song.status === 'failed') return { label: 'Processing failed', bg: STATUS.failed.bg };
  if (song.status === 'processing') return { label: 'Processing audio', bg: STATUS.processing.bg };
  if (Object.values(song.eligibleFor).some(Boolean)) return { label: 'Available in games', bg: STATUS.approved.bg };
  if (!song.rightsConfirmed) return { label: 'Confirm usage rights', bg: STATUS.ready.bg };
  if (song.games.length === 0) return { label: 'Choose a game', bg: STATUS.ready.bg };
  if (song.clips.some((clip) => clip.status === 'approved')) return { label: 'Ready to enable', bg: STATUS.ready.bg };
  if (song.clips.some((clip) => clip.status === 'ready')) return { label: 'Review clip', bg: STATUS.ready.bg };
  if (song.clips.some((clip) => clip.status === 'processing')) return { label: 'Generating clip', bg: STATUS.processing.bg };
  return { label: 'Add or repair a clip', bg: STATUS.ready.bg };
}

/** Admin → Music library: upload songs once, cut and approve gameplay clips, reuse them in every music game. */
export function MusicLibrary() {
  const [data, setData] = useState<ListRes | null>(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [genre, setGenre] = useState('');
  const [night, setNight] = useState('');
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState<AdminSong | null>(null);
  const [showUpload, setShowUpload] = useState(false);
  const editor = useRef<HTMLDivElement>(null);

  const query = useMemo(() => new URLSearchParams({ q, genre, night, status }).toString(), [q, genre, night, status]);
  const load = useCallback(async () => {
    try {
      setData(await adminApi<ListRes>(`/music?${query}`));
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, [query]);

  const busy = !!data && (data.queue.running || data.queue.waiting > 0 || data.songs.some((s) => s.status === 'processing' || s.clips.some((c) => c.status === 'processing')));
  useEffect(() => {
    load();
    const t = setInterval(load, busy ? 2500 : 20_000);
    return () => clearInterval(t);
  }, [load, busy]);

  const song = data?.songs.find((s) => s.id === selected?.id) ?? selected;
  const openSongId = song?.id;
  useEffect(() => {
    if (openSongId) {
      editor.current?.focus({ preventScroll: true });
      editor.current?.scrollIntoView({ block: 'start' });
    }
  }, [openSongId]);
  const replace = (s: AdminSong) => {
    setSelected((current) => current?.id === s.id ? s : current);
    setData((d) => (d ? { ...d, songs: d.songs.map((x) => (x.id === s.id ? s : x)) } : d));
  };

  return (
    <div style={{ display: 'grid', gap: 24 }}>
      {data && !data.ffmpeg && (
        <p role="alert" style={{ margin: 0, padding: '14px 16px', borderRadius: 14, background: '#FFE1DC', border: '2px solid #b42318', fontWeight: 600 }}>
          FFmpeg isn&apos;t installed on the server, so uploads can&apos;t be processed and no clips can be made. See README → FFmpeg, then reload this page.
        </p>
      )}

      <section className="card" style={{ overflow: 'hidden' }}>
        <div style={head}>
          <div>
            <h2 className="display" style={{ fontSize: 26 }}>Songs</h2>
            <p style={{ ...hint, marginTop: 4 }}>
              Upload a song, review its clip, then enable it for games. {data ? `${data.total} songs in the library.` : ''}
              {busy && <strong style={{ color: '#1B6FD1' }}> Processing in the background…</strong>}
            </p>
          </div>
          <button className="btn btn-sun" onClick={() => setShowUpload((v) => !v)} style={{ minHeight: 44 }}>{showUpload ? 'Close upload' : 'Upload a song'}</button>
        </div>

        {showUpload && data && <UploadForm maxMb={data.maxUploadMb} onDone={(s) => {
          setShowUpload(false);
          setSelected(s);
          setQ('');
          setGenre('');
          setNight('');
          setStatus('');
          setData((current) => current && { ...current, total: current.total + 1, songs: [s, ...current.songs.filter((item) => item.id !== s.id)] });
        }} />}

        <div style={{ padding: '14px 20px', display: 'flex', flexWrap: 'wrap', gap: 10, borderBottom: '1px solid var(--sand)' }}>
          <input className="input" type="search" placeholder="Search title, artist, album" aria-label="Search songs" value={q} onChange={(e) => setQ(e.target.value)} style={{ height: 44, width: 240 }} />
          <select className="input" aria-label="Genre" value={genre} onChange={(e) => setGenre(e.target.value)} style={{ height: 44, width: 'auto' }}>
            <option value="">All genres</option>{GENRES.map((g) => <option key={g}>{g}</option>)}
          </select>
          {MULTI_NIGHT && <select className="input" aria-label="Night" value={night} onChange={(e) => setNight(e.target.value)} style={{ height: 44, width: 'auto' }}>
            <option value="">All nights</option>{NIGHTS.map((n) => <option key={n} value={n}>Night {n}</option>)}
          </select>}
          <select className="input" aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} style={{ height: 44, width: 'auto' }}>
            <option value="">Any status</option>
            <option value="enabled">Enabled</option><option value="disabled">Disabled</option>
            <option value="needs-approval">Clip needs approval</option><option value="no-rights">Rights not confirmed</option>
            <option value="processing">Processing</option><option value="failed">Failed</option>
          </select>
        </div>
        {error && <p className="error" role="alert" style={{ padding: '12px 20px 0' }}>{error}</p>}

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
            <thead>
              <tr style={{ background: 'var(--paper)', textAlign: 'left' }}>
                {['Song', ...(MULTI_NIGHT ? ['Nights'] : []), 'Game availability', ''].map((h) => <th key={h} style={{ padding: '12px 14px', fontWeight: 700, whiteSpace: 'nowrap' }}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {data?.songs.map((s) => {
                const approved = s.clips.filter((c) => c.status === 'approved').length;
                const waiting = s.clips.filter((c) => c.status === 'ready').length;
                const state = songState(s);
                return (
                  <tr key={s.id} style={{ borderTop: '1px solid var(--sand)', background: s.id === selected?.id ? 'rgba(25,170,248,.08)' : undefined }}>
                    <td style={{ padding: '10px 14px' }}>
                      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                        {s.artworkUrl ? <img src={s.artworkUrl} alt="" width={40} height={40} style={{ borderRadius: 8, objectFit: 'cover', border: '1px solid var(--sand)' }} /> : <span aria-hidden="true" style={{ width: 40, height: 40, borderRadius: 8, background: 'var(--ink)', flex: '0 0 auto' }} />}
                        <span><strong>{s.title}</strong><br /><span style={{ color: 'var(--muted)' }}>{s.artist}{s.album ? ` · ${s.album}` : ''}</span></span>
                      </div>
                    </td>
                    {MULTI_NIGHT && <td style={{ padding: '10px 14px' }}>{s.nights.length ? s.nights.map((n) => `N${n}`).join(', ') : 'Any'}</td>}
                    <td style={{ padding: '10px 14px' }}>
                      <Chip bg={state.bg}>{state.label}</Chip>
                      {waiting > 0 && <div style={hint}>{waiting} to review{approved > 0 ? ` · ${approved} approved` : ''}</div>}
                    </td>
                    <td style={{ padding: '10px 14px', textAlign: 'right' }}>
                      <button className="btn btn-ghost" onClick={() => setSelected(s.id === selected?.id ? null : s)} style={{ minHeight: 40, padding: '0 14px', fontSize: 13 }} aria-expanded={s.id === selected?.id}>
                        {s.id === selected?.id ? 'Close' : 'Manage'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {data && data.songs.length === 0 && (
            <p style={{ padding: 32, margin: 0, textAlign: 'center', color: 'var(--muted)' }}>{data.total ? 'No songs match.' : 'No songs yet. Upload the first one to get the games going.'}</p>
          )}
        </div>
      </section>

      {song && <div ref={editor} tabIndex={-1} style={{ scrollMarginTop: 90 }}>
        <SongEditor key={song.id} song={song} renditions={data!.renditionSeconds} onChange={replace} onClose={() => setSelected(null)} onDeleted={() => { setSelected(null); load(); }} />
      </div>}
    </div>
  );
}

// ───────── upload ─────────

function UploadForm({ maxMb, onDone }: { maxMb: number; onDone: (s: AdminSong) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [genre, setGenre] = useState<string>('Band');
  const [album, setAlbum] = useState('');
  const [nights, setNights] = useState<number[]>([]);
  const [games, setGames] = useState<string[]>(LIBRARY_GAMES.map((g) => g.id));
  const [popular, setPopular] = useState(false);
  const [rights, setRights] = useState(false);
  const [rightsNote, setRightsNote] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');

  function pick(f: File | null) {
    setError('');
    setFile(f);
    if (f && !title) setTitle(f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim());
    if (f && f.size > maxMb * 1024 * 1024) setError(`That file is ${fmtBytes(f.size)}. The limit is ${maxMb} MB.`);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!file) return setError('Choose an audio file.');
    if (!title.trim() || !artist.trim()) return setError('Enter the song title and artist.');
    const form = new FormData();
    form.set('file', file);
    Object.entries({ title, artist, genre, album, rightsNote }).forEach(([k, v]) => form.set(k, v));
    form.set('nights', nights.join(','));
    form.set('games', games.join(','));
    form.set('popular', String(popular));
    form.set('rightsConfirmed', String(rights));
    setProgress(0);
    try {
      const r = await adminUpload<{ song: AdminSong }>('/music', form, setProgress);
      onDone(r.song);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setProgress(null);
    }
  }

  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  return (
    <form onSubmit={submit} style={{ padding: 20, display: 'grid', gap: 14, borderBottom: '2px solid var(--ink)', background: 'var(--paper)' }}>
      <label className="field">Audio file (MP3, WAV, OGG, FLAC, M4A, AAC · up to {maxMb} MB)
        <input className="input" type="file" accept=".mp3,.wav,.ogg,.oga,.flac,.m4a,.aac,audio/*" onChange={(e) => pick(e.target.files?.[0] ?? null)} style={{ height: 'auto', padding: 10 }} />
      </label>
      {file && <p style={hint}>{file.name} · {fmtBytes(file.size)}</p>}
      <div className="grid-auto" style={{ gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
        <label className="field">Song title<input className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} style={{ height: 44 }} /></label>
        <label className="field">Artist or band<input className="input" value={artist} onChange={(e) => setArtist(e.target.value)} maxLength={100} style={{ height: 44 }} /></label>
        <label className="field">Genre
          <select className="input" value={genre} onChange={(e) => setGenre(e.target.value)} style={{ height: 44 }}>{GENRES.map((g) => <option key={g}>{g}</option>)}</select>
        </label>
        <label className="field">Album <span style={{ fontWeight: 400, color: 'var(--muted-2)' }}>(optional)</span><input className="input" value={album} onChange={(e) => setAlbum(e.target.value)} maxLength={120} style={{ height: 44 }} /></label>
      </div>
      {MULTI_NIGHT && <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center' }}>
        <legend style={{ fontSize: 14, fontWeight: 600, marginBottom: 6 }}>Concert nights <span style={{ fontWeight: 400, color: 'var(--muted-2)' }}>(none = not tied to a night)</span></legend>
        {NIGHTS.map((n) => <label key={n} style={{ display: 'flex', gap: 6, alignItems: 'center', minHeight: 32 }}><input type="checkbox" checked={nights.includes(n)} onChange={() => setNights(toggle(nights, n))} /> Night {n}</label>)}
      </fieldset>}
      <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center' }}>
        <legend style={{ fontSize: 14, fontWeight: 600, marginBottom: 6 }}>Use in games</legend>
        {LIBRARY_GAMES.map((g) => <label key={g.id} style={{ display: 'flex', gap: 6, alignItems: 'center', minHeight: 32 }}><input type="checkbox" checked={games.includes(g.id)} onChange={() => setGames(toggle(games, g.id))} /> {g.label}</label>)}
        <label style={{ display: 'flex', gap: 6, alignItems: 'center', minHeight: 32 }}><input type="checkbox" checked={popular} onChange={(e) => setPopular(e.target.checked)} /> Popular song (used more on Easy)</label>
      </fieldset>
      <div style={{ padding: 14, borderRadius: 14, border: '2px solid var(--ink)', background: '#fff', display: 'grid', gap: 10 }}>
        <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontWeight: 600 }}>
          <input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} style={{ marginTop: 4 }} />
          I confirm we have the rights (licence or written permission from the artist or label) to use this recording in games.
        </label>
        <label className="field">Rights note <span style={{ fontWeight: 400, color: 'var(--muted-2)' }}>(optional: licence reference, who approved)</span>
          <input className="input" value={rightsNote} onChange={(e) => setRightsNote(e.target.value)} maxLength={300} style={{ height: 44 }} />
        </label>
        <p style={hint}>Without this, the song can be stored and prepared but never played in a game.</p>
      </div>
      {progress !== null && (
        <div role="progressbar" aria-label="Upload progress" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}
          style={{ height: 10, borderRadius: 999, background: 'var(--sand)', overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${progress * 100}%`, background: 'var(--gp)', transition: 'width .2s' }} />
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <button className="btn btn-sun" type="submit" disabled={progress !== null}>{progress !== null ? `Uploading ${Math.round(progress * 100)}%…` : 'Upload and process'}</button>
        <span style={hint}>After upload, FFmpeg reads the song and suggests a 5-second clip for you to review.</span>
      </div>
    </form>
  );
}

// ───────── song editor ─────────

function SongEditor({ song: s, renditions, onChange, onClose, onDeleted }: { song: AdminSong; renditions: number[]; onChange: (s: AdminSong) => void; onClose: () => void; onDeleted: () => void }) {
  const [form, setForm] = useState({ title: s.title, artist: s.artist, genre: s.genre, album: s.album, rightsNote: s.rightsNote });
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [start, setStart] = useState(s.clips[0]?.startSec ?? 0);
  const [len, setLen] = useState(5);
  const [pos, setPos] = useState(0);
  const player = useRef<HTMLAudioElement>(null);
  const duration = s.meta?.durationSec ?? 0;
  const state = songState(s);
  const canEnable = s.status === 'ready' && s.rightsConfirmed && s.games.length > 0 && s.clips.some((clip) => clip.status === 'approved');

  async function run(fn: () => Promise<{ song?: AdminSong }>, ok = '') {
    setError('');
    setMsg('');
    try {
      const r = await fn();
      if (r.song) onChange(r.song);
      if (ok) setMsg(ok);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const patch = (body: Record<string, unknown>, ok = 'Saved.') => run(() => adminApi(`/music/${s.id}`, { method: 'PATCH', body }), ok);
  const clipAction = (clipId: string, body: Record<string, unknown>, ok = '') => run(() => adminApi(`/music/${s.id}/clips/${clipId}`, { method: 'PATCH', body }), ok);

  function seek(sec: number) {
    const v = Math.max(0, Math.min(duration - len, Math.round(sec * 10) / 10));
    setStart(v);
    if (player.current) player.current.currentTime = v;
  }

  async function uploadArt(f: File | undefined) {
    if (!f) return;
    const form = new FormData();
    form.set('file', f);
    await run(() => adminApi(`/music/${s.id}/artwork`, { form }), 'Artwork saved.');
  }

  const dirty = form.title !== s.title || form.artist !== s.artist || form.genre !== s.genre || form.album !== s.album || form.rightsNote !== s.rightsNote;
  const toggle = (list: (string | number)[], v: string | number) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  return (
    <section className="card" style={{ overflow: 'hidden' }} aria-label={`Manage ${s.title}`}>
      <div style={head}>
        <div>
          <h2 className="display" style={{ fontSize: 26 }}>{s.title}</h2>
          <div style={{ marginTop: 6 }}><Chip bg={state.bg}>{state.label}</Chip></div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className={`btn ${s.enabled ? 'btn-ghost' : 'btn-sun'}`} disabled={!s.enabled && !canEnable} onClick={() => patch({ enabled: !s.enabled }, s.enabled ? 'Song disabled.' : 'Song enabled for games.')} style={{ minHeight: 44 }}>
            {s.enabled ? 'Disable song' : 'Enable for games'}
          </button>
          <button className="btn btn-ghost" onClick={onClose} style={{ minHeight: 44 }}>Close editor</button>
        </div>
      </div>

      <div style={{ padding: 20, display: 'grid', gap: 20 }}>
        {s.status === 'processing' && <p role="status" style={{ margin: 0, fontWeight: 600, color: '#1B6FD1' }}>Reading the file and drawing the waveform…</p>}
        {s.status === 'failed' && (
          <div role="alert" style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', padding: 12, borderRadius: 12, background: '#FFE1DC' }}>
            <span style={{ flex: '1 1 260px', fontWeight: 600 }}>Processing failed: {s.error}</span>
            <button className="btn btn-ghost" onClick={() => run(() => adminApi(`/music/${s.id}/retry`, { body: {} }), 'Trying again…')} style={{ minHeight: 40 }}>Try again</button>
          </div>
        )}
        {!s.enabled && <p style={hint}>Confirm usage rights, select a game, and approve a clip to enable this song.</p>}
        {(msg || error) && <p role={error ? 'alert' : 'status'} className={error ? 'error' : undefined} style={error ? undefined : { margin: 0, fontWeight: 600, color: '#1F7A45' }}>{error || msg}</p>}

        <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          <legend style={{ fontWeight: 700, marginBottom: 8 }}>Game setup</legend>
          {LIBRARY_GAMES.map((g) => <label key={g.id}><input type="checkbox" checked={s.games.includes(g.id)} onChange={() => patch({ games: toggle(s.games, g.id) })} /> {g.label}</label>)}
          <label><input type="checkbox" checked={s.rightsConfirmed} onChange={() => patch({ rightsConfirmed: !s.rightsConfirmed })} /> Usage rights confirmed</label>
        </fieldset>

        {/* Player, waveform and clip picker */}
        {s.status === 'ready' && s.meta && (
          <div style={{ display: 'grid', gap: 12, borderTop: '2px solid var(--sand)', paddingTop: 18 }}>
            <h3 className="display" style={{ fontSize: 22 }}>Gameplay clips</h3>
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10 }}>
              {s.clips.map((c, i) => (
                <li key={c.id} style={{ display: 'grid', gap: 8, padding: 14, borderRadius: 14, border: '2px solid var(--ink)', background: c.status === 'approved' ? 'rgba(61,220,132,.12)' : '#fff' }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between' }}>
                    <strong>Clip {i + 1}: {fmtSec(c.startSec)} – {fmtSec(c.startSec + c.lengthSec)} ({c.lengthSec}s)</strong>
                    <Chip bg={STATUS[c.status].bg}>{STATUS[c.status].label}</Chip>
                  </div>
                  {c.error && <p className="error" role="alert">{c.error}</p>}
                  {c.previewUrl && c.status !== 'processing' && <audio controls preload="none" src={c.previewUrl} style={{ width: '100%' }} />}
                  <p style={hint}>Game versions: {c.renditions.length ? c.renditions.map((r) => `${r}s`).join(', ') : 'none yet'}{renditions.some((r) => !c.renditions.includes(r)) && c.status !== 'processing' ? ' · missing lengths are being generated' : ''}</p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {c.status === 'ready' && <button className="btn btn-sun" onClick={() => clipAction(c.id, { action: 'approve' }, 'Clip approved.')} style={{ minHeight: 40, fontSize: 14 }}>Approve clip</button>}
                    {c.status === 'approved' && <button className="btn btn-ghost" onClick={() => clipAction(c.id, { action: 'unapprove' }, 'Clip unapproved.')} style={{ minHeight: 40, fontSize: 14 }}>Unapprove</button>}
                    <button className="btn btn-ghost" disabled={c.status === 'processing'} onClick={() => clipAction(c.id, { action: 'regenerate', startSec: start, lengthSec: len }, 'Re-cutting with the new start and length…')} style={{ minHeight: 40, fontSize: 14 }}>Re-cut at {fmtSec(start)}</button>
                    <button className="btn btn-ghost" disabled={c.status === 'processing'} onClick={() => clipAction(c.id, { action: 'regenerate' }, 'Regenerating…')} style={{ minHeight: 40, fontSize: 14 }}>Regenerate</button>
                    <button className="btn btn-ghost" onClick={() => { if (confirm('Delete this clip?')) run(() => adminApi(`/music/${s.id}/clips/${c.id}`, { method: 'DELETE' })); }} style={{ minHeight: 40, fontSize: 14, color: '#b42318', borderColor: '#b42318' }}>Delete</button>
                  </div>
                </li>
              ))}
            </ul>
            <details>
              <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Create or edit clips</summary>
              <div style={{ display: 'grid', gap: 12, paddingTop: 12 }}>
                <p style={hint}>Click the waveform (or play and press &quot;Use current position&quot;) to choose where a clip starts. Each approved clip is cut at {renditions.map((r) => `${r}s`).join(', ')} for the different difficulty levels. Several clips per song keep repeat games fresh.</p>
                <audio ref={player} controls preload="metadata" src={s.original.url} onTimeUpdate={(e) => setPos(e.currentTarget.currentTime)} style={{ width: '100%' }} />
                <Waveform peaks={s.peaks ?? []} duration={duration} pos={pos} start={start} len={len} clips={s.clips.map((c) => ({ start: c.startSec, len: c.lengthSec, status: c.status }))} onPick={seek} />
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
                  <label className="field">Start (seconds)
                    <input className="input" type="number" min={0} max={Math.max(0, duration - len)} step={0.1} value={start} onChange={(e) => setStart(Number(e.target.value))} style={{ height: 44, width: 140 }} />
                  </label>
                  <label className="field">Length (seconds)
                    <input className="input" type="number" min={1} max={30} step={0.5} value={len} onChange={(e) => setLen(Number(e.target.value))} style={{ height: 44, width: 120 }} />
                  </label>
                  <button className="btn btn-ghost" type="button" onClick={() => seek(pos)} style={{ minHeight: 44 }}>Use current position ({fmtSec(pos)})</button>
                  <button className="btn btn-ghost" type="button" onClick={() => { if (player.current) { player.current.currentTime = start; player.current.play(); setTimeout(() => player.current?.pause(), len * 1000); } }} style={{ minHeight: 44 }}>Listen to this part</button>
                  <button className="btn btn-sun" type="button" onClick={() => run(() => adminApi(`/music/${s.id}/clips`, { body: { startSec: start, lengthSec: len } }), 'Generating the clip…')} style={{ minHeight: 44 }}>Add clip</button>
                </div>
              </div>
            </details>
          </div>
        )}
        <details>
          <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Song details and artwork</summary>
          <div style={{ display: 'grid', gap: 16, paddingTop: 12 }}>
            <p style={hint}>{s.original.name} · {fmtBytes(s.original.size)}{s.meta && ` · ${fmtSec(s.meta.durationSec)} · ${s.meta.codec.toUpperCase()}`}</p>
            {/* Metadata */}
            <form onSubmit={(e) => { e.preventDefault(); patch(form); }} style={{ display: 'grid', gap: 12 }}>
              <div className="grid-auto" style={{ gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))' }}>
                <label className="field">Title<input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} style={{ height: 44 }} /></label>
                <label className="field">Artist or band<input className="input" value={form.artist} onChange={(e) => setForm({ ...form, artist: e.target.value })} style={{ height: 44 }} /></label>
                <label className="field">Genre<select className="input" value={form.genre} onChange={(e) => setForm({ ...form, genre: e.target.value })} style={{ height: 44 }}>{GENRES.map((g) => <option key={g}>{g}</option>)}</select></label>
                <label className="field">Album<input className="input" value={form.album} onChange={(e) => setForm({ ...form, album: e.target.value })} style={{ height: 44 }} /></label>
              </div>
              <label className="field">Rights note<input className="input" value={form.rightsNote} onChange={(e) => setForm({ ...form, rightsNote: e.target.value })} style={{ height: 44 }} /></label>
              <button className="btn btn-sun" type="submit" disabled={!dirty} style={{ justifySelf: 'start', minHeight: 44 }}>Save details</button>
            </form>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'center' }}>
              {MULTI_NIGHT && <span style={{ fontSize: 14, fontWeight: 600 }}>Nights:</span>}
              {MULTI_NIGHT && NIGHTS.map((n) => <label key={n} style={{ display: 'flex', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={s.nights.includes(n)} onChange={() => patch({ nights: toggle(s.nights, n) })} /> Night {n}</label>)}
              <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={s.popular} onChange={() => patch({ popular: !s.popular })} /> Popular</label>
            </div>
            {s.rightsConfirmedAt && <p style={hint}>Rights confirmed {new Date(s.rightsConfirmedAt).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' })}.</p>}

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
              {s.artworkUrl ? <img src={s.artworkUrl} alt="Album artwork" width={72} height={72} style={{ borderRadius: 12, objectFit: 'cover', border: '2px solid var(--ink)' }} /> : <span style={hint}>No artwork</span>}
              <label className="btn btn-ghost" style={{ minHeight: 40, fontSize: 14, cursor: 'pointer' }}>
                {s.artworkUrl ? 'Replace artwork' : 'Upload artwork'}
                <input type="file" accept=".jpg,.jpeg,.png,.webp" hidden onChange={(e) => { uploadArt(e.target.files?.[0]); e.target.value = ''; }} />
              </label>
              {s.artworkUrl && <button className="btn btn-ghost" onClick={() => run(() => adminApi(`/music/${s.id}/artwork`, { method: 'DELETE' }))} style={{ minHeight: 40, fontSize: 14 }}>Remove</button>}
              <span style={hint}>Shown to admins only; it would give the answer away in the game.</span>
            </div>
            <button className="btn btn-ghost" onClick={() => {
              if (confirm(`Delete "${s.title}" and all its clips?`)) {
                void run(async () => {
                  await adminApi(`/music/${s.id}`, { method: 'DELETE' });
                  onDeleted();
                  return {};
                });
              }
            }} style={{ justifySelf: 'start', minHeight: 44, color: '#b42318' }}>Delete song</button>
          </div>
        </details>
      </div>
    </section>
  );
}

function Waveform({ peaks, duration, pos, start, len, clips, onPick }: {
  peaks: number[]; duration: number; pos: number; start: number; len: number;
  clips: { start: number; len: number; status: string }[]; onPick: (sec: number) => void;
}) {
  const W = 1000, H = 120;
  if (!peaks.length || !duration) return null;
  const x = (sec: number) => (sec / duration) * W;
  const bw = W / peaks.length;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="120" role="slider" tabIndex={0} aria-label="Clip start on the waveform"
      aria-valuemin={0} aria-valuemax={Math.round(duration)} aria-valuenow={Math.round(start)} aria-valuetext={`Clip starts at ${fmtSec(start)}`}
      onKeyDown={(e) => { if (e.key === 'ArrowRight') onPick(start + 1); if (e.key === 'ArrowLeft') onPick(start - 1); }}
      onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); onPick(((e.clientX - r.left) / r.width) * duration); }}
      style={{ cursor: 'pointer', background: 'var(--ink)', borderRadius: 12, display: 'block' }}>
      {clips.map((c, i) => <rect key={i} x={x(c.start)} y={0} width={Math.max(2, x(c.len))} height={H} fill={c.status === 'approved' ? 'rgba(61,220,132,.25)' : 'rgba(255,210,63,.2)'} />)}
      <rect x={x(start)} y={0} width={Math.max(2, x(len))} height={H} fill="rgba(25,170,248,.35)" stroke="var(--gp)" strokeWidth={2} />
      {peaks.map((p, i) => <rect key={i} x={i * bw + bw * 0.15} y={(H - Math.max(2, p * (H - 10))) / 2} width={bw * 0.7} height={Math.max(2, p * (H - 10))} fill="#c9ced6" />)}
      <line x1={x(pos)} x2={x(pos)} y1={0} y2={H} stroke="var(--sun)" strokeWidth={2} />
    </svg>
  );
}
