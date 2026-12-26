'use client';

// Motion settings and helpers that don't need GSAP, so a page can import them without pulling GSAP
// into its first load. lib/motion.ts re-exports all of this next to gsap, ScrollTrigger and useGSAP.
// Every timing worth tuning lives in MOTION (see MOTION_NOTES.md).
import { useEffect, type RefObject } from 'react';
import type Lenis from 'lenis';

export const MOTION = {
  // Lenis smoothing (0 = none, 1 = instant). The reference site uses native scroll, so keep this light.
  lenisLerp: 0.12,
  // Intro: the ticket tears along its dashed line. Must stay ≤ 1.2 s. The animation is CSS
  // (landing.css → @keyframes intro-*); `total` must match it. Hero lines start at 0.85 s (html[data-intro]).
  intro: { total: 1.15 },
  // Tokens. Durations: micro (hover/press) 0.16 s, state change 0.24 s, section entrance riseDuration.
  // Offsets: how far things travel as they enter (px); reveals never travel more than lg.
  micro: 0.16,
  state: 0.24,
  offset: { sm: 8, md: 16, lg: 24 },
  // Entrances
  riseDuration: 0.8,
  stagger: 0.08,
  ease: 'expo.out', // ≈ cubic-bezier(.16, 1, .3, 1)
  stateEase: 'power3.out',
  // Hero
  stubParallax: [-60, -120, -180] as const, // px each stub drifts across the hero's exit
  tiltMax: 6, // degrees
  // Hero → chapter 01 (desktop): the front stub flies into the example pass's place over one screen of scroll.
  // lift = px the flight arcs upward at its middle; spin = extra degrees at the middle; the copy cross-fades
  // into the real pass from fadeAt (0–1) of the flight. fromRotation must match .stub-drift-2 .stub in landing.css.
  handoff: { ease: 'power2.inOut', lift: 80, spin: -8, fadeAt: 0.78, fromRotation: 7 },
  // Marquee: px per frame at rest, and how much scroll velocity adds
  marqueeBase: 0.6,
  marqueeVelocity: 0.012,
  // Pins (as % of the viewport height). Chapter 01: name, number, QR, stamp.
  passPin: 280,
  crateFlipVh: 90, // per card, capped by crateMaxVh for long line-ups
  crateMaxVh: 420,
  scrub: 0.6,
  stampEase: 'back.out(2.2)',
  // Chapter 03
  countDuration: 1.4,
  // Encore
  encoreFrom: 0.92,
  // Magnetic buttons
  magnetMax: 8,
  // Register success
  confetti: { count: 60, duration: 1.8 },
} as const;

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A device with a mouse or trackpad: cursor effects and heavy pinning only run here. */
export const isFinePointer = () =>
  typeof window !== 'undefined' && matchMedia('(hover: hover) and (pointer: fine)').matches;

/** gsap.matchMedia conditions shared by every landing animation. Use them together as one conditions object:
 *  `full` = a desktop with a mouse and a screen tall enough to pin (landing.css uses the same query);
 *  `motion` without `full` = the light tier (touch, small or short screens); `reduced` = no movement at all. */
export const MQ = {
  full: '(min-width: 900px) and (min-height: 760px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)',
  motion: '(prefers-reduced-motion: no-preference)',
  reduced: '(prefers-reduced-motion: reduce)',
} as const;

// The landing page's Lenis instance, so other pieces (the crate buttons) can scroll with it.
let lenis: Lenis | null = null;
export const setLenis = (l: Lenis | null) => { lenis = l; };

/** Scrolls to a page offset, through Lenis when it's running. */
export function scrollToY(y: number) {
  if (lenis) lenis.scrollTo(y, { duration: 0.9 });
  else window.scrollTo({ top: y, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
}

// ── Deferred GSAP ──
// The landing page and the site-wide magnetic buttons load GSAP (and Lenis) only once the visitor engages:
// the first scroll, wheel, touch, pointer move or key press (or straight away if the page opens scrolled or
// at an anchor), and then when the main thread is idle. Until then nothing needs to move: every element
// rests in its final, readable state in CSS, the hero lines and marquee are CSS animations, and the
// pinned layouts are plain CSS. So the first paint never waits for, or competes with, GSAP.
export type MotionLib = typeof import('./motion');
let motionLib: Promise<MotionLib> | null = null;
export const loadMotion = () => (motionLib ??= import('./motion'));

const ENGAGE = ['scroll', 'wheel', 'touchstart', 'pointermove', 'pointerdown', 'keydown'] as const;
let engaged: Promise<void> | null = null;
/** Resolves on the visitor's first scroll, wheel, touch, pointer move or key press. Shared by every caller. */
function engagement() {
  return (engaged ??= new Promise<void>((resolve) => {
    if (window.scrollY > 0 || location.hash) return resolve();
    const go = () => {
      ENGAGE.forEach((t) => window.removeEventListener(t, go, true));
      resolve();
    };
    ENGAGE.forEach((t) => window.addEventListener(t, go, { passive: true, capture: true }));
  }));
}

/** Runs `fn` once the visitor has engaged (see above) and the main thread is idle. Returns a cancel function. */
export function whenEngaged(fn: () => void) {
  let cancelled = false;
  let idle = 0;
  let id = 0;
  engagement().then(() => {
    if (cancelled) return;
    if ('requestIdleCallback' in window) idle = window.requestIdleCallback(fn, { timeout: 300 });
    else id = setTimeout(fn, 0) as unknown as number;
  });
  return () => {
    cancelled = true;
    if (idle) window.cancelIdleCallback(idle);
    if (id) clearTimeout(id);
  };
}

/** useGSAP, but GSAP is loaded when the visitor engages (see above). `setup` runs inside a gsap.context scoped to `scope`,
 *  so every tween, ScrollTrigger and matchMedia it creates is reverted on unmount or when a dependency
 *  changes; a function it returns runs then too. */
export function useLazyGSAP(
  setup: (m: MotionLib) => void | (() => void),
  { scope, dependencies = [] }: { scope?: RefObject<Element | null>; dependencies?: unknown[] } = {},
) {
  useEffect(() => {
    let dead = false;
    let revert: (() => void) | null = null;
    const cancel = whenEngaged(() => {
      loadMotion().then((m) => {
        if (dead) return;
        const ctx = m.gsap.context(() => setup(m), scope?.current ?? undefined);
        revert = () => ctx.revert();
      });
    });
    return () => { dead = true; cancel(); revert?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, dependencies);
}
