'use client';

// Over the canvas while a band's members are on stage: a name label under each member (above the drummer), an
// invisible button over each body for the pointer and the keyboard, and a tooltip on hover. Positions come from the
// 3D scene every frame (lineup/store.ts) and are written straight to the DOM; React renders only when the band on
// stage or the hovered member changes. Loaded with the stage, after it shows.
import { useEffect, useLayoutEffect, useRef } from 'react';
import type { Band } from '@/lib/event';
import { lineup, setHover, useLineup } from './store';

const GAP = 8; // label ↔ feet (or head, for the drummer), in px
const ROWS = 3; // rows of labels under the front line, when neighbours would overlap

export default function LineupLayer({ bands, selected, onOpen }: {
  bands: Band[];
  /** The member whose card is open (current band), or -1. */
  selected: number;
  onOpen: (member: number) => void;
}) {
  useLineup();
  const band = lineup.band >= 0 ? bands[lineup.band] : null;
  const hits = useRef<(HTMLButtonElement | null)[]>([]);
  const labels = useRef<(HTMLDivElement | null)[]>([]);
  const widths = useRef<number[]>([]);
  const height = useRef(0);
  const tip = useRef<HTMLDivElement>(null);

  // The open card keeps its member lit on stage.
  useEffect(() => {
    lineup.selected = selected;
    return () => { lineup.selected = -1; };
  }, [selected]);

  // Label widths, measured once per band (fonts change them, so again when they finish loading).
  useLayoutEffect(() => {
    const measure = () => {
      widths.current = labels.current.map((el) => el?.offsetWidth ?? 0);
      height.current = Math.max(0, ...labels.current.map((el) => el?.offsetHeight ?? 0));
    };
    measure();
    void document.fonts?.ready.then(measure);
  }, [band]);

  useEffect(() => {
    if (!band) return;
    let id = 0;
    const tick = () => {
      id = requestAnimationFrame(tick);
      const screen = lineup.screen;
      // Front-row labels line up just under the lowest feet, left to right; one that would touch its neighbour
      // drops a row.
      const rows: number[] = new Array(ROWS).fill(-Infinity);
      const order = screen.map((s, i) => i).sort((a, b) => screen[a].x - screen[b].x);
      const base = Math.max(0, ...screen.filter((s) => !s.drums && s.shown > 0).map((s) => s.bottom)) + GAP;
      const row = height.current + 4;
      for (const i of order) {
        const s = screen[i];
        const hit = hits.current[i];
        const label = labels.current[i];
        if (!s || !hit || !label) continue;
        const on = s.shown > 0.02;
        hit.style.visibility = s.shown > 0.5 ? 'visible' : 'hidden';
        hit.style.transform = `translate(${s.x - s.half}px, ${s.top}px)`;
        hit.style.width = `${Math.max(24, s.half * 2)}px`;
        hit.style.height = `${Math.max(24, s.bottom - s.top)}px`;
        const w = widths.current[i] || 80;
        // Centred under the member, but never off the screen's edge.
        const left = Math.min(Math.max(4, s.x - w / 2), window.innerWidth - w - 4);
        let y: number;
        if (s.drums) {
          y = s.top - GAP - label.offsetHeight;
        } else {
          let r = rows.findIndex((right) => left > right + 6);
          if (r < 0) r = rows.indexOf(Math.min(...rows));
          rows[r] = left + w;
          y = base + r * row;
        }
        label.style.transform = `translate(${left}px, ${y}px)`;
        // The drummer's label makes way for the tooltip.
        label.style.opacity = on ? String(Math.min(1, s.shown) * (s.drums && lineup.hover === i ? 0 : 1)) : '0';
      }
      const h = lineup.hover;
      const t = tip.current;
      if (t) {
        const s = h >= 0 ? screen[h] : null;
        t.style.opacity = s && s.shown > 0.5 ? '1' : '0';
        if (s) t.style.transform = `translate(${s.x}px, ${s.top - 10}px) translate(-50%, -100%)`;
      }
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [band]);

  // Leaving the stage clears the hover, so nothing stays lit for the next band.
  useEffect(() => () => setHover(-1), [band]);

  if (!band) return null;
  const hovered = lineup.hover >= 0 ? band.members[lineup.hover] : null;
  // Tab goes left to right across the stage.
  const tabOrder = band.members.map((_, i) => i).sort((a, b) => (lineup.screen[a]?.order ?? a) - (lineup.screen[b]?.order ?? b));

  return (
    <div className="xp-lineup" role="group" aria-label={`${band.name} on stage`}>
      {tabOrder.map((i) => {
        const m = band.members[i];
        return (
          <button key={`h${i}`} ref={(el) => { hits.current[i] = el; }} type="button" className={`xp-member-hit${lineup.screen[i]?.drums ? ' is-back' : ''}`}
            aria-label={`${m.name}, ${m.role}`} aria-haspopup="dialog"
            onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(-1)}
            onFocus={() => setHover(i)} onBlur={() => setHover(-1)}
            onClick={() => onOpen(i)} />
        );
      })}
      {band.members.map((m, i) => (
        <div key={`l${i}`} ref={(el) => { labels.current[i] = el; }} className={`xp-member-label${lineup.hover === i ? ' is-lit' : ''}`} aria-hidden="true">
          <strong>{m.name}</strong>
          <span>{m.role}</span>
        </div>
      ))}
      <div ref={tip} className="xp-member-tip" aria-hidden="true">
        {hovered && <><strong>{hovered.name}</strong> · {hovered.role}</>}
      </div>
    </div>
  );
}
