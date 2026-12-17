'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';

export function Nav() {
  const [menuOpen, setMenuOpen] = useState(false);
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
          <span className="logo-dot" aria-hidden="true">GP</span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="logo-mark" src="/brand/cholo-bangladesh-480.webp" width={480} height={263} alt="Cholo Bangladesh" />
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
          <Link className="link" href="/#days">Registration days</Link>
          <Link className="link" href="/merch">Merch</Link>
          <Link className="link" href="/lyrics">Lyrics</Link>
          <Link className="link" href="/game">Game</Link>
          <Link className="link" href="/going">I’m going</Link>
          <Link className="link" href="/poster">Poster</Link>
          <Link className="link" href="/moments">Moments</Link>
          <Link className="link" href="/contest">Contest</Link>
          <Link className="link" href="/requests">Request a song</Link>
        </div>
        <Link className="btn btn-sun nav-cta" href="/register">Get your pass</Link>
      </nav>
      <span className="nav-progress" aria-hidden="true" />
    </header>
  );
}
