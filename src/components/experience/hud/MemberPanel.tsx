'use client';

// A band member's card, in the zone panel's place: opened by clicking a member on stage (or their circle in Now on
// screen). Photo, name, role, a short bio, and a song request to their band. Esc closes it (Experience.tsx).
import { useEffect, useRef } from 'react';
import type { Band } from '@/lib/event';
import { Icon } from './icons';

export function MemberPanel({ band, index, available, onClose, onRequest }: {
  band: Band;
  index: number;
  available: Set<string>;
  onClose: () => void;
  onRequest: () => void;
}) {
  const ref = useRef<HTMLElement>(null);
  const m = band.members[index];
  useEffect(() => { ref.current?.focus(); }, [band, index]);
  if (!m) return null;
  // A video member's poster frame, else their photo (the WebP copy when there is one).
  const still = m.video?.poster ?? m.photo;
  const webp = still.replace(/\.png$/, '.webp');
  const photo = available.has(webp) ? webp : available.has(still) ? still : null;
  return (
    <aside ref={ref} className="hud-glass hud-panel hud-person" role="dialog" aria-labelledby="hud-person-name" tabIndex={-1}>
      <div className="hud-panel-head">
        <p className="hud-label" style={{ color: band.color }}>{band.name} · {m.group ? `${m.group.people} members` : `${index + 1} of ${band.members.length}`}</p>
        <button type="button" className="hud-round hud-close" onClick={onClose} aria-label="Close the card"><Icon name="close" size={18} /></button>
      </div>
      <div className="hud-person-photo" style={{ ['--band' as string]: band.color }}>
        {photo
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={photo} alt="" />
          : <span aria-hidden="true">{m.name.replace(/^\[|\]$/g, '').trim().charAt(0).toUpperCase()}</span>}
      </div>
      <h2 id="hud-person-name" className="hud-title hud-panel-title">{m.name}</h2>
      <p className="hud-person-role">{m.role}</p>
      <p className="hud-lead">{m.bio ?? `${m.role} in ${band.name}.`}</p>
      <div className="hud-panel-foot">
        <button type="button" className="hud-btn hud-paper" onClick={onRequest}>Request a song from {band.name}</button>
      </div>
    </aside>
  );
}
