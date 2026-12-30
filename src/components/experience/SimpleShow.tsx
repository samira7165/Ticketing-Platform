'use client';

// The simple version of the experience, for reduced motion, devices without WebGL and low-memory phones:
// the same story as plain cards with Previous / Next, the same song requests and registration. Nothing moves.
import { useEffect, useRef } from 'react';
import Link from 'next/link';
import type { Band } from '@/lib/event';
import type { RequestState } from './Overlays';
import { RequestPanel } from './RequestPanel';
import { pad2, rememberMode } from '@/lib/experience';



function Portrait({ band, photo, available }: { band: Band; photo: string; available: Set<string> }) {
  if (available.has(photo)) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={available.has(photo.replace(/\.png$/, '.webp')) ? photo.replace(/\.png$/, '.webp') : photo} alt="" loading="lazy" decoding="async" />;
  }
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <rect width="100" height="100" fill={band.color} opacity="0.35" />
      <circle cx="50" cy="40" r="17" fill="#141311" />
      <ellipse cx="50" cy="100" rx="38" ry="30" fill="#141311" />
    </svg>
  );
}

export function SimpleShow({ step, bands, available, reason, onPrev, onNext, ending, panel, setPanel, req, sentSong, onSend }: {
  step: number;
  /** The song request panel (open state lives in Experience, which closes it on Esc). */
  panel: boolean;
  setPanel: (open: boolean) => void;
  req: RequestState;
  sentSong: string | null;
  onSend: (song: string) => void;
  bands: Band[];
  available: Set<string>;
  reason: string;
  onPrev: () => void;
  onNext: () => void;
  ending: React.ReactNode;
}) {
  // Cards: intro, one per band, ending.
  const SIMPLE_STEPS = bands.length + 2;
  const band = step >= 1 && step <= bands.length ? bands[step - 1] : null;
  // When the request panel closes, focus goes back to its button.
  const requestBtn = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !panel) requestBtn.current?.focus();
    wasOpen.current = panel;
  }, [panel]);
  return (
    <>
    <header className="xp-bar">
      <Link href="/" className="logo xp-logo">
        <span className="logo-gp" aria-hidden="true">GP</span>
        <span className="logo-name">Cholo Bangladesh</span>
      </Link>
      <Link href="/" className="btn btn-ghost-light xp-switch" onClick={() => rememberMode('normal')}>Switch to normal site</Link>
    </header>
    <div className="xp-simple">
      <p className="xp-simple-why mono">{reason}</p>
      <div className="xp-simple-stage">
        {step === 0 && (
          <div className="xp-glass xp-simple-card">
            <p className="label">Night 01 · Cholo Bangladesh</p>
            <h1 className="display xp-simple-title">You&apos;re in the crowd.</h1>
            <p className="xp-simple-copy">Meet the {bands.length} bands one by one, request a song from each, and get your free pass on the way.</p>
          </div>
        )}
        {band && (
          <div className="xp-glass xp-simple-card" style={{ '--band': band.color } as React.CSSProperties}>
            <p className="label">Band {pad2(step)} / {pad2(bands.length)} · Night {pad2(band.night)}</p>
            <div className="xp-simple-logo">
              {available.has(band.logo) && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={band.logo} alt="" loading="lazy" decoding="async" style={band.logoBg ? { background: band.logoBg } : undefined} />
              )}
              <h1 className="display">{band.name}</h1>
            </div>
            <ul className="xp-members" aria-label={`${band.name}: members`}>
              {band.members.map((m, i) => (
                <li key={i} className={`xp-member${m.group ? ' is-group' : ''}`}>
                  <Portrait band={band} photo={m.photo} available={available} />
                  <strong>{m.name}</strong>
                  <span className="mono">{m.role}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {step === SIMPLE_STEPS - 1 && ending}
      </div>
      <div className="xp-simple-nav">
        <button type="button" className="btn btn-ghost-light" onClick={onPrev} disabled={step === 0}>Previous</button>
        <span className="mono" aria-hidden="true">{pad2(step + 1)} / {pad2(SIMPLE_STEPS)}</span>
        <button type="button" className="btn btn-paper" onClick={onNext} disabled={step === SIMPLE_STEPS - 1}>Next</button>
      </div>
    </div>
    {band && !panel && (
      <button ref={requestBtn} type="button" className="btn btn-sun xp-request-btn" onClick={() => setPanel(true)}>Request a song</button>
    )}
    {band && panel && (
      <RequestPanel key={band.id} band={band} index={step - 1} total={bands.length} state={req} sentSong={sentSong}
        onSend={onSend} onClose={() => setPanel(false)} />
    )}
    </>
  );
}
