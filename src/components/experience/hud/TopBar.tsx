'use client';

// 1 · Top bar: logo pill (→ home), Normal site | Immersive switch, mute, Get your pass.
import Link from 'next/link';
import { rememberMode } from '@/lib/experience';
import { Icon } from './icons';
import { setMuted, useMuted } from './mute';

export function TopBar({ onGetPass }: { onGetPass: () => void }) {
  const muted = useMuted();
  return (
    <header className="hud-top">
      <Link href="/" className="hud-glass hud-brand" aria-label="Cholo Bangladesh home">
        <span className="hud-gp" aria-hidden="true">GP</span>
        <span className="hud-brand-name">Cholo Bangladesh</span>
      </Link>
      <nav className="hud-glass hud-switch" aria-label="Site version">
        <Link href="/" onClick={() => rememberMode('normal')}>Normal site</Link>
        <a href="/experience" aria-current="page" onClick={(e) => e.preventDefault()}>Immersive</a>
      </nav>
      <div className="hud-top-end">
        <button type="button" className="hud-glass hud-round hud-mute" onClick={() => setMuted(!muted)} aria-label={muted ? 'Unmute' : 'Mute'} aria-pressed={muted}>
          <Icon name={muted ? 'muted' : 'speaker'} size={20} />
        </button>
        <button type="button" className="hud-btn hud-sun hud-pass" onClick={onGetPass}>Get your pass</button>
      </div>
    </header>
  );
}
