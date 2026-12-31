'use client';

// The set list: the line-up as a crate of record cards. On desktop the section pins and
// scrolling flips the top card up and away to reveal the next; the counter follows. Prev/next buttons
// scroll to the matching card while pinned, and simply flip the cards everywhere else (touch: a short
// tween; reduced motion: an instant change). Without JavaScript the cards are a plain list.
import Image from 'next/image';
import { useRef, useState } from 'react';
import type { DayStatus } from '@/lib/store';
import { MOTION, MQ, scrollToY, useLazyGSAP } from '@/lib/motion-config';

/** photo: the band's cut-out group photo; ratio: its width ÷ height. */
export type CrateCard = { photo: { src: string; ratio: number } | null; name: string; headliner: boolean; next: string | null; logo: { src: string; w: number; h: number; bg: string } | null };

const TONES = ['crate-dark', 'crate-gp', 'crate-sun'] as const;
const pad = (n: number) => String(n).padStart(2, '0');

// Where a card sits in the stack when it is `s` places below the top.
const slot = (s: number) => ({ y: Math.min(s, 3) * 18, scale: 1 - Math.min(s, 3) * 0.045, opacity: s < 3 ? 1 : 0, yPercent: 0, rotation: 0, rotationX: 0 });

export function Crate({ cards, date, status, statusLabel }: { cards: CrateCard[]; date: string; status: DayStatus; statusLabel: string }) {
  const root = useRef<HTMLElement>(null);
  const stack = useRef<HTMLOListElement>(null);
  const [index, setIndex] = useState(0);
  const api = useRef<{ goTo: (i: number) => void }>({ goTo: () => {} });
  const n = cards.length;

  useLazyGSAP(({ gsap, ScrollTrigger }) => {
    const els = gsap.utils.toArray<HTMLElement>('.crate-card', stack.current);
    if (els.length < 2) return;
    stack.current?.classList.add('is-live');

    // One timeline: step i flips card i away and moves every card below it up one slot.
    const build = () => {
      els.forEach((el, j) => gsap.set(el, slot(j)));
      const tl = gsap.timeline({ paused: true, defaults: { ease: 'none', duration: 1 } });
      for (let i = 0; i < els.length - 1; i++) {
        // Pulled up out of the crate: it lifts and tips back, and only fades once it's out of view.
        tl.to(els[i], { yPercent: -150, rotation: -7, rotationX: 24, ease: 'power1.in' }, i)
          .to(els[i], { opacity: 0, duration: 0.15 }, i + 0.85);
        for (let j = i + 1; j < els.length; j++) tl.to(els[j], slot(j - i - 1), i);
      }
      return tl;
    };

    const mm = gsap.matchMedia();
    mm.add(MQ, (ctx) => {
      const { full, motion } = ctx.conditions ?? {};
      const tl = build();
      if (!full) {
        // Touch / small screens: a short tween per button press. Reduced motion: an instant change.
        api.current.goTo = (i) => {
          if (motion) tl.tweenTo(i, { duration: 0.55, ease: MOTION.stateEase });
          else tl.progress(i / (els.length - 1));
          setIndex(i);
        };
        return;
      }
      const perVh = Math.min(MOTION.crateFlipVh, MOTION.crateMaxVh / (els.length - 1));
      const st = ScrollTrigger.create({
        trigger: root.current,
        start: 'top top',
        end: () => `+=${(window.innerHeight * perVh * (els.length - 1)) / 100}`,
        pin: true,
        scrub: MOTION.scrub,
        animation: tl,
        invalidateOnRefresh: true,
        refreshPriority: 2, // below chapter 01's pin, above chapter 04's (LandingMotion.tsx)
        onUpdate: (self) => setIndex(Math.round(self.progress * (els.length - 1))),
      });
      api.current.goTo = (i) => scrollToY(st.start + ((st.end - st.start) * i) / (els.length - 1));
    });
  }, { scope: root, dependencies: [n] });

  const go = (i: number) => api.current.goTo(Math.max(0, Math.min(n - 1, i)));

  return (
    <section ref={root} className="chapter ch-crate on-paper" id="lineup" aria-labelledby="ch2-title">
      <div className="wrap crate-grid">
        <div className="crate-copy">
          <p className="label">The line-up</p>
          <h2 id="ch2-title" className="display h-chapter">{n > 1 ? `${n} bands. One night.` : 'One night. One stage.'}</h2>
          <p className="crate-hint">{n > 1 ? 'Keep scrolling to flip through the crate.' : 'The full line-up lands here soon.'}</p>
          {n > 1 && (
            <div className="crate-ctrl">
              <button type="button" className="btn btn-round" onClick={() => go(index - 1)} disabled={index === 0} aria-label="Previous band">←</button>
              <span className="crate-count" aria-live="polite" aria-atomic="true">
                <span className="sr-only">Band </span>{pad(index + 1)} / {pad(n)}
              </span>
              <button type="button" className="btn btn-round" onClick={() => go(index + 1)} disabled={index === n - 1} aria-label="Next band">→</button>
            </div>
          )}
        </div>

        <ol ref={stack} className="crate-stack">
          {(n ? cards : [{ photo: null, name: '[HEADLINER]', headliner: true, next: null, logo: null }]).map((c, i, all) => (
            <li key={`${c.name}-${i}`} className={`crate-card ${c.photo ? 'crate-live' : TONES[i % 3]}`} style={{ zIndex: all.length - i }}
              aria-current={i === index ? 'true' : undefined}>
              {c.photo && (
                <div className="crate-photo" aria-hidden="true" style={{ aspectRatio: c.photo.ratio }}>
                  <Image src={c.photo.src} alt="" fill sizes="(min-width: 1024px) 560px, 90vw" />
                </div>
              )}
              <div className="crate-top">
                <span className="label">{c.headliner ? 'Headliner' : `Set ${pad(i + 1)}`} · Night 01 · {date}</span>
                <span className={`pill pill-${status}`}>{statusLabel}</span>
              </div>
              <p className="display crate-name">{c.name}</p>
              <div className="crate-foot">
                <p className="crate-with">
                  <span className="mono">{c.next ? 'Then' : 'Closing the night'}</span>
                  {c.next ?? 'See you at the gate.'}
                </p>
                {c.logo && !c.photo && (
                  <span className="crate-logo" style={{ background: c.logo.bg }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={c.logo.src} width={c.logo.w} height={c.logo.h} alt="" loading="lazy" decoding="async" />
                  </span>
                )}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
