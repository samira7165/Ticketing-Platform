'use client';

// Immersive mode (/experience): the page shell around the 3D concert. Owns the story (scroll → step), the
// keyboard, free look, song requests and registration, and decides between the 3D scene and the simple version.
// Key handlers live here only, so nothing changes on the rest of the site.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { api } from '@/lib/api';
import { memberCount, type Band } from '@/lib/event';
import type { Pass } from '@/lib/store';
import { BRAND, makeStory, pad2, rememberMode, XP } from '@/lib/experience';
import { xp } from './state';
import { EndingCard, type RequestState } from './Overlays';
import type { ZoneId } from './hud/zones';
import type { ContentSong, Feature } from './hud/ZoneContent';
// The HUD shows once the stage is ready, so its code loads alongside the scene rather than before it.
const Hud = dynamic(() => import('./hud/Hud').then((m) => m.Hud), { ssr: false });
// The simple version only loads when it is used (reduced motion, no WebGL, ?view=simple).
const SimpleShow = dynamic(() => import('./SimpleShow').then((m) => m.SimpleShow), { ssr: false });

const StageScene = dynamic(() => import('./StageScene'), { ssr: false });
// Names and buttons over the band's members on stage, loaded with the stage.
const LineupLayer = dynamic(() => import('./lineup/LineupLayer'), { ssr: false });
const RegisterOverlay = dynamic(() => import('./RegisterOverlay').then((m) => m.RegisterOverlay), {
  ssr: false,
  loading: () => <div className="xp-register" role="status"><p className="mono">Loading…</p></div>,
});

type Mode = 'checking' | '3d' | 'simple';
type Sent = Record<string, { song: string; night: number }>;
const SENT_KEY = 'gpc-band-requests';

/** Why the simple version is shown instead of the 3D one, or null when 3D can run. */
function simpleReason(): string | null {
  if (new URLSearchParams(location.search).get('view') === 'simple') return 'Simple version.';
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return 'Simple version: reduced motion is on.';
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  if (memory && memory <= 2) return 'Simple version, to keep your phone cool.';
  try {
    const c = document.createElement('canvas');
    if (!(c.getContext('webgl2') || c.getContext('webgl'))) return 'Simple version: this browser has no 3D.';
  } catch {
    return 'Simple version: this browser has no 3D.';
  }
  return null;
}

function latestPass(): Pass | null {
  try {
    const list = JSON.parse(localStorage.getItem('gpc-passes') || '[]') as Pass[];
    return list.length ? [...list].sort((a, b) => b.createdAt - a.createdAt)[0] : null;
  } catch {
    return null;
  }
}

const isTyping = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));

