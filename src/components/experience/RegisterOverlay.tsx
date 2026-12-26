'use client';

// Registration inside the experience: the site's own RegisterFlow (not a copy) in a full-screen dark overlay.
// Loaded only when it opens (next/dynamic in Experience.tsx), so its code stays out of the first load.
import { Suspense, useRef } from 'react';
import type { Pass } from '@/lib/store';
import { RegisterFlow } from '@/app/(public)/register/RegisterFlow';
import { useDialogFocus } from './Overlays';

export function RegisterOverlay({ venue, lineup, onPass, onClose }: { venue: string; lineup: string[]; onPass: (pass: Pass) => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useDialogFocus(true, ref);
  return (
    <div ref={ref} className="xp-register stage reg-page" role="dialog" aria-modal="true" aria-label="Get your pass">
      <Suspense fallback={null}>
        <RegisterFlow venue={venue} bands={lineup} onPass={onPass} onClose={onClose} />
      </Suspense>
    </div>
  );
}

