'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import { isBdMobile, isGpNumber, maskNumber, normaliseBdNumber } from '@/lib/validate';
import type { DayWithStatus, Pass } from '@/lib/store';
import { BandRow } from '@/components/BandLogos';
import { QrBlock } from '@/components/QrBlock';
import { PassArt } from '@/components/PassArt';
import { TicketConfetti } from '@/components/motion/TicketConfetti';
import { rememberMode } from '@/lib/experience';
import { gsap, MOTION, prefersReducedMotion, useGSAP } from '@/lib/motion';

type Step = 'form' | 'otp' | 'done';
type SendRes = { ok: true; expiresInSec: number; resendInSec: number; devCode?: string };

const TITLES: Record<Step, string> = { form: 'Get your pass.', otp: 'Check your phone.', done: "You're in." };
const STATUS_LABEL = { open: 'Open', upcoming: 'Upcoming', closed: 'Closed' } as const;

// Used on /register, and inside the immersive mode's overlay (/experience). There, onPass hears about the new pass
// (to send the song request that was waiting for it) and onClose replaces the links back to the home page.
export function RegisterFlow({ venue, bands = [], onPass, onClose }: {
  venue: string;
  bands?: string[];
  onPass?: (pass: Pass) => void;
  onClose?: () => void;
}) {
  const params = useSearchParams();
  const [days, setDays] = useState<DayWithStatus[] | null>(null);
  const [day, setDay] = useState<number | null>(Number(params.get('day')) || null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [gp, setGp] = useState('');
  const [sameAsPhone, setSameAsPhone] = useState(false);
  const [step, setStep] = useState<Step>('form');
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [devCode, setDevCode] = useState<string>();
  const [expiresAt, setExpiresAt] = useState(0);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [pass, setPass] = useState<Pass | null>(null);
  const otpRef = useRef<HTMLInputElement>(null);
  const passRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    api<{ days: DayWithStatus[] }>('/days').then((r) => {
      setDays(r.days);
      setDay((cur) => {
        const ok = r.days.find((d) => d.id === cur && d.status === 'open');
        return ok ? ok.id : r.days.find((d) => d.status === 'open')?.id ?? null;
      });
    }).catch(() => setError('Could not load registration days. Refresh to try again.'));
  }, []);

  useEffect(() => {
    if (step !== 'otp') return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    otpRef.current?.focus();
    return () => clearInterval(t);
  }, [step]);

  // The pass drops in on success.
  useGSAP(() => {
    if (step !== 'done' || !passRef.current) return;
    headRef.current?.focus();
    if (prefersReducedMotion()) return;
    gsap.from(passRef.current, { y: -140, rotation: -5, opacity: 0, duration: 0.75, ease: 'back.out(1.5)' });
    gsap.from(passRef.current.querySelector('.stamp'), { scale: 1.9, opacity: 0, duration: 0.5, delay: 0.55, ease: MOTION.stampEase });
  }, { dependencies: [step] });

  const gpValue = sameAsPhone ? phone : gp;
  const gpNorm = normaliseBdNumber(gpValue);
  const selectedDay = days?.find((d) => d.id === day);

  async function sendOtp() {
    setError('');
    if (!day || selectedDay?.status !== 'open') return setError(selectedDay?.status === 'closed' ? 'Registration is closed.' : 'Registration is not open yet.');
    if (name.trim().length < 2) return setError('Please enter your full name.');
    if (!isBdMobile(phone)) return setError('Enter a valid 11-digit contact number.');
    if (!isGpNumber(gpValue)) return setError('Enter an 11-digit Grameenphone number starting 017 or 013.');
    setBusy(true);
    try {
      const r = await api<SendRes>('/otp/send', { day, name, phone, gp: gpValue });
      setDevCode(r.devCode);
      setExpiresAt(Date.now() + r.expiresInSec * 1000);
      setResendAt(Date.now() + r.resendInSec * 1000);
      setNow(Date.now());
      setOtp('');
      setStep('otp');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    setError('');
    if (otp.length !== 6) return setError('Enter the 6-digit code.');
    setBusy(true);
    try {
      const r = await api<{ ok: true; pass: Pass }>('/otp/verify', { gp: gpValue, code: otp });
      setPass(r.pass);
      setStep('done');
      try {
        const saved = JSON.parse(localStorage.getItem('gpc-passes') || '[]');
        localStorage.setItem('gpc-passes', JSON.stringify([...saved.filter((p: Pass) => p.id !== r.pass.id), r.pass]));
      } catch {}
      onPass?.(r.pass);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const stepNum = step === 'form' ? 1 : step === 'otp' ? 2 : 3;
  const secsLeft = Math.max(0, Math.ceil((expiresAt - now) / 1000));
  const resendLeft = Math.max(0, Math.ceil((resendAt - now) / 1000));
  const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  return (
    <div className="reg-card">
      {step === 'done' && <TicketConfetti />}
      <div className="reg-head">
        <div className="reg-head-row">
          {onClose
            ? <button type="button" className="u-link reg-back" onClick={onClose}>← Back to the show</button>
            : <Link href="/" className="u-link reg-back">← Back</Link>}
          <span className="label">Step {String(stepNum).padStart(2, '0')} / 03</span>
        </div>
        <h1 ref={headRef} tabIndex={-1} className="display reg-title" aria-live="polite">{TITLES[step]}</h1>
        <div className="reg-progress" aria-hidden="true">
          {[1, 2, 3].map((i) => <span key={i} className={i <= stepNum ? 'is-on' : undefined} />)}
        </div>
      </div>

      {step === 'form' && (
        <form onSubmit={(e) => { e.preventDefault(); sendOtp(); }} className="reg-body" noValidate>
          <fieldset className="reg-nights">
            <legend className="label">Pick your night</legend>
            {!days ? (
              <p className="reg-night is-loading" aria-live="polite">Checking registration…</p>
            ) : days.map((d, i) => {
              const on = d.id === day;
              return (
                <button key={d.id} type="button" className={`reg-night${on ? ' is-on' : ''}${d.status !== 'open' ? ' is-off' : ''}`}
                  aria-pressed={on} disabled={d.status !== 'open'} onClick={() => setDay(d.id)}>
                  <span className="display reg-night-n">{String(i + 1).padStart(2, '0')}</span>
                  <span className="reg-night-t">
                    <strong>{d.concertDate && d.concertDate !== '[DATE]' ? `Concert · ${d.concertDate}` : d.label}</strong>
                    <span className="mono">{d.status === 'open' ? `${d.left.toLocaleString('en-US')} passes left` : d.status === 'closed' ? 'Registration closed' : 'Registration opens soon'}</span>
                  </span>
                  <span className={`pill pill-${d.status}`}>{STATUS_LABEL[d.status]}</span>
                </button>
              );
            })}
          </fieldset>
          <BandRow bands={bands} />

          <label className="field">Full name
            <input className="input" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
          </label>
          <label className="field">Contact number
            <input className="input" type="tel" inputMode="numeric" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" />
          </label>
          <div className="field">
            <label htmlFor="gp">Grameenphone number</label>
            <div className="input-gp">
              <span aria-hidden="true">GP</span>
              <input id="gp" type="tel" inputMode="numeric" value={gpValue} disabled={sameAsPhone} onChange={(e) => setGp(e.target.value)} placeholder="017XXXXXXXX" />
            </div>
            <label className="reg-check">
              <input type="checkbox" checked={sameAsPhone} onChange={(e) => setSameAsPhone(e.target.checked)} />
              Same as my contact number
            </label>
            <span className="reg-hint">The OTP will be sent to this number.</span>
          </div>

          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn btn-sun reg-submit" type="submit" disabled={busy}>
            {busy ? 'Sending…' : 'Send OTP to my GP number'}
          </button>
          <p className="reg-hint" style={{ textAlign: 'center' }}>One pass per GP number.</p>
        </form>
      )}

      {step === 'otp' && (
        <form onSubmit={(e) => { e.preventDefault(); verify(); }} className="reg-body">
          <p className="reg-lead">
            We sent a 6-digit code to <strong>{maskNumber(gpNorm)}</strong>.{' '}
            <span aria-live="polite">{secsLeft > 0 ? <>It expires in {mmss(secsLeft)}.</> : <>The code has expired.</>}</span>
          </p>
          <label className="field">Enter code
            <input ref={otpRef} className="input reg-otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="••••••" />
          </label>
          {devCode && <p className="reg-dev">Dev mode: your code is <strong className="mono">{devCode}</strong></p>}
          {error && <p className="error" role="alert">{error}</p>}
          <div className="reg-links">
            <button type="button" className="reg-link" onClick={() => { setStep('form'); setError(''); }}>Change number</button>
            <button type="button" className="reg-link" disabled={resendLeft > 0 || busy} onClick={sendOtp}>
              {resendLeft > 0 ? `Resend in ${mmss(resendLeft)}` : 'Resend code'}
            </button>
          </div>
          <button className="btn btn-sun reg-submit" type="submit" disabled={busy || secsLeft === 0}>
            {busy ? 'Checking…' : 'Verify and get my pass'}
          </button>
        </form>
      )}

      {step === 'done' && pass && (
        <div className="reg-body">
          <div ref={passRef} className="reg-pass on-paper">
            <PassArt id={pass.id} night={pass.day} height={92} radius="22px 22px 0 0" />
            <div className="reg-pass-main">
              <div className="reg-pass-top">
                <span className="label">Admit one</span>
                <span className="label">Night {String(pass.day).padStart(2, '0')}</span>
              </div>
              <p className="display reg-pass-name">{pass.name}</p>
              <p className="mono reg-pass-meta">{maskNumber(pass.gp)} · {venue}</p>
            </div>
            <div className="reg-pass-tear" />
            <div className="reg-pass-qr"><QrBlock seed={pass.id} /><span className="stamp">Verified</span></div>
            <p className="mono reg-pass-id">#{pass.id}</p>
          </div>
          <p className="reg-lead" style={{ textAlign: 'center' }}>A copy is on its way by SMS. Show this QR at the gate.</p>
          {onClose ? (
            <button type="button" className="btn btn-sun" onClick={onClose}>Back to the show</button>
          ) : (
            <nav className="reg-mode" aria-labelledby="reg-mode-q">
              <p id="reg-mode-q" className="reg-mode-q">How do you want to see the concert?</p>
              <Link className="reg-mode-opt is-xp" href="/experience" onClick={() => rememberMode('immersive')}>
                <span className="reg-mode-t">Immersive</span>
                <span className="reg-mode-s">Stand in the 3D crowd, watch each band take the stage and request songs.</span>
              </Link>
              <Link className="reg-mode-opt" href="/" onClick={() => rememberMode('normal')}>
                <span className="reg-mode-t">Normal site</span>
                <span className="reg-mode-s">Simple pages for the line-up, merch, lyrics and games. Lighter on data.</span>
              </Link>
              <p className="reg-mode-note">You can switch any time from the menu.</p>
            </nav>
          )}
        </div>
      )}
    </div>
  );
}
