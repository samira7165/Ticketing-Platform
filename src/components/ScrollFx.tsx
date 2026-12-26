'use client';

// One small scroll/pointer runtime for the whole site. It never builds DOM: pages opt in with attributes.
//   .rv / .rv-wipe          reveal once when the element enters the viewport (adds .is-in). Delay: style --d (index).
//   [data-progress="exit"]  writes --p 0→1 while the element scrolls from the top of the viewport out of view.
//   [data-progress="pin"]   writes --p 0→1 across a tall section whose inner stage is position: sticky.
//   [data-progress="through"] writes --p 0→1 as the element passes a reading line at 70% of the viewport.
//   [data-progress="read"]  writes --p 0→1 as the element rises from 90% to 45% of the viewport (or as far as the page can scroll).
//   [data-progress="view"]  writes --p 0→1 across the element's whole pass through the viewport (0.5 = centred).
//   [data-marquee="rev"]    a marquee that runs the opposite way.
//   [data-rail]             horizontal snap rail: each child gets --near (1 = in focus) and --side (-1 / 1).
//   [data-stack]            sticky card deck: each child gets --cover (0→1 as the next card slides over it).
//   [data-stamp]            adds .is-stamped once on entry (the "You're in" stamp lands).
//   [data-parallax="0.3"]   depth: shifts the element (CSS translate) against the scroll, measured from its parent's
//                           centre. Positive = further away (drifts slower), negative = closer (moves faster).
//                           Half strength on narrow screens; add data-parallax-wide to skip them there.
// On narrow screens the root gets .nav-tuck while scrolling down, so the nav gets out of the way.
// Touch devices get tiny haptic ticks (Android; iOS ignores navigator.vibrate) after the first tap.
//   [data-marquee]          track speed follows scroll velocity and flips with scroll direction.
//   [data-tilt]             leans toward the pointer (fine pointers only).
//   [data-spot]             writes --mx / --my for a light that follows the pointer.
// The nav's progress line gets --scroll (0→1 page progress). Reduced motion: reveals only, no movement.
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

