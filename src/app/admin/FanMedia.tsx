'use client';

// Admin → Fan media: templates for the "I'm going!" clip maker (image + prompt) and the poster maker (image),
// and the posters fans have made, to view and download.
import { useCallback, useEffect, useState } from 'react';
import { adminApi, adminUpload, fmtBytes } from './adminFetch';

type Kind = 'going' | 'poster';
type Template = { id: string; kind: Kind; label: string; prompt: string; enabled: boolean; createdAt: number; imageUrl: string };
type Poster = { id: string; gp: string | null; template: string; createdAt: number; imageUrl: string };
type Data = { templates: Template[]; total: number; pageSize: number; posters: Poster[] };

const BASE = process.env.NEXT_PUBLIC_API_BASE || '';
const hint: React.CSSProperties = { margin: 0, fontSize: 13, color: 'var(--muted)' };
const head: React.CSSProperties = { padding: '20px 20px 16px', display: 'grid', gap: 6, borderBottom: '2px solid var(--ink)' };
const body: React.CSSProperties = { padding: 20, display: 'grid', gap: 20 };
const grid: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 16 };
const thumb: React.CSSProperties = { width: '100%', aspectRatio: '4 / 5', objectFit: 'cover', display: 'block', borderRadius: 8, background: 'var(--sand)' };
const fmt = (t: number) => new Date(t).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });

const RULES: Record<Kind, { maxSide: number; maxBytes: number }> = {
  going: { maxSide: 1024, maxBytes: 1024 * 1024 }, // sent to the AI provider inline, so kept small
  poster: { maxSide: 2160, maxBytes: 6 * 1024 * 1024 },
};

/** Shrinks an image in the browser before upload. PNGs stay PNG for poster templates (they may have transparent areas). */
async function shrink(file: File, kind: Kind): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Use a JPG, PNG or WebP image.');
  const bmp = await createImageBitmap(file).catch(() => { throw new Error('That image could not be opened.'); });
  const { maxSide, maxBytes } = RULES[kind];
  const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  const encode = (type: string, q?: number) => new Promise<Blob | null>((r) => c.toBlob(r, type, q));
  if (kind === 'poster' && file.type === 'image/png') {
    const png = await encode('image/png');
    if (png && png.size <= maxBytes) return png;
  }
  for (const q of [0.9, 0.8, 0.7, 0.6]) {
    const jpg = await encode('image/jpeg', q);
    if (jpg && jpg.size <= maxBytes) return jpg;
  }
  throw new Error('That image is too large. Try a smaller one.');
}

function AddTemplate({ kind, onAdded }: { kind: Kind; onAdded: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [label, setLabel] = useState('');
  const [prompt, setPrompt] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [inputKey, setInputKey] = useState(0);
  const preview = useObjectUrl(file);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (!file) return setMsg({ ok: false, text: 'Choose an image.' });
    try {
      setProgress(0);
      const blob = await shrink(file, kind);
      const form = new FormData();
      form.append('kind', kind);
      form.append('label', label);
      if (kind === 'going') form.append('prompt', prompt);
      form.append('file', blob, blob.type === 'image/png' ? 'template.png' : 'template.jpg');
      await adminUpload('/fan/templates', form, setProgress);
      setMsg({ ok: true, text: `Added “${label.trim()}” (${fmtBytes(blob.size)}). Fans can pick it now.` });
      setFile(null);
      setLabel('');
      setPrompt('');
      setInputKey((k) => k + 1);
      onAdded();
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    } finally {
      setProgress(null);
    }
  }

  return (
    <form onSubmit={submit} style={{ display: 'grid', gridTemplateColumns: preview ? '120px minmax(0, 1fr)' : '1fr', gap: 16, alignItems: 'start' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {preview && <img src={preview} alt="" style={thumb} />}
      <div style={{ display: 'grid', gap: 10 }}>
        <label style={{ display: 'grid', gap: 4, fontWeight: 600, fontSize: 14 }}>
          Image
          <input key={inputKey} className="input" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
        <label style={{ display: 'grid', gap: 4, fontWeight: 600, fontSize: 14 }}>
          Name fans see
          <input className="input" value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} placeholder={kind === 'going' ? 'e.g. Front row at night' : 'e.g. Night 1 poster'} />
        </label>
        {kind === 'going' && (
          <label style={{ display: 'grid', gap: 4, fontWeight: 600, fontSize: 14 }}>
            Prompt
            <textarea className="input" rows={4} value={prompt} maxLength={1000} onChange={(e) => setPrompt(e.target.value)} placeholder="e.g. Cinematic vertical video of a fan in the front row at a huge night concert in Dhaka, jumping and singing along, confetti falling, colourful stage lights." />
            <span style={{ ...hint, fontWeight: 400 }}>Describe the scene and what happens. We add an instruction to keep the fan’s face from their photo and follow this image. {prompt.trim().length}/1000</span>
          </label>
        )}
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <button className="btn btn-sun" disabled={progress !== null}>{progress !== null ? `Uploading ${Math.round(progress * 100)}%` : 'Add template'}</button>
          {msg && <p role={msg.ok ? 'status' : 'alert'} className={msg.ok ? undefined : 'error'} style={{ margin: 0, color: msg.ok ? '#1F7A45' : undefined, fontWeight: 600 }}>{msg.text}</p>}
        </div>
      </div>
    </form>
  );
}

function useObjectUrl(file: File | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) { setUrl(null); return; }
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return url;
}

