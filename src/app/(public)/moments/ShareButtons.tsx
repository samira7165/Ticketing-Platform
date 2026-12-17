'use client';

// Share a moment: the phone's share sheet (with the photo/video itself when the device allows it, so it can go
// straight to Instagram, Facebook, WhatsApp…), plus direct links for desktop, copy link and download.
// Browsers only open the share sheet straight after a tap, so the file must be ready before the tap: photos are
// fetched when the page opens; a video is fetched on the first tap, and the second tap shares it.
import { useEffect, useRef, useState } from 'react';
import s from './moments.module.css';

type Props = { id: string; kind: 'photo' | 'video'; year: number; mediaUrl: string };

export function ShareButtons({ id, kind, year, mediaUrl }: Props) {
  const [pageUrl, setPageUrl] = useState('');
  const [msg, setMsg] = useState('');
  const [preparing, setPreparing] = useState(false);
  const file = useRef<File | null>(null);
  const text = `My ${year} Cholo Bangladesh moment 🎶`;
  const enc = encodeURIComponent;

  async function prepare() {
    const blob = await fetch(mediaUrl).then((r) => (r.ok ? r.blob() : Promise.reject(new Error('not found'))));
    file.current = new File([blob], `cholo-bangladesh-${year}.${kind === 'video' ? 'mp4' : 'jpg'}`, { type: blob.type });
  }

  useEffect(() => {
    setPageUrl(`${location.origin}/moments/${id}`);
    if (kind === 'photo' && typeof navigator.canShare === 'function') void prepare().catch(() => {});
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function share() {
    setMsg('');
    const canFiles = typeof navigator.canShare === 'function';
    try {
      if (canFiles && !file.current && kind === 'video') {
        setPreparing(true);
        await prepare();
        setMsg('Video ready. Tap Share again.');
        return;
      }
      if (canFiles && file.current && navigator.canShare({ files: [file.current] })) {
        await navigator.share({ files: [file.current], text: `${text} ${pageUrl}` });
        return;
      }
      if (typeof navigator.share === 'function') {
        await navigator.share({ title: 'Cholo Bangladesh moment', text, url: pageUrl });
        return;
      }
      await copy();
    } catch (e) {
      const name = (e as Error).name;
      if (name === 'AbortError') return; // the fan closed the share sheet
      setMsg(name === 'NotAllowedError' ? 'Tap Share again to open sharing.' : 'Could not open sharing. Use the buttons below.');
    } finally {
      setPreparing(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(pageUrl);
      setMsg('Link copied!');
    } catch {
      setMsg(pageUrl);
    }
  }

  return (
    <div className={s.share}>
      <button type="button" className="btn btn-sun" onClick={share} disabled={preparing || !pageUrl}>{preparing ? 'Preparing video…' : 'Share'}</button>
      <div className={s.shareLinks}>
        <a className={s.shareLink} href={pageUrl ? `https://www.facebook.com/sharer/sharer.php?u=${enc(pageUrl)}` : undefined} target="_blank" rel="noopener noreferrer">Facebook</a>
        <a className={s.shareLink} href={pageUrl ? `https://twitter.com/intent/tweet?text=${enc(text)}&url=${enc(pageUrl)}` : undefined} target="_blank" rel="noopener noreferrer">X</a>
        <a className={s.shareLink} href={pageUrl ? `https://wa.me/?text=${enc(`${text} ${pageUrl}`)}` : undefined} target="_blank" rel="noopener noreferrer">WhatsApp</a>
        <button type="button" className={s.shareLink} onClick={copy} disabled={!pageUrl}>Copy link</button>
        <a className={s.shareLink} href={`${mediaUrl}?download=1`} download>Download</a>
      </div>
      {msg && <p role="status" className={s.muted}>{msg}</p>}
    </div>
  );
}
