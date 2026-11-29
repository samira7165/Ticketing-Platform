'use client';

// One small scroll/pointer runtime for the whole site. It never builds DOM: pages opt in with attributes.
//   .rv / .rv-wipe          reveal once when the element enters the viewport (adds .is-in). Delay: style --d (index).
//   [data-progress="exit"]  writes --p 0→1 while the element scrolls from the top of the viewport out of view.
//   [data-progress="pin"]   writes --p 0→1 across a tall section whose inner stage is position: sticky.
//   [data-marquee]          track speed follows scroll velocity and flips with scroll direction.
//   [data-tilt]             leans toward the pointer (fine pointers only).
//   [data-spot]             writes --mx / --my for a light that follows the pointer.
// The document gets --scroll (0→1 page progress). Reduced motion: reveals only, no movement.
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

    if (reduced) {
      root.style.setProperty('--scroll', '0');
      return () => cleanups.forEach((f) => f());
    }

    const progressEls = [...document.querySelectorAll<HTMLElement>('[data-progress]')];
    const marquees = [...document.querySelectorAll<HTMLElement>('[data-marquee]')].map((el) => ({ el, x: 0 }));
    let lastY = window.scrollY;
    let velocity = 0;
    let dir = 1;
    let raf = 0;
    let lastT = performance.now();

    const frame = (t: number) => {
      const dt = Math.min(64, t - lastT) / 16.67; // 1 = one 60fps frame
      lastT = t;
      const y = window.scrollY;
      const dy = y - lastY;
      lastY = y;
      velocity += (dy - velocity) * 0.12; // lerp: momentum, not raw jitter
      if (Math.abs(dy) > 0.5) dir = dy > 0 ? 1 : -1;

      const max = root.scrollHeight - vh();
      root.style.setProperty('--scroll', max > 0 ? (y / max).toFixed(4) : '0');

      for (const el of progressEls) {
        const r = el.getBoundingClientRect();
        if (r.bottom < -50 || r.top > vh() + 50) continue;
        const span = el.dataset.progress === 'pin' ? r.height - vh() : r.height;
        const p = span > 0 ? Math.min(1, Math.max(0, -r.top / span)) : 0;
        el.style.setProperty('--p', p.toFixed(4));
      }

      for (const m of marquees) {
        const half = m.el.scrollWidth / 2;
        if (!half) continue;
        const speed = (0.6 + Math.min(Math.abs(velocity) * 0.35, 9)) * dir * dt;
        m.x = (m.x - speed) % half;
        if (m.x > 0) m.x -= half;
        m.el.style.transform = `translate3d(${m.x.toFixed(1)}px,0,0) skewX(${Math.max(-8, Math.min(8, -velocity * 0.25)).toFixed(2)}deg)`;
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
