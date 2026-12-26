'use client';

// The HTML layers over the concert: the song request panel and the ending card. The registration overlay is in
// RegisterOverlay.tsx, loaded only when it opens. Real buttons, at least 44 px, focus moves in and back out.
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import Link from 'next/link';
import type { Band } from '@/lib/event';
import { BANDS } from '@/lib/event';
import { pad2, rememberMode } from '@/lib/experience';

/** Moves focus into a dialog when it opens, keeps Tab inside it, and puts focus back where it was on close. */
export function useDialogFocus(open: boolean, ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!open || !ref.current) return;
    const before = document.activeElement as HTMLElement | null;
    const box = ref.current;
    const focusables = () => [...box.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])')];
    (box.querySelector<HTMLElement>('[data-autofocus]') ?? focusables()[0])?.focus();
    const trap = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const list = focusables();
      if (!list.length) return;
      const first = list[0];
      const last = list[list.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    box.addEventListener('keydown', trap);
    return () => { box.removeEventListener('keydown', trap); before?.focus?.(); };
  }, [open, ref]);
}

export type RequestState =
  | { status: 'idle' }
  | { status: 'sending' }
  | { status: 'sent'; night: number; song: string }
  | { status: 'error'; message: string };

export function RequestPanel({ band, index, state, sentSong, onSend, onClose }: {
  band: Band;
  index: number;
  state: RequestState;
  sentSong: string | null;
  onSend: (song: string) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [song, setSong] = useState<string>(sentSong ?? '');
  useDialogFocus(true, ref);
  const done = state.status === 'sent' || !!sentSong;
  const name = `song-${band.id}`;

  return (
    <div ref={ref} className="xp-glass xp-request-panel" role="dialog" aria-modal="false" aria-labelledby="xp-req-title">
      <div className="xp-panel-head">
        <p className="label">Request a song · {pad2(index + 1)} / {pad2(BANDS.length)}</p>
        <button type="button" className="xp-close" onClick={onClose} aria-label="Close the request panel">
          <span aria-hidden="true">✕</span>
        </button>
      </div>
      <h2 id="xp-req-title" className="display xp-panel-title">{band.name}</h2>
      <form onSubmit={(e) => { e.preventDefault(); if (song) onSend(song); }}>
        <fieldset className="xp-songs" disabled={done || state.status === 'sending'}>
          <legend className="sr-only">Pick a song</legend>
          {band.songs.map((s) => (
            <label key={s} className={`xp-song${song === s ? ' is-on' : ''}`}>
              <input type="radio" name={name} value={s} checked={song === s} onChange={() => setSong(s)} />
              <span>{s}</span>
            </label>
          ))}
        </fieldset>
        <div aria-live="polite" className="xp-req-status">
          {state.status === 'sent' && <p className="xp-ok">Request sent for Night {state.night}.</p>}
          {state.status !== 'sent' && sentSong && <p className="xp-ok">You asked for {sentSong}. One request per band.</p>}
          {state.status === 'error' && <p className="xp-err">{state.message}</p>}
        </div>
        {!done && (
          <button type="submit" className="btn btn-sun xp-send" disabled={!song || state.status === 'sending'}>
            {state.status === 'sending' ? 'Sending…' : 'Send request'}
          </button>
        )}
        <p className="xp-note">Pass holders only. If you don&apos;t have a pass yet, we&apos;ll get you one first.</p>
      </form>
    </div>
  );
}

export function EndingCard({ onGetPass, children }: { onGetPass: () => void; children?: ReactNode }) {
  return (
    <div className="xp-glass xp-ending" role="region" aria-labelledby="xp-end-title">
      <p className="label">Encore</p>
      <h2 id="xp-end-title" className="display xp-ending-title">Your night is waiting.</h2>
      <p className="xp-ending-copy">Free for Grameenphone customers. Register with your GP number and your pass lands on your phone.</p>
      <div className="xp-ending-actions">
        <button type="button" className="btn btn-sun" onClick={onGetPass} data-autofocus>Get your pass</button>
        <Link className="btn btn-ghost-light" href="/" onClick={() => rememberMode('normal')}>Switch to normal site</Link>
      </div>
      {children}
    </div>
  );
}
