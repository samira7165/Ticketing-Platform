// Band logos for the concert: a compact row of the line-up (the registration card).
// Logos come from lib/bands.ts; a band without a logo shows its name in the site font on a dark tile.
/* eslint-disable @next/next/no-img-element */
import { bandLogo } from '@/lib/bands';

function LogoTile({ name, className, sizes }: { name: string; className: string; sizes: 'mini' }) {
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
      <img src={b.logo} width={b.w} height={b.h} alt={name} loading="eager" decoding="async" />
    </span>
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
