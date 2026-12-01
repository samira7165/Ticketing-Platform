'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import { EVENT } from '@/lib/event';
import { isBdMobile, isGpNumber, maskNumber, normaliseBdNumber } from '@/lib/validate';
import type { DayWithStatus, Pass } from '@/lib/store';
import { QrBlock } from '@/components/QrBlock';
import { PassArt } from '@/components/PassArt';

type Step = 'form' | 'otp' | 'done';
type SendRes = { ok: true; expiresInSec: number; resendInSec: number; devCode?: string };

export function RegisterFlow() {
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

  const gpValue = sameAsPhone ? phone : gp;
  const gpNorm = normaliseBdNumber(gpValue);
  const selectedDay = days?.find((d) => d.id === day);

  async function sendOtp() {
    setError('');
    if (!day || selectedDay?.status !== 'open') return setError('Pick a night that is open for registration.');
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
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function restart() {
    const nextOpen = days?.find((d) => d.status === 'open' && d.id !== pass?.day);
    setDay(nextOpen?.id ?? null);
    setPass(null);
    setOtp('');
    setError('');
    setStep('form');
  }

  const stepNum = step === 'form' ? 1 : step === 'otp' ? 2 : 3;
  const secsLeft = Math.max(0, Math.ceil((expiresAt - now) / 1000));
  const resendLeft = Math.max(0, Math.ceil((resendAt - now) / 1000));
  const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  return (
    <div style={{ width: '100%', maxWidth: 460, background: 'var(--paper)', border: '2px solid var(--ink)', borderRadius: 28, overflow: 'hidden' }}>
      <div style={{ background: 'var(--ink)', color: 'var(--paper)', padding: '22px 24px 24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Link href="/" style={{ textDecoration: 'none', fontWeight: 600, fontSize: 15, padding: '10px 0' }}>← Back</Link>
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--muted-dark)' }}>Step {stepNum} of 3</span>
        </div>
        <h1 className="display" style={{ marginTop: 10, fontSize: 34 }}>
          {step === 'form' ? 'Get your pass' : step === 'otp' ? 'Check your phone' : "You're in!"}
        </h1>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, marginTop: 16 }} aria-hidden="true">
          {[1, 2, 3].map((i) => <span key={i} style={{ height: 6, borderRadius: 999, background: i <= stepNum ? 'var(--gp)' : '#3A404A' }} />)}
        </div>
      </div>

      {step === 'form' && (
        <form onSubmit={(e) => { e.preventDefault(); sendOtp(); }} style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 18 }} noValidate>
          <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="eyebrow" style={{ marginBottom: 10 }}>Pick your night</legend>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              {(days ?? [1, 2, 3].map((id) => ({ id, label: `Day ${id}`, status: 'upcoming' }) as DayWithStatus)).map((d) => {
                const on = d.id === day;
                const closed = d.status !== 'open';
                return (
                  <button key={d.id} type="button" disabled={closed} aria-pressed={on} onClick={() => setDay(d.id)}
                    style={{ minHeight: 64, borderRadius: 14, border: `2px solid ${closed ? '#CFC9BB' : 'var(--ink)'}`, background: closed ? 'var(--sand)' : on ? 'var(--ink)' : '#fff', color: closed ? '#5A606A' : on ? 'var(--paper)' : 'var(--ink)', padding: '8px 4px' }}>
                    <span style={{ display: 'block', fontWeight: 700, fontSize: 15 }}>{d.label}</span>
                    <span style={{ display: 'block', fontSize: 11, marginTop: 2 }}>{d.status === 'open' ? 'Open' : d.status === 'upcoming' ? 'Opens soon' : 'Closed'}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <label className="field">Full name
            <input className="input" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
          </label>
          <label className="field">Contact number
            <input className="input" type="tel" inputMode="numeric" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" />
          </label>
          <div className="field">
            <label htmlFor="gp">Grameenphone number</label>
            <div className="input-gp">
              <span>GP</span>
              <input id="gp" type="tel" inputMode="numeric" value={gpValue} disabled={sameAsPhone} onChange={(e) => setGp(e.target.value)} placeholder="017XXXXXXXX or 013XXXXXXXX" />
            </div>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 500, fontSize: 14, marginTop: 4, minHeight: 32 }}>
              <input type="checkbox" checked={sameAsPhone} onChange={(e) => setSameAsPhone(e.target.checked)} style={{ width: 18, height: 18 }} />
              Same as my contact number
            </label>
            <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--muted-2)' }}>The OTP will be sent to this number.</span>
          </div>

          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn btn-sun" type="submit" disabled={busy} style={{ minHeight: 56, fontSize: 17 }}>
            {busy ? 'Sending…' : 'Send OTP to my GP number'}
          </button>
          <p style={{ margin: 0, fontSize: 12, color: 'var(--muted-2)', textAlign: 'center' }}>One pass per GP number per night.</p>
        </form>
      )}

      {step === 'otp' && (
        <form onSubmit={(e) => { e.preventDefault(); verify(); }} style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 18 }}>
          <p style={{ margin: 0, fontSize: 16, lineHeight: 1.5, color: 'var(--muted)' }}>
            We sent a 6-digit code to <strong style={{ color: 'var(--ink)' }}>{maskNumber(gpNorm)}</strong>.{' '}
            {secsLeft > 0 ? <>It expires in {mmss(secsLeft)}.</> : <>The code has expired.</>}
          </p>
          <label className="field">Enter code
            <input ref={otpRef} className="input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="••••••"
              style={{ height: 72, textAlign: 'center', fontFamily: 'var(--display)', fontWeight: 800, fontSize: 34, letterSpacing: '0.4em', borderRadius: 16 }} />
          </label>
          {devCode && <p style={{ margin: 0, fontSize: 13, color: '#8A4B00', background: '#FFF4CC', padding: '8px 12px', borderRadius: 10 }}>Dev mode: your code is <strong>{devCode}</strong></p>}
          {error && <p className="error" role="alert">{error}</p>}
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <button type="button" onClick={() => { setStep('form'); setError(''); }} style={{ background: 'none', border: 0, padding: '12px 0', fontWeight: 600, fontSize: 14, textDecoration: 'underline' }}>Change number</button>
            <button type="button" disabled={resendLeft > 0 || busy} onClick={sendOtp} style={{ background: 'none', border: 0, padding: '12px 0', fontWeight: 600, fontSize: 14, color: resendLeft > 0 ? '#5A606A' : 'var(--ink)', textDecoration: resendLeft > 0 ? 'none' : 'underline' }}>
              {resendLeft > 0 ? `Resend in ${mmss(resendLeft)}` : 'Resend code'}
            </button>
          </div>
          <button className="btn btn-sun" type="submit" disabled={busy || secsLeft === 0} style={{ minHeight: 56, fontSize: 17 }}>
            {busy ? 'Checking…' : 'Verify and get my pass'}
          </button>
        </form>
      )}

      {step === 'done' && pass && (
        <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ background: 'var(--ink)', color: 'var(--paper)', borderRadius: 22, overflow: 'hidden' }}>
            <PassArt id={pass.id} night={pass.day} height={104} />
            <div style={{ padding: 22 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase' }}>Admit one · Day {pass.day}</span>
                <span style={{ background: 'var(--go)', color: 'var(--ink)', fontSize: 12, fontWeight: 700, padding: '5px 10px', borderRadius: 999 }}>Verified</span>
              </div>
              <p className="display" style={{ marginTop: 14, fontSize: 30 }}>{pass.name}</p>
              <p style={{ margin: '6px 0 0', fontSize: 14, color: 'var(--muted-dark)' }}>{maskNumber(pass.gp)} · {EVENT.venue}</p>
            </div>
            <div style={{ borderTop: '2px dashed #3A404A', margin: '0 16px' }} />
            <div style={{ padding: 20, display: 'flex', justifyContent: 'center' }}><QrBlock seed={pass.id} /></div>
            <p className="display" style={{ margin: '0 0 18px', textAlign: 'center', fontSize: 15, fontWeight: 700 }}>#{pass.id}</p>
          </div>
          <p style={{ margin: 0, fontSize: 14, color: 'var(--muted)', lineHeight: 1.5, textAlign: 'center' }}>A copy is on its way by SMS. Show this QR at the gate.</p>
          <Link className="btn btn-gp" href="/merch" style={{ minHeight: 54 }}>Grab free digital merch</Link>
          <button className="btn btn-ghost" onClick={restart} style={{ minHeight: 50, fontWeight: 600 }}>Register for another night</button>
        </div>
      )}
    </div>
  );
}
