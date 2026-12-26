'use client';

// Magnetic pull on primary buttons: any element with [data-magnetic] leans toward the cursor, at most
// MOTION.magnetMax px. Mouse and trackpad only; nothing on touch or with reduced motion. One listener
// for the whole site, so buttons rendered later (client navigation) work too.
import { useEffect } from 'react';
import { isFinePointer, loadMotion, MOTION, prefersReducedMotion, whenEngaged } from '@/lib/motion-config';

type Gsap = Awaited<ReturnType<typeof loadMotion>>['gsap'];

export function Magnetic() {
  useEffect(() => {
    if (!isFinePointer() || prefersReducedMotion()) return;
    let active: HTMLElement | null = null;
    let gsap: Gsap | null = null; // loaded on the first pointer move; until then the buttons simply don't pull
    const cancel = whenEngaged(() => { loadMotion().then((m) => { gsap = m.gsap; }); });

    const release = (el: HTMLElement) => gsap?.to(el, { x: 0, y: 0, duration: 0.4, ease: MOTION.stateEase }); // settles, no bounce

    const onMove = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest<HTMLElement>('[data-magnetic]') ?? null;
      if (active && active !== el) { release(active); active = null; }
      if (!el || !gsap) return;
      active = el;
      const r = el.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
      const dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
      gsap.to(el, { x: dx * MOTION.magnetMax, y: dy * MOTION.magnetMax, duration: 0.3, ease: 'power3.out' });
    };
    const onLeave = () => { if (active) { release(active); active = null; } };

    document.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    return () => {
      cancel();
      document.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
    };
  }, []);
  return null;
}
