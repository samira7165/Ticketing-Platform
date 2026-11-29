import Link from 'next/link';

export function Nav() {
  return (
    <header className="nav">
      <nav className="wrap nav-inner" aria-label="Main">
        <Link href="/" className="logo">
          <span className="logo-dot">GP</span>
          <span className="display" style={{ fontSize: 20 }}>Cholo Bangladesh</span>
        </Link>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 4 }}>
          <Link className="link" href="/#lineup">Line-up</Link>
          <Link className="link" href="/#days">Registration days</Link>
          <Link className="link" href="/merch">Merch</Link>
          <Link className="link" href="/lyrics">Lyrics</Link>
          <Link className="btn btn-sun" href="/register" style={{ marginLeft: 8, minHeight: 44, fontSize: 15 }}>Get your pass</Link>
        </div>
      </nav>
      <span className="nav-progress" aria-hidden="true" />
    </header>
  );
}
