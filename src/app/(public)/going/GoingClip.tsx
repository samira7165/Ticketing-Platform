'use client';

import { useEffect, useRef, useState } from 'react';
import { PlayerSignIn } from '@/components/PlayerSignIn';
import { gameApi, savedPlayer, signInWithPass, type PlayerSession } from '@/lib/player-client';

type Style = { id: string; label: string; hint: string; image: string | null };
type Result = { gifUrl: string | null; mp4Url: string };
const POLL_MS = 4000;
const GIVE_UP_MS = 6 * 60_000;
const PHOTO_MAX_SIDE = 768;

/** Shrinks the fan's photo in the browser to a JPEG data URL (max 768px a side), so it uploads fast and stays under ~1 MB. */
async function shrinkPhoto(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Choose a photo (JPG, PNG or similar).');
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('That photo could not be opened. Try another one.'); });
  const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.85);
}

const tile: React.CSSProperties = { border: '2px solid var(--ink)', borderRadius: 16, overflow: 'hidden' };

export function GoingClip() {
  const [styles, setStyles] = useState<Style[]>([]);
  const [enabled, setEnabled] = useState(true);
  const [style, setStyle] = useState('crowd');
  const [photo, setPhoto] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [player, setPlayer] = useState<PlayerSession | null>(null);
  const [signIn, setSignIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState('');
  const alive = useRef(true);
  const selfieInput = useRef<HTMLInputElement>(null);
  const uploadInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    alive.current = true;
    setPlayer(savedPlayer());
    gameApi<{ enabled: boolean; styles: Style[] }>('/going-clip').then((r) => { setEnabled(r.enabled); setStyles(r.styles); if (r.styles[0]) setStyle(r.styles[0].id); }).catch(() => setError('Could not load. Refresh and try again.'));
    return () => { alive.current = false; };
  }, []);

  async function pickPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    try { setPhoto(await shrinkPhoto(file)); } catch (err) { setError((err as Error).message); }
  }

  async function make(p: PlayerSession | null = player) {
    setError('');
    if (!photo) return setError('Add a photo of yourself first.');
    if (!consent) return setError('Tick the box to confirm the photo is of you.');
    setResult(null);
    const who = p ?? (await signInWithPass());
    if (!who) return setSignIn(true);
    setPlayer(who);
    setBusy(true);
    try {
      const { id } = await gameApi<{ id: string }>('/going-clip', { style, photo, consent });
      const started = Date.now();
      for (;;) {
        await new Promise((r) => setTimeout(r, POLL_MS));
        if (!alive.current) return;
        if (Date.now() - started > GIVE_UP_MS) throw new Error('This is taking too long. Please try again.');
        const s = await gameApi<{ status: string; gifUrl?: string | null; mp4Url?: string; error?: string }>(`/going-clip/${id}`);
        if (s.status === 'failed') throw new Error(s.error || 'We could not make your clip. Try again.');
        if (s.status === 'ready') { setResult({ gifUrl: s.gifUrl ?? null, mp4Url: s.mp4Url! }); break; }
      }
    } catch (e) {
      if (alive.current) setError((e as Error).message);
    } finally {
      if (alive.current) setBusy(false);
    }
  }

  if (signIn) {
    return (
      <div className="gts-stage" style={{ background: 'var(--ink)', color: 'var(--paper)', borderRadius: 28, padding: 'clamp(20px, 4vw, 36px)' }}>
        <PlayerSignIn
          onDone={(p) => { setSignIn(false); setPlayer(p); void make(p); }}
          onCancel={() => setSignIn(false)}
          heading="Who’s going?"
          verifyLabel="Verify and make my clip"
          why="We send a one-time code to your GP number so clips are made only for real fans. Already have a pass? Open this page on the phone you registered with."
        />
      </div>
    );
  }

  const previewUrl = result?.gifUrl ?? null;
  return (
    <div className="card" style={{ padding: 'clamp(20px, 4vw, 32px)', display: 'grid', gap: 26 }}>
      {!enabled && <p style={{ margin: 0, fontWeight: 700 }}>The clip maker isn&apos;t switched on yet. Check back soon!</p>}

      <fieldset disabled={busy} style={{ border: 0, padding: 0, margin: 0, display: 'grid', gap: 12 }}>
        <legend className="eyebrow" style={{ marginBottom: 10 }}>1. Your photo</legend>
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
          {photo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt="Your photo" style={{ ...tile, width: 120, height: 150, objectFit: 'cover' }} />
          )}
          <div style={{ display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-sun" onClick={() => selfieInput.current?.click()}>{photo ? 'Retake selfie' : 'Take a selfie'}</button>
              <button type="button" className="btn btn-ghost" onClick={() => uploadInput.current?.click()}>Upload a photo</button>
            </div>
            <span style={{ fontSize: 14, color: 'var(--muted)', maxWidth: 380 }}>Face the camera in good light, just you in the shot.</span>
          </div>
          <input ref={selfieInput} type="file" accept="image/*" capture="user" onChange={pickPhoto} hidden />
          <input ref={uploadInput} type="file" accept="image/*" onChange={pickPhoto} hidden />
        </div>
        <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 14, cursor: 'pointer' }}>
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ marginTop: 3 }} />
          <span>This photo is of me. I agree to send it to our AI video partner to make my clip. We don&apos;t keep your photo.</span>
        </label>
      </fieldset>

      <fieldset disabled={busy} style={{ border: 0, padding: 0, margin: 0, display: 'grid', gap: 12 }}>
        <legend className="eyebrow" style={{ marginBottom: 10 }}>2. Pick a template</legend>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12, alignItems: 'start' }}>
          {styles.map((s) => (
            <label key={s.id} style={{ ...tile, cursor: 'pointer', background: style === s.id ? 'var(--sun)' : '#fff', display: 'grid', alignContent: 'start' }}>
              <input type="radio" name="style" value={s.id} checked={style === s.id} onChange={() => setStyle(s.id)} style={{ position: 'absolute', opacity: 0 }} />
              {s.image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={s.image} alt="" style={{ width: '100%', aspectRatio: '4 / 5', objectFit: 'cover', borderBottom: '2px solid var(--ink)' }} />
              )}
              <span style={{ padding: '14px 16px', display: 'grid', gap: 2 }}>
                <strong>{s.label}</strong>
                {s.hint && <span style={{ fontSize: 14, opacity: 0.75 }}>{s.hint}</span>}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <button className="btn btn-sun" onClick={() => make()} disabled={busy || !enabled}>{busy ? 'Making your clip…' : result ? 'Make another' : 'Make my clip'}</button>
        {busy && <span role="status" style={{ color: 'var(--muted)' }}>This takes about a minute. Keep this page open.</span>}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {result && (
        <div style={{ display: 'grid', gap: 14, justifyItems: 'start' }}>
          {previewUrl
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={previewUrl} alt="Your AI concert clip" style={{ ...tile, maxWidth: 'min(100%, 320px)' }} />
            : <video src={result.mp4Url} autoPlay loop muted playsInline controls style={{ ...tile, maxWidth: 'min(100%, 320px)' }} />}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {result.gifUrl && <a className="btn btn-sun" href={`${result.gifUrl}&download=1`} download>Download GIF</a>}
            <a className="btn btn-ghost" href={`${result.mp4Url}&download=1`} download>Download video</a>
          </div>
        </div>
      )}
    </div>
  );
}