export function ScrollFx() {
  const pathname = usePathname();

  useEffect(() => {
    const root = document.documentElement;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
    const vh = () => window.innerHeight;
    const cleanups: (() => void)[] = [];
    let progressDirty = false; // client components (merch filter) add [data-progress] elements later

    // Reveals. Mark what is already on screen before hiding the rest, so nothing above the fold flickers.
    const revealEls = [...document.querySelectorAll<HTMLElement>('.rv, .rv-wipe')];
    for (const el of revealEls) {
      const r = el.getBoundingClientRect();
      if (r.top < vh() * 0.92 && r.bottom > 0) el.classList.add('is-in');
    }
    root.classList.add('fx');
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add('is-in');
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: '0px 0px -12% 0px' },
    );
    revealEls.forEach((el) => !el.classList.contains('is-in') && io.observe(el));
    cleanups.push(() => io.disconnect());

    // Client components mount reveal elements later (filters, tabs): pick those up too.
    const mo = new MutationObserver((records) => {
      progressDirty = true;
      for (const rec of records) {
        rec.addedNodes.forEach((n) => {
          if (!(n instanceof HTMLElement)) return;
          const found = n.matches('.rv, .rv-wipe') ? [n] : [...n.querySelectorAll<HTMLElement>('.rv, .rv-wipe')];
          for (const el of found) {
            const r = el.getBoundingClientRect();
            if (r.top < vh() && r.bottom > 0) requestAnimationFrame(() => el.classList.add('is-in'));
            else io.observe(el);
          }
        });
      }
    });
    mo.observe(document.body, { childList: true, subtree: true });
    cleanups.push(() => mo.disconnect());

    const coarse = matchMedia('(pointer: coarse)').matches;
    const buzz = (ms: number) => {
      if (!coarse || reduced || !('vibrate' in navigator)) return;
      if ((navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive === false) return;
      try { navigator.vibrate(ms); } catch {}
    };

    const stampIo = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.classList.add('is-stamped');
          stampIo.unobserve(e.target);
          setTimeout(() => buzz(18), 380); // when the stamp hits the paper
        }
      },
      { rootMargin: '0px 0px -25% 0px' },
    );
    document.querySelectorAll('[data-stamp]').forEach((el) => stampIo.observe(el));
    cleanups.push(() => stampIo.disconnect());

    if (reduced) {
      root.style.setProperty('--scroll', '0');
      return () => cleanups.forEach((f) => f());
    }

    let progressEls = [...document.querySelectorAll<HTMLElement>('[data-progress]')];
    const marquees = [...document.querySelectorAll<HTMLElement>('[data-marquee]')].map((el) => ({ el, x: 0, flip: el.dataset.marquee === 'rev' ? -1 : 1 }));
    let lastY = window.scrollY;
    let velocity = 0;
    let dir = 1;
    let raf = 0;
    let lastT = performance.now();
    let lastScroll = '';
    const navLine = document.querySelector<HTMLElement>('.nav-progress');
    const narrow = matchMedia('(max-width: 899px)');
    let tucked = false;
    let tuckTravel = 0;
    let torn = false;
    const rails = [...document.querySelectorAll<HTMLElement>('[data-rail]')].map((el) => ({ el, focus: -1 }));
    const stacks = [...document.querySelectorAll<HTMLElement>('[data-stack]')];
    let depthEls = [...document.querySelectorAll<HTMLElement>('[data-parallax]')];
    cleanups.push(() => root.classList.remove('nav-tuck'));
    cleanups.push(() => depthEls.forEach((el) => (el.style.translate = '')));

    const frame = (t: number) => {
      const dt = Math.min(64, t - lastT) / 16.67; // 1 = one 60fps frame
      lastT = t;
      const y = window.scrollY;
      const dy = y - lastY;
      lastY = y;
      velocity += (dy - velocity) * 0.12; // lerp: momentum, not raw jitter
      if (Math.abs(dy) > 0.5) dir = dy > 0 ? 1 : -1;

      // Nav tuck: hide after ~40px of downward travel, return on any real upward scroll.
      if (narrow.matches) {
        if (dy !== 0) tuckTravel = Math.sign(dy) === Math.sign(tuckTravel) ? tuckTravel + dy : dy;
        const want = y < 120 ? false : tuckTravel > 40 ? true : tuckTravel < -12 ? false : tucked;
        if (want !== tucked) { tucked = want; root.classList.toggle('nav-tuck', tucked); }
      } else if (tucked) { tucked = false; root.classList.remove('nav-tuck'); }

      // Page progress for the nav line. Written only when it changes, and on the line itself: a custom
      // property on <html> would restyle the whole document every frame.
      const max = root.scrollHeight - vh();
      const sc = max > 0 ? (y / max).toFixed(3) : '0';
      if (sc !== lastScroll) { lastScroll = sc; navLine?.style.setProperty('--scroll', sc); }

      if (progressDirty) {
        progressDirty = false;
        progressEls = [...document.querySelectorAll<HTMLElement>('[data-progress]')];
        depthEls = [...document.querySelectorAll<HTMLElement>('[data-parallax]')];
      }

      // Parallax: the parent does not move, so its centre is a steady reference for how far from mid-screen we are.
      for (const el of depthEls) {
        const host = el.parentElement;
        if (!host) continue;
        if (narrow.matches && el.hasAttribute('data-parallax-wide')) {
          if (el.style.translate) el.style.translate = '';
          continue;
        }
        const r = host.getBoundingClientRect();
        if (r.bottom < -300 || r.top > vh() + 300) continue;
        const speed = (Number(el.dataset.parallax) || 0.2) * (narrow.matches ? 0.5 : 1);
        const off = Math.max(-260, Math.min(260, -(r.top + r.height / 2 - vh() / 2) * speed));
        el.style.translate = `0 ${off.toFixed(1)}px`;
      }
      for (const el of progressEls) {
        const r = el.getBoundingClientRect();
        if (r.bottom < -50 || r.top > vh() + 50) continue;
        const mode = el.dataset.progress;
        let p: number;
        if (mode === 'through') p = Math.min(1, Math.max(0, (vh() * 0.7 - r.top) / r.height));
        else if (mode === 'read') {
          // Elements near the page end can never reach 45%: finish at the last position the page allows.
          const start = vh() * 0.9;
          const end = Math.max(vh() * 0.45, r.top - (max - y));
          p = start - end <= 1 ? 1 : Math.min(1, Math.max(0, (start - r.top) / (start - end)));
        } else if (mode === 'view') p = Math.min(1, Math.max(0, (vh() - r.top) / (vh() + r.height)));
        else {
          const span = mode === 'pin' ? r.height - vh() : r.height;
          p = span > 0 ? Math.min(1, Math.max(0, -r.top / span)) : 0;
        }
        el.style.setProperty('--p', p.toFixed(4));
        if (el.classList.contains('hero')) {
          // Tick once as the stub rips (matches --tear starting in globals.css).
          if (!torn && p > 0.2) { torn = true; buzz(10); } else if (torn && p < 0.1) torn = false;
        }
      }

      for (const rail of rails) {
        const el = rail.el;
        if (el.scrollWidth <= el.clientWidth + 1) continue; // desktop grid: nothing to do
        const rr = el.getBoundingClientRect();
        if (rr.bottom < 0 || rr.top > vh()) continue;
        const mid = rr.left + rr.width / 2;
        let best = 0, bestNear = -1;
        [...el.children].forEach((c, i) => {
          const cr = (c as HTMLElement).getBoundingClientRect();
          const d = (cr.left + cr.width / 2 - mid) / (cr.width + 14);
          const near = Math.max(0, 1 - Math.abs(d));
          (c as HTMLElement).style.setProperty('--near', near.toFixed(3));
          (c as HTMLElement).style.setProperty('--side', d < 0 ? '-1' : '1');
          if (near > bestNear) { bestNear = near; best = i; }
        });
        if (bestNear > 0.92 && best !== rail.focus) {
          if (rail.focus !== -1) buzz(6);
          rail.focus = best;
        }
      }

      for (const stack of stacks) {
        const sr = stack.getBoundingClientRect();
        if (sr.bottom < 0 || sr.top > vh()) continue;
        const cards = [...stack.children] as HTMLElement[];
        cards.forEach((c, i) => {
          const next = cards[i + 1];
          if (!next) return;
          const cr = c.getBoundingClientRect();
          const nr = next.getBoundingClientRect();
          const cover = Math.min(1, Math.max(0, (cr.bottom - nr.top) / Math.max(1, cr.height - 14)));
          c.style.setProperty('--cover', cover.toFixed(3));
        });
      }

      for (const m of marquees) {
        const half = m.el.scrollWidth / 2;
        if (!half) continue;
        const speed = (0.6 + Math.min(Math.abs(velocity) * 0.35, 9)) * dir * m.flip * dt;
        m.x = (m.x - speed) % half;
        if (m.x > 0) m.x -= half;
        m.el.style.transform = `translate3d(${m.x.toFixed(1)}px,0,0) skewX(${Math.max(-8, Math.min(8, -velocity * 0.25 * m.flip)).toFixed(2)}deg)`;
      }

      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    cleanups.push(() => cancelAnimationFrame(raf));

    if (finePointer) {
      // Pointer devices interpolate toward the pointer instead of snapping to it.
      for (const el of document.querySelectorAll<HTMLElement>('[data-tilt]')) {
        const maxDeg = Number(el.dataset.tilt) || 7;
        let tx = 0, ty = 0, cx = 0, cy = 0, id = 0;
        const host = el.parentElement ?? el;
        const tick = () => {
          cx += (tx - cx) * 0.1;
          cy += (ty - cy) * 0.1;
          el.style.transform = `perspective(900px) rotateX(${(-cy * maxDeg).toFixed(2)}deg) rotateY(${(cx * maxDeg).toFixed(2)}deg)`;
          id = Math.abs(tx - cx) + Math.abs(ty - cy) > 0.001 ? requestAnimationFrame(tick) : 0;
        };
        const move = (e: PointerEvent) => {
          const r = host.getBoundingClientRect();
          tx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
          ty = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
          if (!id) id = requestAnimationFrame(tick);
        };
        const leave = () => { tx = 0; ty = 0; if (!id) id = requestAnimationFrame(tick); };
        const area = el.closest<HTMLElement>('[data-spot]') ?? host;
        area.addEventListener('pointermove', move);
        area.addEventListener('pointerleave', leave);
        cleanups.push(() => { area.removeEventListener('pointermove', move); area.removeEventListener('pointerleave', leave); cancelAnimationFrame(id); el.style.transform = ''; });
      }

      for (const el of document.querySelectorAll<HTMLElement>('[data-spot]')) {
        let tx = 0.7, ty = 0.3, cx = 0.7, cy = 0.3, id = 0;
        const tick = () => {
          cx += (tx - cx) * 0.08;
          cy += (ty - cy) * 0.08;
          el.style.setProperty('--mx', `${(cx * 100).toFixed(2)}%`);
          el.style.setProperty('--my', `${(cy * 100).toFixed(2)}%`);
          id = Math.abs(tx - cx) + Math.abs(ty - cy) > 0.0005 ? requestAnimationFrame(tick) : 0;
        };
        const move = (e: PointerEvent) => {
          const r = el.getBoundingClientRect();
          tx = (e.clientX - r.left) / r.width;
          ty = (e.clientY - r.top) / r.height;
          if (!id) id = requestAnimationFrame(tick);
        };
        el.addEventListener('pointermove', move);
        cleanups.push(() => { el.removeEventListener('pointermove', move); cancelAnimationFrame(id); });
      }
    }

    return () => cleanups.forEach((f) => f());
  }, [pathname]);

  return null;
}
