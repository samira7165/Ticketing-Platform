'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import type { Pass } from '@/lib/store';
import { maskNumber } from '@/lib/validate';

const GP_KEY = 'gpc-dev-gp';
const DEFAULT_KEY = 'gpc-dev-default'; // the DEV_TEST_GP this browser last saw

// DEV ONLY (rendered by layout.tsx when DEV_SKIP_REGISTRATION=true). Makes sure this browser has a test pass
// for every night, re-creates it on the server after a restart, and lets you switch to a fresh test number.
export function DevPass({ defaultGp = '' }: { defaultGp?: string }) {
  const [gp, setGp] = useState('');
  const [busy, setBusy] = useState(false);

  async function ensure(fresh: boolean) {
    setBusy(true);
    try {
      // Use DEV_TEST_GP when it's new or changed; "New test player" can still switch away from it until it changes again.
      const switched = !!defaultGp && localStorage.getItem(DEFAULT_KEY) !== defaultGp;
      localStorage.setItem(DEFAULT_KEY, defaultGp);
      const saved = fresh ? '' : switched ? defaultGp : localStorage.getItem(GP_KEY) || defaultGp;
      const r = await api<{ passes: Pass[] }>('/dev/test-pass', { gp: saved });
      const testGp = r.passes[0].gp;
      const before = localStorage.getItem('gpc-passes') || '[]';
      const others = (JSON.parse(before) as Pass[]).filter((p) => p.name !== 'Test Player');
      const after = JSON.stringify([...others, ...r.passes]);
      localStorage.setItem(GP_KEY, testGp);
      localStorage.setItem('gpc-passes', after);
      setGp(testGp);
      // Pages read passes once when they load, so reload when they changed.
      if (fresh || after !== before) location.reload();
    } catch {
      // dev helper: stay quiet if the route is off
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => { ensure(false); }, []);

  return (
    <div role="region" aria-label="Test mode" style={{ position: 'fixed', right: 12, bottom: 12, zIndex: 50, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', maxWidth: 'calc(100vw - 24px)', background: 'var(--sun)', color: 'var(--ink)', border: '2px solid var(--ink)', borderRadius: 16, padding: '8px 8px 8px 14px', fontSize: 13, fontWeight: 600, boxShadow: '0 8px 20px rgba(14, 17, 22, .2)' }}>
      <span>Test mode · no registration{gp && ` · ${maskNumber(gp)}`}</span>
      <button onClick={() => ensure(true)} disabled={busy} style={{ minHeight: 40, padding: '0 14px', borderRadius: 999, border: 0, background: 'var(--ink)', color: 'var(--paper)', fontWeight: 700, fontSize: 13 }}>
        New test player
      </button>
    </div>
  );
}