export function Experience({ venue, lineup, bands: lineupBands, songs, available: onDisk }: { venue: string; lineup: string[]; bands: Band[]; songs: ContentSong[]; available: string[] }) {
  // Dev server only: ?members=test swaps in test line-ups (lineup/test-members.ts) before the scene mounts.
  const [test, setTest] = useState<{ bands: Band[]; files: string[] } | null>(null);
  const bands = test?.bands ?? lineupBands;
  const available = useMemo(() => (test ? [...onDisk, ...test.files] : onDisk), [onDisk, test]);
  // The story follows the line-up: a logo step and a members step per band. The scene reads it from xp.
  const story = useMemo(() => makeStory(bands.length), [bands.length]);
  const { steps: STEPS, firstBand: FIRST_BAND_STEP, ending: ENDING_STEP, simpleSteps: SIMPLE_STEPS } = story;
  const [mode, setMode] = useState<Mode>('checking');
  const [reason, setReason] = useState('');
  const [ready, setReady] = useState(false);
  const [step, setStep] = useState(0);
  const [look, setLook] = useState(false);
  const [panel, setPanel] = useState(false); // the simple version's request panel
  // The 3D HUD: the open zone panel, the zone picked on the map, and a feature open in full.
  const [zone, setZoneState] = useState<ZoneId | null>(null);
  const [selected, setSelected] = useState<ZoneId>('request');
  const [feature, setFeature] = useState<Feature | null>(null);
  const setZone = useCallback((id: ZoneId | null) => { setZoneState(id); if (id) { setSelected(id); setMemberState(null); } }, []);
  const [register, setRegister] = useState(false);
  const [req, setReq] = useState<RequestState>({ status: 'idle' });
  const [sent, setSent] = useState<Sent>({});
  const [announce, setAnnounce] = useState('');
  // The current band's member whose card is open (3D), or null.
  const [member, setMemberState] = useState<number | null>(null);
  const setMember = useCallback((i: number | null) => { setMemberState(i); if (i !== null) setZoneState(null); }, []);
  const pending = useRef<{ band: number; song: string } | null>(null);
  const stepRef = useRef(0);
  const availableSet = useMemo(() => new Set(available), [available]);
  // Intro title: the official logo above the stage for about 2.5 s after the stage appears, or until you scroll.
  const [intro, setIntro] = useState(true);
  const introLogo = BRAND.logo.find((p) => availableSet.has(p)) ?? null;
  useEffect(() => {
    if (!ready) return;
    const id = window.setTimeout(() => setIntro(false), 2500);
    return () => window.clearTimeout(id);
  }, [ready]);
  useEffect(() => { if (step > 0) setIntro(false); }, [step]);


  // Which band (if any) the visitor is on, in either version.
  const band = mode === 'simple'
    ? (step >= 1 && step <= bands.length ? step - 1 : -1)
    : (() => { const s = STEPS[step]; return s?.kind === 'members' ? s.band : -1; })();
  const ending = mode === 'simple' ? step === SIMPLE_STEPS - 1 : step === ENDING_STEP;

  // The scene mounts only after this (once the mode check below has run), so it always sees the line-up.
  useEffect(() => { xp.bands = bands; xp.story = story; }, [bands, story]);

  useEffect(() => {
    rememberMode('immersive');
    const why = simpleReason();
    const start = () => { setReason(why ?? ''); setMode(why ? 'simple' : '3d'); };
    if (process.env.NODE_ENV !== 'production' && new URLSearchParams(location.search).get('members') === 'test') {
      void import('./lineup/test-members').then((m) => { setTest(m.testBands(lineupBands)); start(); });
    } else start();
    try { setSent(JSON.parse(localStorage.getItem(SENT_KEY) || '{}')); } catch {}
  }, []);

  // Scroll → story (3D only). Gentle snapping to each step comes from CSS (experience.css).
  useEffect(() => {
    if (mode !== '3d') return;
    const html = document.documentElement;
    html.classList.add('xp-snap');
    const onScroll = () => {
      const max = html.scrollHeight - window.innerHeight;
      const f = max > 0 ? (window.scrollY / max) * (STEPS.length - 1) : 0;
      xp.stepF = f;
      const s = Math.min(STEPS.length - 1, Math.max(0, Math.round(f)));
      if (s !== stepRef.current) { stepRef.current = s; setStep(s); }
    };
    const onPointer = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      xp.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      xp.pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    const onLeave = () => { xp.pointer.x = 0; xp.pointer.y = 0; };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    window.addEventListener('pointermove', onPointer, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    return () => {
      html.classList.remove('xp-snap');
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      window.removeEventListener('pointermove', onPointer);
      document.documentElement.removeEventListener('pointerleave', onLeave);
    };
  }, [mode]);

  // Step → what the scene shows, and what screen readers hear.
  useEffect(() => {
    const prevBand = xp.band;
    const s = mode === 'simple' ? null : STEPS[step];
    xp.step = step;
    xp.band = band;
    xp.phase = ending ? 'ending' : s?.kind === 'members' ? 'members' : band >= 0 ? 'logo' : 'idle';
    if (ending) setAnnounce('Your night is waiting.');
    else if (band >= 0 && s?.kind === 'members') setAnnounce(`${bands[band].name} on stage: ${memberCount(bands[band].members)} members.`);
    else if (band >= 0) setAnnounce(`Band ${pad2(band + 1)} of ${pad2(bands.length)}: ${bands[band].name}.`);
    else setAnnounce(step === 0 ? 'You are in the crowd. Scroll to move closer to the stage.' : 'Walking towards the stage.');
    if (band < 0) setPanel(false);
    if (band !== prevBand) setMemberState(null); // the open card belongs to the band that just left
    setReq({ status: 'idle' });
  }, [step, band, ending, mode]);

  // Free look: the page stops scrolling and dragging orbits the stage.
  useEffect(() => {
    xp.orbiting = look;
    if (!look) return;
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = 'hidden';
    return () => { html.style.overflow = prev; };
  }, [look]);

  // The registration overlay covers everything; the story mustn't move underneath it.
  useEffect(() => {
    if (!register) return;
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = 'hidden';
    return () => { html.style.overflow = prev; };
  }, [register]);

  // Buttons and keys glide to a step: slow start, slow stop. CSS snapping is off meanwhile (the two would fight), and
  // the visitor's own wheel or finger always takes over.
  const glide = useRef(0);
  const stopGlide = useCallback(() => {
    if (!glide.current) return;
    cancelAnimationFrame(glide.current);
    glide.current = 0;
    document.documentElement.classList.add('xp-snap');
  }, []);
  useEffect(() => {
    if (mode !== '3d') return;
    const own = ['wheel', 'touchstart'] as const;
    own.forEach((n) => window.addEventListener(n, stopGlide, { passive: true }));
    return () => { own.forEach((n) => window.removeEventListener(n, stopGlide)); stopGlide(); document.documentElement.classList.remove('xp-snap'); };
  }, [mode, stopGlide]);

  const goTo = useCallback((target: number) => {
    if (mode === 'simple') { setStep(Math.max(0, Math.min(SIMPLE_STEPS - 1, target))); return; }
    const t = Math.max(0, Math.min(STEPS.length - 1, target));
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const to = (t / (STEPS.length - 1)) * max;
    const from = window.scrollY;
    stopGlide();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || Math.abs(to - from) < 2) { window.scrollTo({ top: to, behavior: 'instant' }); return; }
    document.documentElement.classList.remove('xp-snap');
    const start = performance.now();
    const frame = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - start) / (XP.glide * 1000)));
      const e = p < 0.5 ? 4 * p * p * p : 1 - (2 - 2 * p) ** 3 / 2;
      window.scrollTo({ top: from + (to - from) * e, behavior: 'instant' });
      if (p < 1) glide.current = requestAnimationFrame(frame);
      else stopGlide();
    };
    glide.current = requestAnimationFrame(frame);
  }, [mode, SIMPLE_STEPS, STEPS.length, stopGlide]);

  // Keyboard (this page only): Space / ↓ next, ↑ previous, L look around, Esc closes panels.
  useEffect(() => {
    if (mode === 'checking') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (register) return; // RegisterFlow's own fields; the overlay has its own close button
        if (feature) { setFeature(null); e.preventDefault(); return; }
        if (member !== null) { setMemberState(null); e.preventDefault(); return; }
        if (panel) { setPanel(false); e.preventDefault(); return; }
        if (zone) { setZone(null); e.preventDefault(); return; }
        if (look) { setLook(false); e.preventDefault(); }
        return;
      }
      if (register || panel || feature || isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      const onButton = e.target instanceof HTMLElement && e.target.closest('button, a');
      if (look && mode === '3d') {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { xp.drag.az += (e.key === 'ArrowLeft' ? -1 : 1) * 12; e.preventDefault(); return; }
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { xp.drag.el += (e.key === 'ArrowUp' ? 1 : -1) * 6; e.preventDefault(); return; }
      }
      if ((e.key === ' ' && !onButton) || e.key === 'ArrowDown') { e.preventDefault(); if (!look) goTo(stepRef.current + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (!look) goTo(stepRef.current - 1); }
      else if ((e.key === 'l' || e.key === 'L') && mode === '3d') { e.preventDefault(); setLook((v) => !v); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, register, panel, feature, member, zone, look, goTo, setZone]);

  useEffect(() => { if (mode === 'simple') stepRef.current = step; }, [mode, step]);

  // ── Song requests ──
  const recordSent = (bandId: string, song: string, night: number) => {
    setSent((cur) => {
      const next = { ...cur, [bandId]: { song, night } };
      try { localStorage.setItem(SENT_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  };

  const sendRequest = useCallback(async (bandIndex: number, song: string, pass?: Pass) => {
    const p = pass ?? latestPass();
    if (!p) {
      pending.current = { band: bandIndex, song };
      setRegister(true);
      return;
    }
    const b = bands[bandIndex];
    setReq({ status: 'sending' });
    try {
      await api<{ ok: true; requestId: string }>('/song-request', { gp: p.gp, passId: p.id, bandId: b.id, song });
      recordSent(b.id, song, p.day);
      setReq({ status: 'sent', night: p.day, song });
    } catch (e) {
      setReq({ status: 'error', message: (e as Error).message });
    }
  }, [bands]);

  const onPass = useCallback((pass: Pass) => {
    const waiting = pending.current;
    pending.current = null;
    if (waiting) void sendRequest(waiting.band, waiting.song, pass);
  }, [sendRequest]);

  // ── Free look dragging ──
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const onDown = (e: React.PointerEvent) => { drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY }; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    xp.drag.az += (e.clientX - d.x) * XP.orbit.speed;
    xp.drag.el += (e.clientY - d.y) * XP.orbit.speed * 0.6;
    d.x = e.clientX;
    d.y = e.clientY;
  };
  const onUp = () => { drag.current = null; };

  const current = band >= 0 ? bands[band] : null;
  const showLoader = mode === 'checking' || (mode === '3d' && !ready);

  const endingCard = <EndingCard onGetPass={() => setRegister(true)} />;

  return (
    <div className={`xp xp--${mode}${look ? ' is-looking' : ''}`}>
      <p className="sr-only" aria-live="polite" aria-atomic="true">{announce}</p>

      {mode === '3d' && (
        <>
          <div className="xp-canvas"><StageScene available={available} onReady={() => setReady(true)} /></div>
          {ready && (
            <div className={`xp-intro${intro && !look ? '' : ' is-gone'}`} aria-hidden="true">
              {introLogo ? <img src={introLogo} alt="" width={480} height={263} /> : <p className="xp-intro-text">চলো বাংলাদেশ</p>}
            </div>
          )}
          {look && (
            <div className="xp-drag" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
              aria-label="Drag to look around the stage. Arrow keys work too." role="application" />
          )}
          {/* The scroll story: one screen per step. Each section names its step for screen readers. */}
          <div className="xp-steps">
            {STEPS.map((s) => (
              <section key={s.index} className="xp-step" aria-label={
                s.kind === 'arrival' ? 'In the crowd' : s.kind === 'walk' ? 'Walking to the stage'
                  : s.kind === 'ending' ? 'The front barrier' : `${bands[s.band].name} and its members`}>
                {s.kind === 'members' && (
                  <p className="sr-only">{bands[s.band].members.map((m) => `${m.name}, ${m.role}`).join('; ')}</p>
                )}
              </section>
            ))}
          </div>

          {ready && !look && <LineupLayer bands={bands} selected={member ?? -1} onOpen={setMember} />}
          {look && <p className="xp-look-hint mono">Drag to look around</p>}
          {ready && (
            <Hud bands={bands} band={band} step={step} ending={ending} look={look} behind={register || !!feature} available={availableSet} songs={songs}
              zone={zone} selected={selected} feature={feature} onCloseFeature={() => setFeature(null)} req={req} sentSong={current ? sent[current.id]?.song ?? null : null}
              onZone={setZone} onFeature={setFeature} onLook={() => setLook((v) => !v)} onGetPass={() => setRegister(true)}
              onSend={(song) => sendRequest(band, song)}
              goBand={(b) => goTo(b < 0 ? 0 : b >= bands.length ? ENDING_STEP : FIRST_BAND_STEP + b)}
              member={member} onMember={setMember} />
          )}
          {ending && !look && <div className="xp-ending-wrap">{endingCard}</div>}
        </>
      )}

      {mode === 'simple' && (
        <SimpleShow step={step} bands={bands} available={availableSet} reason={reason} ending={endingCard}
          panel={panel} setPanel={setPanel} req={req} sentSong={current ? sent[current.id]?.song ?? null : null} onSend={(song) => sendRequest(band, song)}
          onPrev={() => setStep((v) => Math.max(0, v - 1))} onNext={() => setStep((v) => Math.min(SIMPLE_STEPS - 1, v + 1))} />
      )}


      {register && (
        <RegisterOverlay venue={venue} lineup={lineup} onPass={onPass} onClose={() => { setRegister(false); pending.current = null; }} />
      )}

      {showLoader && (
        <div className="xp-loading" role="status">
          <p className="mono">Loading the stage…</p>
        </div>
      )}
      <noscript>
        <div className="xp-loading"><p>The experience needs JavaScript. <a className="u-link" href="/">Go to the normal site</a></p></div>
      </noscript>
    </div>
  );
}
