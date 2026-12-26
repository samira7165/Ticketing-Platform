'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { rememberMode } from '@/lib/experience';

export function Nav() {
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = usePathname();
  // Marks the page you are on (and its sub-pages), so the menu can underline it.
  const here = (href: string) => (pathname === href || pathname.startsWith(href + '/') ? 'page' : undefined);
  const navRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const closeOnOutsidePress = (event: PointerEvent) => {
      if (event.target instanceof Node && !navRef.current?.contains(event.target)) setMenuOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsidePress);
    return () => document.removeEventListener('pointerdown', closeOnOutsidePress);
  }, [menuOpen]);

  return (
    <header className={menuOpen ? 'nav is-menu-open' : 'nav'}>
      <nav
        ref={navRef}
        className="wrap nav-inner"
        aria-label="Main"
        onBlur={(event) => {
          if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false);
        }}
        onClick={(event) => {
          if (event.target instanceof Element && event.target.closest('a')) setMenuOpen(false);
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || !menuOpen) return;
          event.preventDefault();
          setMenuOpen(false);
          toggleRef.current?.focus();
        }}
      >
        <Link href="/" className="logo">
          <span className="logo-gp" aria-hidden="true">GP</span>
          <span className="logo-name">Cholo Bangladesh</span>
        </Link>
        <button
          ref={toggleRef}
          className="nav-menu-toggle"
          type="button"
          aria-label="Menu"
          aria-expanded={menuOpen}
          aria-controls="main-nav-links"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span aria-hidden="true">{menuOpen ? '✕' : '☰'}</span>
        </button>
        <div className="nav-links" id="main-nav-links">
          <Link className="link" href="/#lineup">Line-up</Link>
          <Link className="link" href="/#doors">Doors</Link>
          <Link className="link" href="/merch" aria-current={here('/merch')}>Merch</Link>
          <Link className="link" href="/lyrics" aria-current={here('/lyrics')}>Lyrics</Link>
          <Link className="link" href="/game" aria-current={here('/game')}>Game</Link>
          <Link className="link" href="/going" aria-current={here('/going')}>I’m going</Link>
          <Link className="link" href="/poster" aria-current={here('/poster')}>Poster</Link>
          <Link className="link" href="/moments" aria-current={here('/moments')}>Moments</Link>
          <Link className="link" href="/contest" aria-current={here('/contest')}>Contest</Link>
          <Link className="link" href="/requests" aria-current={here('/requests')}>Request a song</Link>
          <Link className="link" href="/experience" onClick={() => rememberMode('immersive')}>Immersive</Link>
        </div>
        <Link className="btn btn-sun nav-cta" href="/register" data-magnetic>Get your pass</Link>
      </nav>
      <span className="nav-progress" aria-hidden="true" />
    </header>
  );
}
