'use client';

// Scroll-driven motion for the landing page. The page itself is a server component; this wraps it and
// finds its pieces by [data-m] inside its own scope, so every tween and ScrollTrigger is cleaned up
// with the gsap.context in useLazyGSAP. Three tiers (lib/motion-config.ts → MQ):
//   full    – desktop with a mouse: Lenis smooth scroll, pinned chapters, scrubbing, parallax, cursor tilt
//   light   – touch, narrow or short screens: Lenis (touch stays native), no pinning, one-shot entrances
//   reduced – nothing moves; every element is already in its final state.
// The Crate (chapter 02) and IntroTear run their own timelines.
// GSAP, ScrollTrigger and Lenis load on the visitor's first scroll or pointer move (useLazyGSAP), so they never
// hold up the hero.
import { useEffect, useRef } from 'react';
import { loadMotion, MOTION, MQ, prefersReducedMotion, setLenis, useLazyGSAP, whenEngaged } from '@/lib/motion-config';

export function LandingMotion({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  // Lenis, synced to ScrollTrigger and driven by GSAP's ticker. Landing page only.
  useEffect(() => {
    if (prefersReducedMotion()) return;
    let dead = false;
    let stop: (() => void) | null = null;
    const cancel = whenEngaged(() => {
      Promise.all([loadMotion(), import('lenis')]).then(([{ gsap, ScrollTrigger }, { default: Lenis }]) => {
        if (dead) return;
        const lenis = new Lenis({ lerp: MOTION.lenisLerp, anchors: true });
        setLenis(lenis);
        lenis.on('scroll', ScrollTrigger.update);
        const tick = (t: number) => lenis.raf(t * 1000);
        gsap.ticker.add(tick);
        gsap.ticker.lagSmoothing(0);
        stop = () => {
          gsap.ticker.remove(tick);
          gsap.ticker.lagSmoothing(500, 33);
          lenis.destroy();
          setLenis(null);
        };
      });
    });
    return () => { dead = true; cancel(); stop?.(); };
  }, []);

  useLazyGSAP(({ gsap, ScrollTrigger, countUp }) => {
    const q = gsap.utils.selector(ref);
    const one = (sel: string) => q(sel)[0] as HTMLElement | undefined;
    const mm = gsap.matchMedia();

    // ── shared by full and light ──
    mm.add({ full: MQ.full, motion: MQ.motion }, (ctx) => {
      const full = !!ctx.conditions?.full;

      // Hero: the stubs drift up at different depths as the hero leaves.
      q('[data-m="stub-drift"]').forEach((el, i) => {
        gsap.to(el, {
          y: MOTION.stubParallax[i] * (full ? 1 : 0.5),
          ease: 'none',
          scrollTrigger: { trigger: one('[data-m="hero"]'), start: 'top top', end: 'bottom top', scrub: true },
        });
      });

      // Marquee: base speed plus scroll velocity; scrolling up runs it backwards.
      const track = one('[data-m="marquee"]');
      if (track) {
        track.classList.add('is-driven');
        let x = 0;
        let dir = -1;
        let boost = 0;
        // Half the track is one copy of the text. Measured on refresh, never per frame (that would force layout).
        let w = track.scrollWidth / 2;
        const st = ScrollTrigger.create({
          trigger: track,
          start: 'top bottom',
          end: 'bottom top',
          onRefresh: () => { w = track.scrollWidth / 2; },
          onUpdate: (self) => {
            dir = self.direction === 1 ? -1 : 1;
            boost = Math.min(Math.abs(self.getVelocity()) * MOTION.marqueeVelocity, 24);
          },
        });
        const tick = (_t: number, dt: number) => {
          if (!st.isActive) return;
          const f = dt / 16.67;
          boost *= 0.92 ** f;
          x += dir * (MOTION.marqueeBase + boost) * f;
          if (!w) return;
          if (x <= -w) x += w;
          if (x > 0) x -= w;
          gsap.set(track, { x });
        };
        gsap.ticker.add(tick);
        return () => { gsap.ticker.remove(tick); track.classList.remove('is-driven'); gsap.set(track, { clearProps: 'transform' }); };
      }
    });

    // ── chapter 01, 03, encore: the same timelines; pinned + scrubbed on desktop, played once elsewhere ──
    mm.add({ full: MQ.full, motion: MQ.motion }, (ctx) => {
      const full = !!ctx.conditions?.full;
      const restore: (() => void)[] = [];
      const pass = one('[data-m="pass"]');
      const name = one('[data-m="pass-name"]');
      const num = one('[data-m="pass-num"]');
      const qrCells = q('[data-m="qr"] [role="img"] > span');
      const stamp = one('[data-m="stamp"]');
      const steps = one('[data-m="steps"]');
      const stepEls = steps ? [...steps.children] as HTMLElement[] : [];
      const progress = one('[data-m="pass-progress"]');

      if (pass && name && num && stamp) {
        const nameText = name.dataset.text ?? name.textContent ?? '';
        const numText = num.dataset.text ?? num.textContent ?? '';
        const typed = { n: 0 };
        const unmasked = { n: 0 };
        const setName = () => { name.textContent = nameText.slice(0, Math.round(typed.n)) || '\u00a0'; };
        // Unmasking: every digit starts as a dot and resolves left to right.
        const setNum = () => {
          const k = Math.round(unmasked.n);
          num.textContent = [...numText].map((ch, i) => (i < k || !/\d/.test(ch) ? ch : '•')).join('');
        };
        const setStep = (i: number) => stepEls.forEach((el, j) => el.classList.toggle('is-on', j === i));

        const tl = gsap.timeline({ paused: !full, defaults: { ease: 'none' } });
        tl.to(typed, { n: nameText.length, duration: 1, onUpdate: setName, onStart: () => setStep(0) }, 0)
          .to(unmasked, { n: numText.length, duration: 1, onUpdate: setNum }, 1)
          .from(qrCells, { scale: 0, opacity: 0, transformOrigin: '50% 50%', duration: 0.3, stagger: { each: 0.7 / Math.max(qrCells.length, 1), from: 'start' } }, 2)
          .fromTo(stamp, { scale: 1.9, opacity: 0, rotation: -24 }, { scale: 1, opacity: 1, rotation: -14, duration: 0.6, ease: MOTION.stampEase }, 3.1)
          .to({}, { duration: 0.3 });
        if (progress) tl.fromTo(progress, { scaleX: 0 }, { scaleX: 1, duration: tl.duration() }, 0);
        setName();
        setNum();

        if (full) {
          steps?.classList.add('is-scrubbed');
          setStep(0);
          ScrollTrigger.create({
            trigger: pass,
            start: 'top top',
            end: `+=${MOTION.passPin}%`,
            pin: true,
            scrub: MOTION.scrub,
            animation: tl,
            refreshPriority: 3,
            onUpdate: (self) => setStep(Math.min(3, Math.floor(self.progress * 4.2))),
          });
        } else {
          tl.timeScale(2.6); // about 1.5 s on touch
          ScrollTrigger.create({ trigger: pass, start: 'top 60%', once: true, onEnter: () => tl.play() });
        }
        // Restore the plain text if this tier is torn down (resize into reduced motion, unmount).
        restore.push(() => { name.textContent = nameText; num.textContent = numText; steps?.classList.remove('is-scrubbed'); stepEls.forEach((el) => el.classList.remove('is-on')); });
      }

      // Chapter 03: rows slide up in sequence, bars fill from 0, numbers count up.
      const doors = one('[data-m="doors"]');
      const rows = q('[data-m="door"]');
      if (doors && rows.length) {
        const st = { trigger: doors, start: 'top 70%', once: true } as const;
        gsap.from(rows, { y: MOTION.offset.lg, opacity: 0, duration: MOTION.riseDuration, ease: MOTION.ease, stagger: MOTION.stagger, scrollTrigger: st });
        q('[data-m="door-bar"]').forEach((bar) => {
          gsap.from(bar, { scaleX: 0, duration: 1.2, ease: 'power2.out', delay: 0.3, scrollTrigger: st });
        });
        q('[data-m="count"]').forEach((el) => countUp(el, { scrollTrigger: st }));
      }

      // Encore: the headline settles from 0.92 to 1 as it arrives.
      const encore = one('[data-m="encore"]');
      if (encore) {
        gsap.fromTo(encore, { scale: MOTION.encoreFrom }, {
          scale: 1, ease: 'none',
          scrollTrigger: { trigger: encore, start: 'top 95%', end: 'top 45%', scrub: full ? MOTION.scrub : true },
        });
      }
      return () => restore.forEach((f) => f());
    });

    // ── desktop only: cursor tilt on the stubs, pinned horizontal row in chapter 04 ──
    mm.add(MQ.full, () => {
      const cleanups: (() => void)[] = [];
      const hero = one('[data-m="hero"]');
      const tilts = q('[data-m="stub-tilt"]');
      if (hero && tilts.length) {
        gsap.set(tilts, { transformPerspective: 900 });
        const rx = tilts.map((el) => gsap.quickTo(el, 'rotationX', { duration: 0.6, ease: 'power3.out' }));
        const ry = tilts.map((el) => gsap.quickTo(el, 'rotationY', { duration: 0.6, ease: 'power3.out' }));
        const move = (e: PointerEvent) => {
          const r = hero.getBoundingClientRect();
          const nx = (e.clientX - r.left) / r.width - 0.5;
          const ny = (e.clientY - r.top) / r.height - 0.5;
          tilts.forEach((_, i) => {
            const depth = 0.7 + i * 0.15;
            rx[i](-ny * 2 * MOTION.tiltMax * depth);
            ry[i](nx * 2 * MOTION.tiltMax * depth);
          });
        };
        const leave = () => tilts.forEach((_, i) => { rx[i](0); ry[i](0); });
        hero.addEventListener('pointermove', move);
        hero.addEventListener('pointerleave', leave);
        cleanups.push(() => { hero.removeEventListener('pointermove', move); hero.removeEventListener('pointerleave', leave); });
      }

      const back = one('[data-m="back"]');
      const row = one('[data-m="back-row"]');
      const viewport = row?.parentElement;
      const bar = one('[data-m="back-progress"]');
      if (back && row && viewport) {
        viewport.classList.add('is-pinned');
        const distance = () => Math.max(0, row.scrollWidth - viewport.clientWidth);
        gsap.to(row, {
          x: () => -distance(),
          ease: 'none',
          scrollTrigger: {
            trigger: back,
            start: 'top top',
            end: () => `+=${distance()}`,
            pin: true,
            scrub: MOTION.scrub,
            invalidateOnRefresh: true,
            refreshPriority: 1,
            onUpdate: (self) => { if (bar) gsap.set(bar, { scaleX: self.progress }); },
          },
        });
        cleanups.push(() => viewport.classList.remove('is-pinned'));
      }

      // Hand-off: the front stub (Gate C) lifts out of the hero and flies into chapter 01, where it lands as
      // the example pass. A fixed copy does the flying; it is placed between the stub's and the pass's
      // current positions every scroll update, so it follows both however the page moves. It fades into the
      // real pass over the last part of the flight, and the pass's pinned timeline (name, number, QR, stamp)
      // carries on from there. Scrolling back reverses all of it.
      const card = q('.stub')[2] as HTMLElement | undefined;
      const target = one('[data-m="pass-card"]');
      const passSection = one('[data-m="pass"]');
      const root = ref.current;
      if (card && target && passSection && root) {
        const ghost = card.cloneNode(true) as HTMLElement;
        ghost.classList.add('stub-ghost');
        ghost.setAttribute('aria-hidden', 'true');
        root.appendChild(ghost);
        const ease = gsap.parseEase(MOTION.handoff.ease);
        const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
        const drift = card.closest<HTMLElement>('[data-m="stub-drift"]');
        const driftY = () => (drift ? Number(gsap.getProperty(drift, 'y')) : 0);
        // Geometry is measured on refresh only, never per frame. Per frame the positions follow from the scroll
        // offset: the stub moves with the page plus its parallax drift (read from GSAP, not from layout); the
        // pass sits at a fixed offset inside its section, whose top reaches the viewport top at the flight's end.
        let geo: { ax: number; ay: number; bx: number; by: number; scale: number } | null = null;
        const measure = (scroll: number) => {
          const a = card.getBoundingClientRect();
          const b = target.getBoundingClientRect();
          const sec = passSection.getBoundingClientRect();
          geo = {
            ax: a.left + a.width / 2,
            ay: a.top + a.height / 2 + scroll - driftY(), // page y of the stub's centre, without the drift
            bx: b.left + b.width / 2,
            by: b.top + b.height / 2 - sec.top, // the pass's centre, from its section's top
            scale: target.offsetWidth / card.offsetWidth,
          };
          gsap.set(ghost, { width: card.offsetWidth });
        };
        const fly = (p: number, scroll: number, end: number) => {
          const land = gsap.utils.clamp(0, 1, (p - MOTION.handoff.fadeAt) / (1 - MOTION.handoff.fadeAt));
          card.style.opacity = p > 0 ? '0' : '';
          target.style.opacity = String(p >= 1 ? 1 : land);
          if (!geo || p <= 0 || p >= 1) { gsap.set(ghost, { autoAlpha: 0 }); return; }
          const e = ease(p);
          const arc = Math.sin(Math.PI * e);
          gsap.set(ghost, {
            autoAlpha: 1 - land,
            x: lerp(geo.ax, geo.bx, e),
            y: lerp(geo.ay - scroll + driftY(), end + geo.by - scroll, e) - arc * MOTION.handoff.lift,
            rotation: lerp(MOTION.handoff.fromRotation, 0, e) + arc * MOTION.handoff.spin,
            scale: lerp(1, geo.scale, e),
          });
        };
        gsap.set(ghost, { position: 'fixed', left: 0, top: 0, margin: 0, xPercent: -50, yPercent: -50, zIndex: 20, pointerEvents: 'none', autoAlpha: 0 });
        ScrollTrigger.create({
          trigger: passSection,
          start: 'top bottom',
          end: 'top top',
          onUpdate: (self) => fly(self.progress, self.scroll(), self.end),
          onRefresh: (self) => { measure(self.scroll()); fly(self.progress, self.scroll(), self.end); },
        });
        cleanups.push(() => { ghost.remove(); card.style.opacity = ''; target.style.opacity = ''; });
      }

      return () => cleanups.forEach((f) => f());
    });

    // Pins measure in page order (chapter 01 → crate → chapter 04, see refreshPriority), then everything else.
    // Fonts change line heights after first paint, so measure again once they have loaded.
    ScrollTrigger.sort();
    ScrollTrigger.refresh();
    document.fonts?.ready.then(() => ScrollTrigger.refresh());
  }, { scope: ref });

  return <div ref={ref} className="stage landing">{children}</div>;
}
