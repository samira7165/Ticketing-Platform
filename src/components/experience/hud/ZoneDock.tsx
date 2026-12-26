'use client';

// 3 · Zone dock: one button per zone; the open zone is pressed.
import { Icon } from './icons';
import { ZONES, type ZoneId } from './zones';

export function ZoneDock({ active, onOpen }: { active: ZoneId | null; onOpen: (id: ZoneId) => void }) {
  return (
    <nav className="hud-glass hud-dock" aria-label="Zones">
      <ul>
        {ZONES.map((z) => (
          <li key={z.id}>
            <button type="button" className="hud-dock-btn" aria-pressed={active === z.id} onClick={() => onOpen(z.id)}>
              <Icon name={z.id} />
              <span>{z.label}</span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
