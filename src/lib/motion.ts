'use client';

// GSAP for the Backstage pages, registered once, plus everything in motion-config.ts. Import from here when a
// component needs GSAP at first render (the register pass); use useLazyGSAP from motion-config.ts otherwise.
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { MOTION } from './motion-config';

let registered = false;
export function registerGsap() {
  if (registered || typeof window === 'undefined') return;
  gsap.registerPlugin(ScrollTrigger, useGSAP);
  registered = true;
}
registerGsap();

export { gsap, ScrollTrigger, useGSAP };
export * from './motion-config';

/** Animates a number inside an element from 0 to its final value (the element's text is the final value). */
export function countUp(el: HTMLElement, opts: { duration?: number; scrollTrigger?: ScrollTrigger.Vars } = {}) {
  const final = Number((el.textContent || '0').replace(/[^\d]/g, ''));
  if (!Number.isFinite(final) || final === 0) return null;
  const obj = { v: 0 };
  const show = () => { el.textContent = Math.round(obj.v).toLocaleString('en-US'); };
  show(); // starts at 0 (callers only use this below the fold)
  return gsap.to(obj, {
    v: final,
    duration: opts.duration ?? MOTION.countDuration,
    ease: 'power2.out',
    scrollTrigger: opts.scrollTrigger,
    onUpdate: show,
  });
}
