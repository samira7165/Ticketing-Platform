'use client';

// Lenis on the inner pages, so the wheel glides there as it does on the landing page (which runs its own, tied to GSAP:
// LandingMotion.tsx). Mouse and trackpad only: touch keeps its native scroll. Not on the games, which use the wheel and
// keys themselves. Loads on the visitor's first scroll or pointer move, like the rest of the motion.
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { isFinePointer, MOTION, prefersReducedMotion, setLenis, whenEngaged } from '@/lib/motion-config';

export function SmoothScroll() {
  const path = usePathname();
  const on = path !== '/' && !path.startsWith('/game/');

  useEffect(() => {
    if (!on || prefersReducedMotion() || !isFinePointer()) return;
    let dead = false;
    let stop: (() => void) | null = null;
    const cancel = whenEngaged(() => {
      void import('lenis').then(({ default: Lenis }) => {
        if (dead) return;
        const lenis = new Lenis({ lerp: MOTION.lenisLerp, anchors: true, autoRaf: true, allowNestedScroll: true });
        setLenis(lenis);
        stop = () => { lenis.destroy(); setLenis(null); };
      });
    });
    return () => { dead = true; cancel(); stop?.(); };
  }, [on, path]);

  return null;
}
