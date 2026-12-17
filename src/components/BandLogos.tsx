// Band logos for the concert: a wall for the line-up, a scrolling strip under the hero, and a small row.
// Logos come from lib/bands.ts; a band without a logo shows its name in the site font on a dark tile.
/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import { bandLogo } from '@/lib/bands';

function LogoTile({ name, className, sizes }: { name: string; className: string; sizes: 'wall' | 'chip' | 'mini' }) {
  const b = bandLogo(name);
  if (!b) {
    return (
      <span className={`${className} band-plain`} aria-label={name}>
        <span className="display">{name}</span>
      </span>
    );
  }
  return (
    <span className={className} style={{ background: b.bg }}>
      <img src={b.logo} width={b.w} height={b.h} alt={name} loading={sizes === 'wall' ? 'lazy' : 'eager'} decoding="async" />
    </span>
  );
}

/** The line-up as a wall of logo tiles, with a last tile that sends fans to get their pass. */
export function BandWall({ bands, registerLabel }: { bands: string[]; registerLabel: string }) {
  return (
    <ol className="band-wall">
      {bands.map((name, i) => (
        <li key={`${name}-${i}`} className="band-card rv" style={{ '--d': i % 4 } as React.CSSProperties}>
          <LogoTile name={name} className="band-tile" sizes="wall" />
          <span className="band-caption"><span className="band-num">{String(i + 1).padStart(2, '0')}</span>{name}</span>
        </li>
      ))}
      <li className="band-card band-card-cta rv" style={{ '--d': bands.length % 4 } as React.CSSProperties}>
        <Link href="/register" className="band-tile band-cta">
          <span className="band-cta-count">{bands.length} bands</span>
          <span className="display band-cta-title">One stage. One night.</span>
          <span className="band-cta-go">{registerLabel} →</span>
        </Link>
      </li>
    </ol>
  );
}

/** A strip of logos that scrolls with the page (ScrollFx drives [data-marquee]). Two copies make the loop seamless. */
export function BandStrip({ bands }: { bands: string[] }) {
  if (!bands.length) return null;
  return (
    <div className="band-strip" aria-label={`On stage: ${bands.join(', ')}`} role="img">
      <div className="band-strip-track marquee-track" data-marquee="rev" aria-hidden="true">
        {[0, 1].map((copy) => (
          <span key={copy} className="band-strip-set">
            {bands.map((name, i) => <LogoTile key={`${copy}-${i}`} name={name} className="band-chip" sizes="chip" />)}
          </span>
        ))}
      </div>
    </div>
  );
}

/** A compact row of logos, e.g. on the registration card. */
export function BandRow({ bands }: { bands: string[] }) {
  if (!bands.length) return null;
  return (
    <div className="band-row" role="img" aria-label={`On stage: ${bands.join(', ')}`}>
      {bands.map((name, i) => <LogoTile key={`${name}-${i}`} name={name} className="band-mini" sizes="mini" />)}
    </div>
  );
}
