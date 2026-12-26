'use client';

// The landing intro: a ticket tears along its dashed line and the halves fly apart to reveal the page.
// The animation itself is CSS (landing.css → .intro), so it runs from first paint without waiting for
// JavaScript. The boot script in app/layout.tsx decides before paint whether it plays (html[data-intro]):
// once per session, never with reduced motion. This component only records that it played and, when it's
// done, takes the overlay away. Without JavaScript the overlay never shows.
import { useEffect } from 'react';
import { MOTION } from '@/lib/motion-config';

export function IntroTear({ venue }: { venue: string }) {
  useEffect(() => {
    const root = document.documentElement;
    if (root.dataset.intro !== 'play') {
      // Came back to the page in the same session: no intro, no hero delay.
      delete root.dataset.intro;
      return;
    }
    try { sessionStorage.setItem('gpc-intro', '1'); } catch {}
    const t = setTimeout(() => { root.dataset.intro = 'done'; }, MOTION.intro.total * 1000 + 100);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="intro" aria-hidden="true">
      <div className="intro-ticket">
        <div className="intro-main">
          <p className="mono" style={{ margin: 0 }}>Admit one · Night 01</p>
          <p className="display" style={{ margin: '22px 0 0' }}>Cholo,<br />Bangladesh.</p>
          <p style={{ margin: '14px 0 0', fontSize: 14, fontWeight: 500 }}>{venue}</p>
        </div>
        <div className="intro-stub">
          <span className="mono">Tear here</span>
          <span className="mono">No. GPC-0001</span>
        </div>
      </div>
    </div>
  );
}
