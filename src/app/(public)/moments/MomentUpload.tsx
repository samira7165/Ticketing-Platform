'use client';

// "Share your moment": a fan picks a photo or short video from a past concert and its year. Photos get the year
// sticker drawn on here; videos send the sticker along and the server burns it in while converting.
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { PlayerSignIn } from '@/components/PlayerSignIn';
import { savedPlayer, signInWithPass, type PlayerSession } from '@/lib/player-client';
import s from './moments.module.css';
import { stampYear, stickerFontsReady, yearSticker } from './sticker';

const FIRST_YEAR = 2010;
const PHOTO_MAX_SIDE = 2048;
const VIDEO_MAX = 100 * 1024 * 1024;
const VIDEO_MAX_SEC = 60;

type Picked =
  | { kind: 'photo'; bitmap: ImageBitmap }
  | { kind: 'video'; url: string; file: File; duration: number };
type Done = { id: string; status: string };

const toBlob = (c: HTMLCanvasElement, type: string, q?: number) =>
  new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not prepare the photo.'))), type, q));

/** The stickered photo (long side ≤ 2048 px, JPEG under 8 MB) and a 480 px thumbnail. */
async function composePhoto(bitmap: ImageBitmap, year: number) {
  const k = Math.min(1, PHOTO_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bitmap.width * k);
  c.height = Math.round(bitmap.height * k);
  const ctx = c.getContext('2d')!;
  ctx.drawImage(bitmap, 0, 0, c.width, c.height);
  stampYear(ctx, c.width, c.height, year);
  let full = await toBlob(c, 'image/jpeg', 0.88);
  if (full.size > 7.5 * 1024 * 1024) full = await toBlob(c, 'image/jpeg', 0.7);
  const t = document.createElement('canvas');
  t.width = 480;
  t.height = Math.round((480 * c.height) / c.width);
  t.getContext('2d')!.drawImage(c, 0, 0, t.width, t.height);
  return { full, thumb: await toBlob(t, 'image/jpeg', 0.8), preview: c.toDataURL('image/jpeg', 0.7) };
}

