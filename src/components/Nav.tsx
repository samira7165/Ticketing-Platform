import Link from 'next/link';

export function Nav() {
  return (
    <header className="nav">
      <nav className="wrap nav-inner" aria-label="Main">
        <Link href="/" className="logo">
          <span className="logo-dot">GP</span>
          <span className="display" style={{ fontSize: 20 }}>Cholo Bangladesh</span>
        </Link>
        <div className="nav-links">
          <Link className="link" href="/#lineup">Line-up</Link>
          <Link className="link" href="/#days">Registration days</Link>
          <Link className="link" href="/merch">Merch</Link>
          <Link className="link" href="/lyrics">Lyrics</Link>
          <Link className="link" href="/game">Game</Link>
          <Link className="link" href="/contest">Contest</Link>
          <Link className="link" href="/requests">Request a song</Link>
        </div>
        <Link className="btn btn-sun nav-cta" href="/register">Get your pass</Link>
      </nav>
      <span className="nav-progress" aria-hidden="true" />
    </header>
  );
}