function TemplateCard({ t, onChanged }: { t: Template; onChanged: () => void }) {
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(t.label);
  const [prompt, setPrompt] = useState(t.prompt);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function patch(change: Record<string, unknown>) {
    setBusy(true);
    setError('');
    try {
      await adminApi(`/fan/templates/${t.id}`, { method: 'PATCH', body: change });
      setEditing(false);
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (!confirm(`Delete the template “${t.label}”? Fans will no longer see it.`)) return;
    setBusy(true);
    try {
      await adminApi(`/fan/templates/${t.id}`, { method: 'DELETE' });
      onChanged();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <article className="card" style={{ padding: 12, display: 'grid', gap: 10, alignContent: 'start', opacity: t.enabled ? 1 : 0.7 }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`${BASE}${t.imageUrl}`} alt="" loading="lazy" style={thumb} />
      {editing ? (
        <>
          <input className="input" value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} aria-label="Name" />
          {t.kind === 'going' && <textarea className="input" rows={5} value={prompt} maxLength={1000} onChange={(e) => setPrompt(e.target.value)} aria-label="Prompt" />}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn btn-sun" style={{ minHeight: 36 }} disabled={busy} onClick={() => patch(t.kind === 'going' ? { label, prompt } : { label })}>Save</button>
            <button className="btn btn-ghost" style={{ minHeight: 36 }} disabled={busy} onClick={() => { setEditing(false); setLabel(t.label); setPrompt(t.prompt); }}>Cancel</button>
          </div>
        </>
      ) : (
        <>
          <strong>{t.label}</strong>
          {t.kind === 'going' && <p style={{ ...hint, whiteSpace: 'pre-wrap', maxHeight: 120, overflow: 'auto' }}>{t.prompt}</p>}
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14, fontWeight: 600 }}>
            <input type="checkbox" checked={t.enabled} disabled={busy} onChange={(e) => patch({ enabled: e.target.checked })} /> Shown to fans
          </label>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn btn-ghost" style={{ minHeight: 36 }} disabled={busy} onClick={() => setEditing(true)}>Edit</button>
            <button className="btn btn-ghost" style={{ minHeight: 36, color: '#b42318' }} disabled={busy} onClick={remove}>Delete</button>
          </div>
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </article>
  );
}

export function FanMedia() {
  const [data, setData] = useState<Data | null>(null);
  const [more, setMore] = useState<Poster[]>([]);
  const [error, setError] = useState('');
  const [busyPoster, setBusyPoster] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await adminApi<Data>('/fan'));
      setMore([]);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function loadMore() {
    if (!data) return;
    try {
      const next = await adminApi<Data>(`/fan?offset=${data.posters.length + more.length}`);
      setMore((m) => [...m, ...next.posters]);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function removePoster(p: Poster) {
    if (!confirm('Delete this poster? This cannot be undone.')) return;
    setBusyPoster(p.id);
    try {
      await adminApi(`/fan/posters/${p.id}`, { method: 'DELETE' });
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusyPoster(null);
    }
  }

  if (!data) return error ? <p className="error" role="alert">{error}</p> : <p style={hint}>Loading…</p>;
  const going = data.templates.filter((t) => t.kind === 'going');
  const poster = data.templates.filter((t) => t.kind === 'poster');
  const posters = [...data.posters, ...more];

  return (
    <div style={{ display: 'grid', gap: 28 }}>
      {error && <p className="error" role="alert">{error}</p>}

      <section className="card">
        <header style={head}>
          <h2 style={{ margin: 0, fontSize: 20 }}>“I’m going” clip templates</h2>
          <p style={hint}>Fans pick a template and add a selfie. The AI makes a short video from your prompt, follows your image for the scene, and keeps the fan’s face. Fans also see 4 built-in vibes. Images are resized to 1024 px.</p>
        </header>
        <div style={body}>
          <AddTemplate kind="going" onAdded={load} />
          {going.length ? <div style={grid}>{going.map((t) => <TemplateCard key={`${t.id}:${t.label}:${t.prompt}:${t.enabled}`} t={t} onChanged={load} />)}</div> : <p style={hint}>No clip templates yet.</p>}
        </div>
      </section>

      <section className="card">
        <header style={head}>
          <h2 style={{ margin: 0, fontSize: 20 }}>Poster templates</h2>
          <p style={hint}>Backgrounds fans can pick in the poster maker, shown before the built-in designs. Best at 1080 × 1350 px (4:5); other shapes are cropped to fill the poster. Use a PNG to keep transparent areas.</p>
        </header>
        <div style={body}>
          <AddTemplate kind="poster" onAdded={load} />
          {poster.length ? <div style={grid}>{poster.map((t) => <TemplateCard key={`${t.id}:${t.label}:${t.enabled}`} t={t} onChanged={load} />)}</div> : <p style={hint}>No poster templates yet.</p>}
        </div>
      </section>

      <section className="card">
        <header style={head}>
          <h2 style={{ margin: 0, fontSize: 20 }}>Fan posters ({data.total})</h2>
          <p style={hint}>A copy of every poster fans download or share, newest first. The latest 2,000 are kept.</p>
        </header>
        <div style={body}>
          {posters.length ? (
            <div style={grid}>
              {posters.map((p) => (
                <article key={p.id} className="card" style={{ padding: 12, display: 'grid', gap: 8, alignContent: 'start' }}>
                  <a href={`${BASE}${p.imageUrl}`} target="_blank" rel="noreferrer" title="Open full size">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`${BASE}${p.imageUrl}`} alt={`Fan poster from ${fmt(p.createdAt)}`} loading="lazy" style={thumb} />
                  </a>
                  <span style={{ fontSize: 13, fontWeight: 600 }}>{fmt(p.createdAt)}</span>
                  <span style={hint}>{p.gp ? `GP ${p.gp}` : 'Not signed in'}{p.template ? ` · ${p.template}` : ''}</span>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <a className="btn btn-sun" style={{ minHeight: 36 }} href={`${BASE}${p.imageUrl}?download=1`}>Download</a>
                    <button className="btn btn-ghost" style={{ minHeight: 36, color: '#b42318' }} disabled={busyPoster === p.id} onClick={() => removePoster(p)}>Delete</button>
                  </div>
                </article>
              ))}
            </div>
          ) : <p style={hint}>No fan posters yet. They appear here when fans download or share a poster.</p>}
          {posters.length < data.total && <button className="btn btn-ghost" style={{ justifySelf: 'start' }} onClick={loadMore}>Show more</button>}
        </div>
      </section>
    </div>
  );
}
