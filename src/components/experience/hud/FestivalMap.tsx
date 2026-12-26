'use client';

// 6 · Festival map: a top-down sketch of the grounds from the real zone positions (zones.ts), with a button per
// zone and a live "You are here" dot from the camera store.
import { useCam } from './camera';
import { GROUNDS as G, ZONES, zoneById, type ZoneId } from './zones';

const W = 232;
const H = 160;
const PAD = 12;
const sx = (x: number) => PAD + ((x - G.x[0]) / (G.x[1] - G.x[0])) * (W - PAD * 2);
const sz = (z: number) => PAD + ((z - G.z[0]) / (G.z[1] - G.z[0])) * (H - PAD * 2);

function You() {
  const cam = useCam();
  const x = Math.min(Math.max(sx(cam.x), 6), W - 6);
  const y = Math.min(Math.max(sz(cam.z), 6), H - 6);
  return <span className="hud-you" style={{ left: x, top: y }} aria-hidden="true" />;
}

export function FestivalMap({ selected, onOpen }: { selected: ZoneId | null; onOpen: (id: ZoneId) => void }) {
  const c = G.crowd;
  const crowd = `${sx(-c.frontHalf)},${sz(c.front)} ${sx(c.frontHalf)},${sz(c.front)} ${sx(c.backHalf)},${sz(c.back)} ${sx(-c.backHalf)},${sz(c.back)}`;
  return (
    <div className="hud-map-box">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false">
        <rect width={W} height={H} rx="10" fill="#0c0d12" />
        <polygon points={crowd} fill="#1a1d27" stroke="#2c3040" />
        <rect x={sx(G.stage.x[0])} y={sz(G.stage.z[0])} width={sx(G.stage.x[1]) - sx(G.stage.x[0])} height={sz(G.stage.z[1]) - sz(G.stage.z[0])}
          fill="rgba(61,220,132,.14)" stroke="#3DDC84" strokeWidth="1.5" />
        <line x1={sx(0)} x2={sx(0)} y1={sz(G.runway.z[0])} y2={sz(G.runway.z[1])} stroke="#FF3355" strokeWidth="2.5" />
        <line x1={sx(-14)} x2={sx(14)} y1={sz(G.gateZ)} y2={sz(G.gateZ)} stroke="#F3EEE4" strokeWidth="2" strokeDasharray="5 4" opacity=".8" />
      </svg>
      {ZONES.map((z) => (
        <button key={z.id} type="button" className={`hud-pin${selected === z.id ? ' is-on' : ''}`}
          style={{ left: sx(z.x), top: sz(z.z), '--c': z.color } as React.CSSProperties}
          aria-label={`${z.place}: ${z.title}`} aria-pressed={selected === z.id} onClick={() => onOpen(z.id)} />
      ))}
      <You />
    </div>
  );
}

export function MapCaption({ selected }: { selected: ZoneId | null }) {
  return (
    <p className="hud-map-cap">
      You are in the crowd{selected && <> · <strong>{zoneById(selected).title}</strong> selected</>}
    </p>
  );
}
