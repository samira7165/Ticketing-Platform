'use client';

// A one-off burst of small ticket-shaped confetti (at most MOTION.confetti.count pieces, no library).
// Mount it when something worth celebrating happens; it animates only transform and opacity, removes its
// pieces when done, and renders nothing with reduced motion.
import { useRef } from 'react';
import { gsap, MOTION, prefersReducedMotion, useGSAP } from '@/lib/motion';

const COLORS = ['var(--sun)', 'var(--gp)', 'var(--paper)', 'var(--go)', 'var(--coral)'];

export function TicketConfetti() {
  const ref = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    const host = ref.current;
    if (!host || prefersReducedMotion()) return;
    const { count, duration } = MOTION.confetti;
    const w = host.clientWidth;
    const pieces: HTMLSpanElement[] = [];
    for (let i = 0; i < Math.min(count, 60); i++) {
      const s = document.createElement('span');
      s.className = 'confetti-ticket';
      s.style.background = COLORS[i % COLORS.length];
      host.appendChild(s);
      pieces.push(s);
    }
    gsap.set(pieces, { x: w / 2, y: 120, rotation: () => gsap.utils.random(-40, 40), scale: () => gsap.utils.random(0.7, 1.2) });
    gsap.to(pieces, {
      x: () => w / 2 + gsap.utils.random(-w * 0.6, w * 0.6),
      y: () => gsap.utils.random(-140, 40),
      rotation: () => gsap.utils.random(-260, 260),
      duration: duration * 0.35,
      ease: 'power3.out',
    });
    gsap.to(pieces, {
      y: '+=520',
      opacity: 0,
      duration: duration * 0.65,
      delay: duration * 0.3,
      ease: 'power1.in',
      stagger: { each: 0.004, from: 'random' },
      onComplete: () => pieces.forEach((p) => p.remove()),
    });
    // Also on unmount or a re-run (StrictMode runs effects twice in development).
    return () => pieces.forEach((p) => p.remove());
  }, { scope: ref });

  return <div ref={ref} className="confetti" aria-hidden="true" />;
}