function upload(form: FormData, token: string, onProgress: (share: number) => void): Promise<Done> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${process.env.NEXT_PUBLIC_API_BASE || ''}/api/moments`);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
    xhr.onload = () => {
      let data: { ok?: boolean; error?: string; id?: string; status?: string } = {};
      try { data = JSON.parse(xhr.responseText); } catch {}
      if (xhr.status >= 400 || data.ok === false) reject(new Error(data.error || 'Upload failed. Try again.'));
      else resolve({ id: data.id!, status: data.status! });
    };
    xhr.onerror = () => reject(new Error('Upload failed. Check your connection and try again.'));
    xhr.send(form);
  });
}

export function MomentUpload({ onUploaded }: { onUploaded: () => void }) {
  const years = Array.from({ length: new Date().getFullYear() - FIRST_YEAR + 1 }, (_, i) => new Date().getFullYear() - i);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [year, setYear] = useState<number | ''>('');
  const [caption, setCaption] = useState('');
  const [consent, setConsent] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [stickerUrl, setStickerUrl] = useState<string | null>(null);
  const [player, setPlayer] = useState<PlayerSession | null>(null);
  const [signIn, setSignIn] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [done, setDone] = useState<Done | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => { setPlayer(savedPlayer()); }, []);

  // Live preview with the sticker for the chosen year (a placeholder year until one is picked).
  useEffect(() => {
    if (!picked) return;
    let off = false;
    const shown = year || new Date().getFullYear();
    void stickerFontsReady().then(async () => {
      if (off) return;
      if (picked.kind === 'photo') {
        const k = Math.min(1, 900 / Math.max(picked.bitmap.width, picked.bitmap.height));
        const c = document.createElement('canvas');
        c.width = Math.round(picked.bitmap.width * k);
        c.height = Math.round(picked.bitmap.height * k);
        const ctx = c.getContext('2d')!;
        ctx.drawImage(picked.bitmap, 0, 0, c.width, c.height);
        stampYear(ctx, c.width, c.height, shown);
        setPreview(c.toDataURL('image/jpeg', 0.8));
      } else {
        setStickerUrl(yearSticker(shown, 400).toDataURL('image/png'));
      }
    });
    return () => { off = true; };
  }, [picked, year]);

  useEffect(() => () => { if (picked?.kind === 'video') URL.revokeObjectURL(picked.url); }, [picked]);

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setNote('');
    setDone(null);
    setPreview(null);
    setStickerUrl(null);
    if (file.type.startsWith('image/')) {
      try { setPicked({ kind: 'photo', bitmap: await createImageBitmap(file) }); }
      catch { setError('That photo could not be opened. Try another one.'); }
      return;
    }
    if (file.type.startsWith('video/') || /\.(mp4|mov|webm)$/i.test(file.name)) {
      if (file.size > VIDEO_MAX) return setError('The video must be under 100 MB. Trim it and try again.');
      const url = URL.createObjectURL(file);
      const duration = await new Promise<number>((res) => {
        const v = document.createElement('video');
        v.preload = 'metadata';
        v.onloadedmetadata = () => res(v.duration);
        v.onerror = () => res(0); // some formats only play after conversion: the server checks them
        v.src = url;
      });
      if (duration > VIDEO_MAX_SEC) setNote(`Only the first ${VIDEO_MAX_SEC} seconds will be kept.`);
      setPicked({ kind: 'video', url, file, duration });
      return;
    }
    setError('Choose a photo or a video.');
  }

  async function send(p: PlayerSession | null = player) {
    setError('');
    if (!picked) return setError('Choose a photo or video first.');
    if (!year) return setError('Pick the year of the concert.');
    if (!consent) return setError('Tick the box to confirm you took this and are happy for everyone to see it.');
    const who = p ?? (await signInWithPass());
    if (!who) return setSignIn(true);
    setPlayer(who);
    setProgress(0);
    try {
      await stickerFontsReady();
      const form = new FormData();
      form.append('kind', picked.kind);
      form.append('year', String(year));
      form.append('caption', caption);
      form.append('consent', 'true');
      if (picked.kind === 'photo') {
        const { full, thumb } = await composePhoto(picked.bitmap, year);
        form.append('file', full, 'moment.jpg');
        form.append('thumb', thumb, 'thumb.jpg');
      } else {
        form.append('file', picked.file, picked.file.name);
        form.append('sticker', await toBlob(yearSticker(year, 600), 'image/png'), 'sticker.png');
      }
      setDone(await upload(form, who.token, setProgress));
      setPicked(null);
      setPreview(null);
      setCaption('');
      setConsent(false);
      onUploaded();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setProgress(null);
    }
  }

  if (signIn) {
    return (
      <div className="gts-stage" style={{ background: 'var(--ink)', color: 'var(--paper)', borderRadius: 28, padding: 'clamp(20px, 4vw, 36px)' }}>
        <PlayerSignIn
          onDone={(p) => { setSignIn(false); setPlayer(p); void send(p); }}
          onCancel={() => setSignIn(false)}
          heading="Whose moment is this?"
          verifyLabel="Verify and share my moment"
          why="We send a one-time code to your GP number so only real fans can post. Your number is never shown."
        />
      </div>
    );
  }

  const busy = progress !== null;
  return (
    <div className={`card ${s.upload}`}>
      <div className={s.uploadPreview}>
        {picked?.kind === 'photo' && preview && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="Your photo with the year sticker" />
        )}
        {picked?.kind === 'video' && (
          <div className={s.videoPreview}>
            <video src={picked.url} muted playsInline controls />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {stickerUrl && <img className={s.videoSticker} src={stickerUrl} alt="" />}
          </div>
        )}
        {!picked && (
          <button type="button" className={s.dropzone} onClick={() => fileInput.current?.click()} disabled={busy}>
            <span aria-hidden="true">📸</span>
            <strong>Choose a photo or video</strong>
            <small>Videos up to 100 MB · first 60 seconds</small>
          </button>
        )}
        <input ref={fileInput} type="file" accept="image/*,video/mp4,video/quicktime,video/webm" hidden onChange={pick} />
      </div>

      <div className={s.uploadForm}>
        {picked && <button type="button" className="btn btn-ghost" onClick={() => fileInput.current?.click()} disabled={busy}>Choose another</button>}
        <label className={s.field}>
          <span>Concert year</span>
          <select className={s.input} value={year} onChange={(e) => setYear(e.target.value ? Number(e.target.value) : '')} disabled={busy}>
            <option value="">Choose the year</option>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </label>
        <label className={s.field}>
          <span>Caption <small>(optional)</small></span>
          <input className={s.input} value={caption} maxLength={100} onChange={(e) => setCaption(e.target.value)} placeholder="Front row, lost my voice, worth it" disabled={busy} />
        </label>
        <label className={s.check}>
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} disabled={busy} />
          <span>I took this, and I’m happy for it to be shown to everyone on this website with my first name.</span>
        </label>
        <button type="button" className="btn btn-sun" onClick={() => send()} disabled={busy}>
          {busy ? (progress! < 1 ? `Uploading ${Math.round(progress! * 100)}%` : 'Finishing…') : 'Share my moment'}
        </button>
        {note && <p className={s.muted}>{note}</p>}
        {error && <p className="error" role="alert">{error}</p>}
        {done && (
          <p role="status" className={s.success}>
            {done.status === 'approved' && <>It’s live! <Link href={`/moments/${done.id}`}>See and share it</Link>.</>}
            {done.status === 'pending' && <>Thanks! Your moment will appear on the wall once our team has had a quick look.</>}
            {done.status === 'processing' && <>Thanks! We’re preparing your video. It will appear on the wall soon.</>}
          </p>
        )}
      </div>
    </div>
  );
}
