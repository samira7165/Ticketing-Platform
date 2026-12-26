'use client';

// 4 · Zone panel: where line, title, close, a lead, item rows and one primary action. The content of each zone comes
// from ZoneContent.tsx (real data and APIs). Loaded only when a zone is first opened. Esc closes it (Hud.tsx).
import { useEffect, useRef, type ReactNode } from 'react';
import { useCam, whereWords } from './camera';
import { Icon } from './icons';
import { zoneById, type ZoneId } from './zones';
import { ZoneContent, type ZoneProps } from './ZoneContent';

export type Tone = 'go' | 'warn' | 'muted' | 'plain';
export type Row = { key: string; label: string; meta?: string; tag?: string; tone?: Tone };

function Where({ id }: { id: ZoneId }) {
  const cam = useCam();
  const z = zoneById(id);
  return <p className="hud-label hud-where" style={{ color: z.color }}>{id === 'request' ? z.place : <>{z.place} · {whereWords(cam, z)}</>}</p>;
}

export function ZonePanel({ id, onClose, ...props }: ZoneProps & { id: ZoneId; onClose: () => void }) {
  const ref = useRef<HTMLElement>(null);
  // Focus moves into the panel when it opens or switches zone.
  useEffect(() => { ref.current?.focus(); }, [id]);
  return (
    <aside ref={ref} className="hud-glass hud-panel" aria-labelledby="hud-panel-title" tabIndex={-1} key={id}>
      <div className="hud-panel-head">
        <div>
          <Where id={id} />
          <h2 id="hud-panel-title" className="hud-title hud-panel-title">{zoneById(id).title}</h2>
        </div>
        <button type="button" className="hud-round hud-close" onClick={onClose} aria-label="Close panel"><Icon name="close" size={18} /></button>
      </div>
      <ZoneContent id={id} {...props} />
    </aside>
  );
}

/** The body every zone shares: lead, rows (optionally selectable), primary button and a note. */
export function PanelBody({ lead, rows, empty, selected, onSelect, primary, note, status }: {
  lead: ReactNode;
  rows: Row[] | null;
  /** Shown when rows is an empty list. */
  empty?: string;
  selected?: string | null;
  onSelect?: (key: string) => void;
  primary: { label: string; onClick: () => void; disabled?: boolean };
  note?: ReactNode;
  status?: ReactNode;
}) {
  return (
    <>
      <p className="hud-lead">{lead}</p>
      <ul className="hud-rows" aria-busy={rows === null}>
        {rows === null && <li className="hud-row is-loading"><span>Loading…</span></li>}
        {rows?.length === 0 && empty && <li className="hud-row is-loading"><span>{empty}</span></li>}
        {rows?.map((r) => {
          const body = (
            <>
              <span className="hud-row-text"><strong>{r.label}</strong>{r.meta && <span>{r.meta}</span>}</span>
              {r.tag && <span className={`hud-tagchip is-${r.tone ?? 'plain'}`}>{r.tag}</span>}
            </>
          );
          return (
            <li key={r.key}>
              {onSelect
                ? <button type="button" className={`hud-row${selected === r.key ? ' is-on' : ''}`} aria-pressed={selected === r.key} onClick={() => onSelect(r.key)}>{body}</button>
                : <div className="hud-row">{body}</div>}
            </li>
          );
        })}
      </ul>
      <div className="hud-panel-foot">
        <div aria-live="polite" className="hud-status">{status}</div>
        <button type="button" className="hud-btn hud-sun hud-primary" onClick={primary.onClick} disabled={primary.disabled}>{primary.label}</button>
        {note && <p className="hud-note">{note}</p>}
      </div>
    </>
  );
}
