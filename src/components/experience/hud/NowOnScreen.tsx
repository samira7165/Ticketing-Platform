'use client';

// 2 · Now on screen: the band on the arch, its members, one progress segment per band, and Previous / Next band.
import { memberCount, type Band } from '@/lib/event';
import { pad2 } from '@/lib/experience';
import { lineup, setHover, useLineup } from '../lineup/store';

const DOT = ['#19AAF8', '#FFD23F', '#3DDC84', '#FF6B8A', '#19D3F0', '#FFB27A'];
const initial = (name: string, i: number) => (/^\[/.test(name) ? String.fromCharCode(65 + i) : name.trim().charAt(0).toUpperCase());

export function NowOnScreen({ bands, band, showNav, available, onMember, onPrev, onNext }: {
  bands: Band[];
  /** Index of the band on the screen, or -1 before the first band. */
  band: number;
  showNav: boolean;
  available: Set<string>;
  /** Opens a member's card (and brings the band's members on stage). */
  onMember: (member: number) => void;
  onPrev: () => void;
  onNext: () => void;
}) {
  const b = band >= 0 ? bands[band] : null;
  useLineup();
  // A circle lights with its member on stage, and the other way round.
  const onStage = lineup.band === band;
  return (
    <section className="hud-glass hud-now" aria-label="Now on screen">
      <div aria-live="polite" aria-atomic="true">
        <p className="hud-label hud-now-row">
          <span>{b ? 'Now on screen' : 'Up next'}</span>
          <span>{pad2(Math.max(band, 0) + 1)} / {pad2(bands.length)} · Night 01</span>
        </p>
        <h2 className="hud-title hud-now-name">{(b ?? bands[0])?.name ?? 'Cholo Bangladesh'}</h2>
      </div>
      {b && (
        <div className="hud-members">
          <ul aria-label={`${b.name} members`}>
            {b.members.map((m, i) => (
              <li key={i} className={`hud-member${onStage && lineup.hover === i ? ' is-lit' : ''}`} style={{ background: DOT[i % DOT.length], zIndex: b.members.length - i }} data-tip={`${m.name} · ${m.role}`}>
                <button type="button" onClick={() => onMember(i)} aria-label={`${m.name}, ${m.role}`}
                  onPointerEnter={() => onStage && setHover(i)} onPointerLeave={() => onStage && setHover(-1)}
                  onFocus={() => onStage && setHover(i)} onBlur={() => onStage && setHover(-1)}>
                  {available.has(m.photo)
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={available.has(m.photo.replace(/\.png$/, '.webp')) ? m.photo.replace(/\.png$/, '.webp') : m.photo} alt="" />
                    : <span aria-hidden="true">{initial(m.name, i)}</span>}
                </button>
              </li>
            ))}
          </ul>
          <span className="hud-members-n">{memberCount(b.members)} members</span>
        </div>
      )}
      <ol className="hud-segs" aria-label={`Band ${Math.max(band, 0) + 1} of ${bands.length}`}>
        {bands.map((x, i) => <li key={x.id} className={i < band ? 'is-done' : i === band ? 'is-now' : ''} />)}
      </ol>
      {showNav && (
        <div className="hud-now-nav">
          <button type="button" className="hud-btn hud-outline" onClick={onPrev} disabled={band <= 0}>← Previous</button>
          <button type="button" className="hud-btn hud-paper" onClick={onNext}>{band < 0 ? 'First band →' : band >= bands.length - 1 ? 'Encore →' : 'Next band →'}</button>
        </div>
      )}
    </section>
  );
}
