'use client';

// Page changes cross-fade quickly where the browser supports view transitions (CSS in globals.css).
// Keyed on the path so only a route change makes an enter/exit pair. Updates inside a page
// (Suspense reveals, refreshes) have no animation.
import { ViewTransition } from 'react';
import { usePathname } from 'next/navigation';

export function PageWipe({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  return (
    <ViewTransition key={path} default="none" enter="page-in" exit="page-out">
      {children}
    </ViewTransition>
  );
}
