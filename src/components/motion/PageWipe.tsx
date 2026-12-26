'use client';

// Page changes play a short --sun wipe where the browser supports view transitions (CSS in globals.css).
// Keyed on the path so only a route change makes an enter/exit pair. Updates inside a page
// (Suspense reveals, refreshes) have no animation.
import { ViewTransition } from 'react';
import { usePathname } from 'next/navigation';

export function PageWipe({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  return (
    <ViewTransition key={path} default="none" enter="sun-wipe" exit="page-out">
      {children}
    </ViewTransition>
  );
}
