'use client';

// 5 · Direction tags: the nearest off-screen zone on each side, at the screen edges. Updated from the camera store
// (about 4 times a second), so only this component re-renders.
import { bearing, useCam } from './camera';
import { ZONES, type Zone, type ZoneId } from './zones';

export function DirectionTags({ hideRight, onOpen }: { hideRight: boolean; onOpen: (id: ZoneId) => void }) {
  const cam = useCam();
  const best: Record<'left' | 'right', { z: Zone; dist: number } | null> = { left: null, right: null };
  for (const z of ZONES) {
    const { dist, angle } = bearing(cam, z);
    if (Math.abs(angle) < cam.hfov * 0.45) continue; // on screen
    const side = angle > 0 ? 'right' : 'left';
    if (!best[side] || dist < best[side]!.dist) best[side] = { z, dist };
  }
  const tag = (side: 'left' | 'right') => {
    const b = best[side];
    if (!b || (side === 'right' && hideRight)) return null;
    const m = `${Math.round(b.dist / 5) * 5 || 5} M`;
    return (
      <button type="button" className={`hud-glass hud-tag hud-tag-${side}`} onClick={() => onOpen(b.z.id)}
        aria-label={`${b.z.place}, ${m.toLowerCase()} to your ${side}. Open.`}>
        {side === 'left' && <span aria-hidden="true">←</span>}
        {side === 'right' && <span className="hud-tag-m">{m}</span>}
        <strong className="hud-tag-long">{b.z.place}</strong>
        <strong className="hud-tag-short">{b.z.short}</strong>
        {side === 'left' && <span className="hud-tag-m">{m}</span>}
        {side === 'right' && <span aria-hidden="true">→</span>}
      </button>
    );
  };
  return <>{tag('left')}{tag('right')}</>;
}
