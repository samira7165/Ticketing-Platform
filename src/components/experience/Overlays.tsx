'use client';

// The HTML layers over the concert: the ending card and the dialog focus helper. The request panel
// (RequestPanel.tsx) and the registration overlay (RegisterOverlay.tsx) load only when they open. Real buttons, at
// least 44 px, focus moves in and back out.
import { useEffect, type ReactNode, type RefObject } from 'react';
import Link from 'next/link';
import { rememberMode } from '@/lib/experience';

/** Moves focus into a dialog when it opens, keeps Tab inside it, and puts focus back where it was on close. */
export function useDialogFocus(open: boolean, ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!open || !ref.current) return;
    const before = document.activeElement as HTMLElement | null;
    const box = ref.current;
    const focusables = () => [...box.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])')];
    (box.querySelector<HTMLElement>('[data-autofocus]') ?? focusables()[0])?.focus();
    const trap = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const list = focusables();
      if (!list.length) return;
      const first = list[0];
      const last = list[list.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    box.addEventListener('keydown', trap);
    return () => { box.removeEventListener('keydown', trap); before?.focus?.(); };
  }, [open, ref]);
}

export type RequestState =
  | { status: 'idle' }
  | { status: 'sending' }
  | { status: 'sent'; night: number; song: string }
  | { status: 'error'; message: string };

export function EndingCard({ onGetPass, children }: { onGetPass: () => void; children?: ReactNode }) {
  return (
    <div className="xp-glass xp-ending" role="region" aria-labelledby="xp-end-title">
      <p className="label">Encore</p>
      <h2 id="xp-end-title" className="display xp-ending-title">Your night is waiting.</h2>
      <p className="xp-ending-copy">Free for Grameenphone customers. Register with your GP number and your pass lands on your phone.</p>
      <div className="xp-ending-actions">
        <button type="button" className="btn btn-sun" onClick={onGetPass} data-autofocus>Get your pass</button>
        <Link className="btn btn-ghost-light" href="/" onClick={() => rememberMode('normal')}>Switch to normal site</Link>
      </div>
      {children}
    </div>
  );
}
