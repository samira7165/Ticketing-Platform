'use client';

// Player sign-in shared by Guess the Song and the music contest: a GP number verified by a one-time code.
import Link from 'next/link';
import { useState } from 'react';
import { gameApi, savePlayer, type PlayerSession } from '@/lib/player-client';
import { isGpNumber, normaliseBdNumber } from '@/lib/validate';

type Props = {
  onDone: (p: PlayerSession) => void;
  onCancel: () => void;
  passRequired?: boolean;
  /** Text under "Who's playing?": why the number is checked. */
  why?: string;
  heading?: string;
  verifyLabel?: string;
  className?: string;
};

/** GP number + OTP sign-in for games and the music contest (the same check as registration, without booking a night). */
export function PlayerSignIn({ onDone, onCancel, passRequired = false, why, heading = 'Who’s playing?', verifyLabel = 'Verify and play', className = 'gts-stage' }: Props) {
  const [name, setName] = useState('');
  const [gp, setGp] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'details' | 'code'>('details');
  const [devCode, setDevCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (passRequired) {
    return (
      <div className={className} style={{ display: 'grid', gap: 14, justifyItems: 'start' }}>
        <p className="display" style={{ fontSize: 30 }}>This game is for pass holders.</p>
        <p style={{ margin: 0, color: 'var(--muted-dark)' }}>Grab a free pass for any night on this phone, then come back to play.</p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Link className="btn btn-sun" href="/register">Get your pass</Link>
          <button className="btn btn-ghost-light" onClick={onCancel}>Back</button>
        </div>
      </div>
    );
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (name.trim().length < 2) return setError('Please enter your name.');
    if (!isGpNumber(gp)) return setError('Enter an 11-digit Grameenphone number starting 017 or 013.');
    setBusy(true);
    try {
      const r = await gameApi<{ devCode?: string }>('/player/otp/send', { name, gp });
      setDevCode(r.devCode ?? '');
      setStep('code');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const r = await gameApi<PlayerSession>('/player/otp/verify', { gp: normaliseBdNumber(gp), code });
      const p = { token: r.token, gp: r.gp, name: r.name };
      savePlayer(p);
      onDone(p);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={className} style={{ display: 'grid', gap: 16, maxWidth: 560 }}>
      <div>
        <p className="eyebrow" style={{ color: 'var(--sun)' }}>One quick check</p>
        <p className="display" style={{ fontSize: 30, marginTop: 8 }}>{step === 'details' ? heading : 'Enter your code'}</p>
        <p style={{ margin: '8px 0 0', color: 'var(--muted-dark)', lineHeight: 1.5 }}>
          {step === 'details'
            ? why ?? 'We send a one-time code to your GP number so every score on the leaderboard belongs to a real player. Already have a pass? Open this page on the phone you registered with.'
            : `We sent a 6-digit code to ${gp}. It expires in 5 minutes.`}
        </p>
      </div>
      {step === 'details' ? (
        <form onSubmit={send} style={{ display: 'grid', gap: 12 }}>
          <label className="field" style={{ color: 'var(--paper)' }}>Your name
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" maxLength={80} />
          </label>
          <label className="field" style={{ color: 'var(--paper)' }}>GP number
            <input className="input" value={gp} onChange={(e) => setGp(e.target.value)} inputMode="tel" autoComplete="tel" placeholder="017XXXXXXXX" />
          </label>
          {error && <p className="error" role="alert" style={{ color: '#FF9C8F' }}>{error}</p>}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button className="btn btn-sun" type="submit" disabled={busy}>{busy ? 'Sending…' : 'Send code'}</button>
            <button className="btn btn-ghost-light" type="button" onClick={onCancel}>Back</button>
          </div>
        </form>
      ) : (
        <form onSubmit={verify} style={{ display: 'grid', gap: 12 }}>
          <label className="field" style={{ color: 'var(--paper)' }}>6-digit code
            <input className="input" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" autoFocus />
          </label>
          {devCode && <p style={{ margin: 0, fontSize: 14, color: 'var(--sun)' }}>Dev mode code: {devCode}</p>}
          {error && <p className="error" role="alert" style={{ color: '#FF9C8F' }}>{error}</p>}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button className="btn btn-sun" type="submit" disabled={busy || code.length !== 6}>{busy ? 'Checking…' : verifyLabel}</button>
            <button className="btn btn-ghost-light" type="button" onClick={() => setStep('details')}>Change number</button>
          </div>
        </form>
      )}
    </div>
  );
}
