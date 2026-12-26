'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { MerchItem } from '@/lib/event';
import { localGamePoints } from '@/lib/game';

const KINDS = ['All', 'Wallpaper', 'Sticker pack', 'Ringtone', 'AR frame', 'Badge'] as const;

/** The merch table. `children` is the page heading (server-rendered), shown beside the player's points. */
export function MerchGrid({ items, children }: { items: MerchItem[]; children?: React.ReactNode }) {
  const [tab, setTab] = useState<(typeof KINDS)[number]>('All');
  const [hasPass, setHasPass] = useState(false);
  const [claimed, setClaimed] = useState<Record<number, boolean>>({});
  const [points, setPoints] = useState<number | null>(null);

  useEffect(() => {
    try {
      setHasPass(JSON.parse(localStorage.getItem('gpc-passes') || '[]').length > 0);
      setClaimed(JSON.parse(localStorage.getItem('gpc-merch') || '{}'));
    } catch {}
    setPoints(localGamePoints());
  }, []);

  function claim(id: number) {
    const next = { ...claimed, [id]: true };
    setClaimed(next);
    try { localStorage.setItem('gpc-merch', JSON.stringify(next)); } catch {}
  }

  const shown = items.filter((m) => tab === 'All' || m.kind === tab);
  const pts = points ?? 0;

  return (
    <>
      <header className="wrap merch-head">
        <div className="merch-head-copy">{children}</div>
        <div className="merch-points" aria-live="polite">
          <span className="label">Your points</span>
          <span className="display merch-points-n">{points === null ? '—' : pts.toLocaleString('en-US')}</span>
          <Link className="u-link merch-points-link" href="/game/finish-the-line">Earn more in the game</Link>
        </div>
      </header>

      <section className="wrap merch-body" aria-label="Merch items">
        <div role="tablist" aria-label="Merch type" className="merch-filters">
          {KINDS.map((k) => (
            <button key={k} role="tab" aria-selected={tab === k} className="merch-filter" onClick={() => setTab(k)}>{k}</button>
          ))}
        </div>

        {!hasPass && (
          <div className="merch-nopass">
            <span>Register for the concert to unlock the free items.</span>
            <Link className="btn btn-sun" href="/register" data-magnetic>Get your pass</Link>
          </div>
        )}

        <div className="merch-grid">
          {shown.map((m) => {
            const got = !!claimed[m.id];
            const short = m.unlockPoints ? Math.max(m.unlockPoints - pts, 0) : 0;
            const locked = !!m.unlockAtGate || !hasPass || short > 0;
            const bangla = /[ঀ-৿]/.test(m.art);
            return (
              <article key={m.id} className="sleeve">
                <div className="sleeve-art" style={{ background: m.swatch, color: m.ink }}>
                  <span className="sleeve-ring" aria-hidden="true" />
                  <span className="mono sleeve-kind">{m.kind}</span>
                  <span className={`${bangla ? 'bn' : 'display'} sleeve-word`} aria-hidden="true">{m.art}</span>
                </div>
                <div className="sleeve-info">
                  <h2 className="sleeve-title">{m.title}</h2>
                  <p className="sleeve-detail">{m.detail}</p>
                  <div className="sleeve-foot">
                    <span className={`mono sleeve-unlock${got ? ' is-got' : ''}`}>
                      {m.unlockAtGate ? 'Unlocks at gate check-in'
                        : got ? 'Saved to your pass'
                        : m.unlockPoints ? (
                          short > 0 ? (
                            <>Unlocks at {m.unlockPoints} game points{hasPass && <><br /><Link href="/game/finish-the-line" className="u-link">{pts > 0 ? `${short} to go. Play` : 'Play the game'}</Link></>}</>
                          ) : `Unlocked with ${m.unlockPoints} game points`
                        )
                        : 'Free for GP pass holders'}
                    </span>
                    {got && m.file ? (
                      <a className="btn btn-paper sleeve-btn" href={m.file} download>Download</a>
                    ) : (
                      <button className={`btn sleeve-btn ${locked ? 'is-locked' : got ? 'btn-paper' : 'btn-sun'}`} disabled={locked || got} onClick={() => claim(m.id)}>
                        {locked ? 'Locked' : got ? 'Claimed' : 'Claim'}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </>
  );
}
