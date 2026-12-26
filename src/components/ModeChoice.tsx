'use client';

// The choice between the normal site and the immersive experience, near the top of the home page. It remembers
// the last choice (lib/experience.ts → MODE_KEY) only to word itself; it never redirects anyone.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { MODE_KEY, rememberMode } from '@/lib/experience';

export function ModeChoice() {
  const [back, setBack] = useState(false);
  useEffect(() => {
    try { setBack(localStorage.getItem(MODE_KEY) === 'immersive'); } catch {}
  }, []);
  return (
    <Link href="/experience" className="mode-choice" onClick={() => rememberMode('immersive')}>
      <span className="mode-choice-tag mono">New · 3D</span>
      <span>{back ? 'Back to the experience' : 'Enter the experience'}</span>
      <span aria-hidden="true">→</span>
    </Link>
  );
}
