'use client';

// The song request panel. Loaded only when it first opens (next/dynamic in Experience.tsx).
import { useRef, useState } from 'react';
import type { Band } from '@/lib/event';
import { pad2 } from '@/lib/experience';
import { useDialogFocus, type RequestState } from './Overlays';

export function RequestPanel({ band, index, total, state, sentSong, onSend, onClose }: {
  band: Band;
  index: number;
  total: number;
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
        <p className="label">Request a song · {pad2(index + 1)} / {pad2(total)}</p>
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
