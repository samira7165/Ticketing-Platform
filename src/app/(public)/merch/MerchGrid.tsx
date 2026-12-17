'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { MerchItem } from '@/lib/event';
import { localGamePoints } from '@/lib/game';

const KINDS = ['All', 'Wallpaper', 'Sticker pack', 'Ringtone', 'AR frame', 'Badge'] as const;

export function MerchGrid({ items }: { items: MerchItem[] }) {
  const [tab, setTab] = useState<(typeof KINDS)[number]>('All');
  const [hasPass, setHasPass] = useState(false);
  const [claimed, setClaimed] = useState<Record<number, boolean>>({});
  const [points, setPoints] = useState(0);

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

  return (
    <section className="wrap" style={{ paddingBottom: 96 }}>
      <div role="tablist" aria-label="Merch type" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 28 }}>
        {KINDS.map((k) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            style={{ minHeight: 44, padding: '0 18px', borderRadius: 999, border: '2px solid var(--ink)', background: tab === k ? 'var(--ink)' : '#fff', color: tab === k ? 'var(--paper)' : 'var(--ink)', fontWeight: 600, fontSize: 15 }}>
            {k}
          </button>
        ))}
      </div>

      {!hasPass && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center', justifyContent: 'space-between', background: 'var(--ink)', color: 'var(--paper)', borderRadius: 20, padding: '20px 24px', marginBottom: 24 }}>
          <span style={{ fontWeight: 600 }}>Register for the concert to unlock the free items.</span>
          <Link className="btn btn-sun" href="/register">Get your pass</Link>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))', gap: 20 }}>
        {shown.map((m, i) => {
          const got = !!claimed[m.id];
          const short = m.unlockPoints ? Math.max(m.unlockPoints - points, 0) : 0;
          const locked = !!m.unlockAtGate || !hasPass || short > 0;
          return (
            <article key={m.id} className="card rv" data-progress="view" style={{ '--d': i % 3, overflow: 'hidden', display: 'flex', flexDirection: 'column', borderRadius: 22 } as React.CSSProperties}>
              <div style={{ height: 220, background: m.swatch, position: 'relative', display: 'flex', alignItems: 'flex-end', padding: 18 }}>
                <span className={`${m.art.match(/[ঀ-৿]/) ? 'bn' : 'display'} merch-art`} style={{ fontWeight: 800, fontSize: 44, lineHeight: 0.95, color: m.ink }}>{m.art}</span>
                <span style={{ position: 'absolute', top: 14, left: 14, background: 'var(--paper)', fontSize: 12, fontWeight: 700, padding: '6px 10px', borderRadius: 999 }}>{m.kind}</span>
              </div>
              <div style={{ padding: '18px 20px 20px', display: 'flex', flexDirection: 'column', gap: 6, flex: 1 }}>
                <p style={{ margin: 0, fontWeight: 700, fontSize: 18 }}>{m.title}</p>
                <p style={{ margin: 0, fontSize: 14, color: 'var(--muted-2)' }}>{m.detail}</p>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', paddingTop: 14, gap: 12 }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: m.unlockAtGate || (m.unlockPoints && short > 0) ? '#8A4B00' : got ? '#1F7A45' : 'var(--muted-2)' }}>
                    {m.unlockAtGate ? 'Unlocks at gate check-in'
                      : got ? 'Saved to your pass'
                      : m.unlockPoints ? (
                        short > 0 ? (
                          <>Unlocks at {m.unlockPoints} game points{hasPass && <><br /><Link href="/game/finish-the-line" style={{ color: 'inherit' }}>{points > 0 ? `${short} to go. Play` : 'Play the game'}</Link></>}</>
                        ) : `Unlocked with ${m.unlockPoints} game points`
                      )
                      : 'Free for GP pass holders'}
                  </span>
                  {got && m.file ? (
                    <a className="btn" href={m.file} download style={{ minHeight: 44, padding: '0 18px', background: 'var(--ink)', color: 'var(--paper)', fontSize: 14 }}>Download</a>
                  ) : (
                    <button className="btn" disabled={locked || got} onClick={() => claim(m.id)}
                      style={{ minHeight: 44, padding: '0 18px', fontSize: 14, background: locked ? 'var(--sand)' : got ? 'var(--ink)' : 'var(--sun)', color: locked ? '#5A606A' : got ? 'var(--paper)' : 'var(--ink)' }}>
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
  );
}
