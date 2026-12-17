'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Content, EventInfo, NightInfo } from '@/lib/content';

type Call = <T>(path: string, body?: unknown) => Promise<T>;
type Saved = { content: Content; gameRounds: number; today: { stale: boolean; players: number } };
type SongDraft = { id: string; title: string; band: string; night: number; bn: string; ro: string };

const td: React.CSSProperties = { padding: '10px 12px' };
const hint: React.CSSProperties = { margin: 0, fontSize: 13, color: 'var(--muted)' };
const sectionHead: React.CSSProperties = { padding: '20px 20px 16px', display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between', borderBottom: '2px solid var(--ink)' };
const area: React.CSSProperties = { height: 'auto', minHeight: 220, padding: 12, lineHeight: 1.5, resize: 'vertical' };

const countLines = (t: string) => t.split(/\r?\n/).filter((l) => l.trim()).length;
const toDraft = (c: Content): SongDraft[] => c.songs.map((s) => ({ id: s.id, title: s.title, band: s.band, night: s.night, bn: s.bn.join('\n'), ro: s.ro.join('\n') }));
const newId = () => `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Admin → Content: event details, line-up, songs and lyrics, backup/restore. */
export function ContentEditor({ call }: { call: Call }) {
  const [data, setData] = useState<Saved | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setData(await call<Saved>('/content'));
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, [call]);
  useEffect(() => { load(); }, [load]);

  const save = useCallback(async (patch: object) => {
    const r = await call<Saved>('/content', patch);
    setData(r);
    return r;
  }, [call]);

  if (!data) return error ? <p className="error" role="alert">{error}</p> : <p style={{ color: 'var(--muted)' }}>Loading content…</p>;

  const { content, gameRounds, today } = data;
  return (
    <div style={{ display: 'grid', gap: 28 }}>
      <p style={{ ...hint, fontSize: 14 }}>
        Changes go live on the site as soon as you save.{' '}
        {content.updatedAt ? `Last saved ${new Date(content.updatedAt).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' })}.` : 'Showing the defaults from event.ts. Nothing saved yet.'}
      </p>
      <EventForm event={content.event} save={save} />
      <LineupForm nights={content.nights} save={save} />
      <SongsEditor content={content} gameRounds={gameRounds} today={today} save={save} />
      <Backup content={content} save={save} />
    </div>
  );
}

/** A local draft of `source` that resets only when that part of the saved content changes,
 *  so saving one section never throws away unsaved edits in another. */
function useDraft<S, D>(source: S, make: (s: S) => D) {
  const [draft, setDraft] = useState(() => make(source));
  const key = JSON.stringify(source);
  const last = useRef(key);
  useEffect(() => {
    if (last.current === key) return;
    last.current = key;
    setDraft(make(source));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return [draft, setDraft] as const;
}

function useSaver(save: (patch: object) => Promise<Saved>) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const run = async (patch: object, okText = 'Saved. It is live on the site.') => {
    setBusy(true);
    setMsg(null);
    try {
      await save(patch);
      setMsg({ ok: true, text: okText });
      return true;
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
      return false;
    } finally {
      setBusy(false);
    }
  };
  const note = msg && <p role={msg.ok ? 'status' : 'alert'} className={msg.ok ? undefined : 'error'} style={msg.ok ? { margin: 0, fontSize: 14, fontWeight: 600, color: '#1F7A45' } : undefined}>{msg.text}</p>;
  return { busy, run, note, setMsg };
}

// ───────── event details ─────────

function EventForm({ event, save }: { event: EventInfo; save: (p: object) => Promise<Saved> }) {
  const [draft, setDraft] = useDraft(event, (e) => e);
  const { busy, run, note } = useSaver(save);
  const dirty = JSON.stringify(draft) !== JSON.stringify(event);
  const field = (k: keyof EventInfo, label: string, placeholder = '') => (
    <label className="field">
      {label}
      <input className="input" value={draft[k]} placeholder={placeholder} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} style={{ height: 44 }} />
    </label>
  );
  return (
    <section className="card" style={{ overflow: 'hidden' }}>
      <div style={sectionHead}>
        <h2 className="display" style={{ fontSize: 26 }}>Event details</h2>
        {dirty && <span style={{ fontSize: 13, fontWeight: 700, color: '#8A4B00' }}>Unsaved changes</span>}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); run({ event: draft }); }} style={{ padding: 20, display: 'grid', gap: 14 }}>
        <div className="grid-auto" style={{ gap: 14 }}>
          {field('name', 'Event name')}
          {field('venue', 'Venue', 'e.g. Army Stadium, Dhaka')}
          {field('gatesOpen', 'Gates open', 'e.g. 4:00 PM')}
          {field('hotline', 'Help hotline', 'e.g. 121')}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
          <button className="btn btn-sun" type="submit" disabled={busy || !dirty} style={{ minHeight: 44 }}>{busy ? 'Saving…' : 'Save event details'}</button>
          {note}
        </div>
      </form>
    </section>
  );
}

// ───────── line-up ─────────

function LineupForm({ nights, save }: { nights: NightInfo[]; save: (p: object) => Promise<Saved> }) {
  const [draft, setDraft] = useDraft(nights, (ns) => ns.map((n) => ({ ...n, bandsText: n.bands.join('\n') })));
  const { busy, run, note } = useSaver(save);
  const payload = draft.map(({ bandsText, ...n }) => ({ ...n, bands: bandsText.split('\n').map((b) => b.trim()).filter(Boolean) }));
  const dirty = JSON.stringify(payload) !== JSON.stringify(nights);
  const set = (i: number, patch: Partial<(typeof draft)[number]>) => setDraft(draft.map((n, j) => (j === i ? { ...n, ...patch } : n)));

  return (
    <section className="card" style={{ overflow: 'hidden' }}>
      <div style={sectionHead}>
        <div>
          <h2 className="display" style={{ fontSize: 26 }}>Line-up</h2>
          <p style={{ ...hint, marginTop: 4 }}>Shown on the home page. The date also shows on each day&apos;s registration card.</p>
        </div>
        {dirty && <span style={{ fontSize: 13, fontWeight: 700, color: '#8A4B00' }}>Unsaved changes</span>}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); run({ nights: payload }); }} style={{ padding: 20, display: 'grid', gap: 16 }}>
        <div className="grid-auto" style={{ gap: 16 }}>
          {draft.map((n, i) => (
            <fieldset key={n.id} style={{ border: '2px solid var(--sand)', borderRadius: 16, padding: 16, display: 'grid', gap: 12, margin: 0, minWidth: 0 }}>
              <legend className="display" style={{ fontSize: 20, padding: '0 6px' }}>{draft.length > 1 ? `Night ${n.id}` : 'Concert line-up'}</legend>
              <label className="field">Concert date
                <input className="input" value={n.date} placeholder="e.g. Fri 18 Dec" onChange={(e) => set(i, { date: e.target.value })} style={{ height: 44 }} />
              </label>
              <label className="field">Headliner
                <input className="input" value={n.headliner} onChange={(e) => set(i, { headliner: e.target.value })} style={{ height: 44 }} />
              </label>
              <label className="field">Supporting bands <span style={{ fontWeight: 400, color: 'var(--muted-2)' }}>(one per line)</span>
                <textarea className="input" rows={4} value={n.bandsText} onChange={(e) => set(i, { bandsText: e.target.value })} style={{ ...area, minHeight: 110 }} />
              </label>
            </fieldset>
          ))}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
          <button className="btn btn-sun" type="submit" disabled={busy || !dirty} style={{ minHeight: 44 }}>{busy ? 'Saving…' : 'Save line-up'}</button>
          {note}
        </div>
      </form>
    </section>
  );
}

// ───────── songs and lyrics ─────────

function SongsEditor({ content, gameRounds, today, save }: { content: Content; gameRounds: number; today: Saved['today']; save: (p: object) => Promise<Saved> }) {
  const [songs, setSongs] = useDraft(content.songs, () => toDraft(content));
  const [sel, setSel] = useState(0);
  const { busy, run, note, setMsg } = useSaver(save);
  const dirty = JSON.stringify(songs) !== JSON.stringify(toDraft(content));
  const cur = songs[sel];

  const bandOptions = useMemo(
    () => [...new Set(content.nights.flatMap((n) => [n.headliner, ...n.bands]).filter(Boolean))],
    [content.nights],
  );

  // Warn before leaving the page with unsaved lyrics.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [dirty]);

  const update = (patch: Partial<SongDraft>) => setSongs(songs.map((s, i) => (i === sel ? { ...s, ...patch } : s)));

  function add() {
    const next = [...songs, { id: newId(), title: 'New song', band: content.nights[0]?.headliner ?? '', night: 1, bn: '', ro: '' }];
    setSongs(next);
    setSel(next.length - 1);
    setMsg(null);
  }
  function remove() {
    if (!cur || !confirm(`Delete "${cur.title}"? It disappears from the site when you save.`)) return;
    setSongs(songs.filter((_, i) => i !== sel));
    setSel(Math.max(0, sel - 1));
  }
  function move(dir: -1 | 1) {
    const to = sel + dir;
    if (to < 0 || to >= songs.length) return;
    const next = [...songs];
    [next[sel], next[to]] = [next[to], next[sel]];
    setSongs(next);
    setSel(to);
  }

  const roLooksBangla = !!cur && /[ঀ-৿]/.test(cur.ro);
  const bnCount = cur ? countLines(cur.bn) : 0;
  const roCount = cur ? countLines(cur.ro) : 0;

  return (
    <section className="card" style={{ overflow: 'hidden' }}>
      <div style={sectionHead}>
        <div>
          <h2 className="display" style={{ fontSize: 26 }}>Songs and lyrics</h2>
          <p style={{ ...hint, marginTop: 4 }}>Used by the lyrics songbook and the Finish the Line game. Only add lyrics the bands or labels have approved.</p>
        </div>
        {dirty && <span style={{ fontSize: 13, fontWeight: 700, color: '#8A4B00' }}>Unsaved changes</span>}
      </div>

      <div style={{ padding: 20, display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'flex-start' }}>
        {/* Set list */}
        <div style={{ flex: '1 1 260px', minWidth: 0, display: 'grid', gap: 8 }}>
          <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 6 }} aria-label="Songs">
            {songs.map((s, i) => (
              <li key={s.id}>
                <button type="button" onClick={() => setSel(i)} aria-current={i === sel ? 'true' : undefined}
                  style={{ width: '100%', textAlign: 'left', minHeight: 52, padding: '8px 12px', borderRadius: 12, border: '2px solid var(--ink)', background: i === sel ? 'var(--ink)' : '#fff', color: i === sel ? 'var(--paper)' : 'var(--ink)', display: 'grid', gap: 2 }}>
                  <span style={{ fontWeight: 700, fontSize: 15 }}>{i + 1}. {s.title || 'Untitled'}</span>
                  <span style={{ fontSize: 12, opacity: 0.8 }}>{s.band || 'No band'} · {countLines(s.bn)} / {countLines(s.ro)} lines</span>
                </button>
              </li>
            ))}
          </ol>
          {songs.length === 0 && <p style={hint}>No songs yet. The songbook shows a &quot;coming soon&quot; message and the game is paused.</p>}
          <button type="button" className="btn btn-gp" onClick={add} style={{ minHeight: 44 }}>Add a song</button>
        </div>

        {/* Editor */}
        {cur && (
          <div style={{ flex: '999 1 480px', minWidth: 0, display: 'grid', gap: 14 }}>
            <div className="grid-auto" style={{ gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
              <label className="field">Song title
                <input className="input" value={cur.title} onChange={(e) => update({ title: e.target.value })} style={{ height: 44 }} />
              </label>
              <label className="field">Band
                <input className="input" list="band-options" value={cur.band} onChange={(e) => update({ band: e.target.value })} style={{ height: 44 }} />
              </label>
              {/* One concert day: every song belongs to it, so the night choice only shows with more than one */}
              {content.nights.length > 1 && <label className="field">Night
                <select className="input" value={cur.night} onChange={(e) => update({ night: Number(e.target.value) })} style={{ height: 44 }}>
                  {content.nights.map((n) => <option key={n.id} value={n.id}>Night {n.id}{n.headliner ? ` · ${n.headliner}` : ''}</option>)}
                </select>
              </label>}
            </div>
            <datalist id="band-options">{bandOptions.map((b) => <option key={b} value={b} />)}</datalist>

            <div className="grid-auto" style={{ gap: 12 }}>
              <LyricsBox label="Bangla lyrics" bn value={cur.bn} onChange={(bn) => update({ bn })} />
              <LyricsBox label="Romanised lyrics" value={cur.ro} onChange={(ro) => update({ ro })} />
            </div>
            <p style={hint}>
              One line per lyric line. Blank lines are ignored. Start a line with &quot;—&quot; for a section label, like &quot;— Chorus —&quot;.
              {bnCount !== roCount && bnCount > 0 && roCount > 0 && (
                <strong style={{ color: '#8A4B00' }}> Bangla has {bnCount} lines and Romanised has {roCount}. The game matches lines by position, so keep them the same.</strong>
              )}
            </p>
            {roLooksBangla && (
              <p role="alert" style={{ margin: 0, padding: '10px 12px', borderRadius: 12, background: '#FFF1C2', fontSize: 14, fontWeight: 600 }}>
                The Romanised box has Bangla script in it{cur.ro.trim() === cur.bn.trim() ? ' (it is the same as the Bangla box)' : ''}. Put the English-letter
                version here, for example &quot;Ami gaan gai&quot;. Players who pick Romanised would see Bangla otherwise.
              </p>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <button type="button" className="btn btn-ghost" onClick={() => move(-1)} disabled={sel === 0} style={{ minHeight: 40, fontSize: 14 }}>Move up</button>
              <button type="button" className="btn btn-ghost" onClick={() => move(1)} disabled={sel === songs.length - 1} style={{ minHeight: 40, fontSize: 14 }}>Move down</button>
              <button type="button" className="btn btn-ghost" onClick={remove} style={{ minHeight: 40, fontSize: 14, color: '#b42318', borderColor: '#b42318' }}>Delete song</button>
            </div>
          </div>
        )}
      </div>

      <div style={{ padding: '16px 20px 20px', borderTop: '1px solid var(--sand)', display: 'grid', gap: 10 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
          <button className="btn btn-sun" type="button" disabled={busy || !dirty} onClick={() => run({ songs })} style={{ minHeight: 48 }}>
            {busy ? 'Saving…' : `Save all songs (${songs.length})`}
          </button>
          {dirty && <button type="button" className="btn btn-ghost" onClick={() => { setSongs(toDraft(content)); setSel(0); }} style={{ minHeight: 44 }}>Undo changes</button>}
          {note}
        </div>
        <p style={{ ...hint, color: gameRounds < 5 ? '#8A4B00' : 'var(--muted)' }}>
          Game check (saved songs): the daily challenge can make {gameRounds} of 5 rounds.
          {gameRounds < 5 && ' The game needs more lines with at least 3 words in both scripts, and at least 4 different line endings.'}
        </p>
        {today.stale && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', padding: '12px 14px', borderRadius: 14, background: '#FFF1C2' }}>
            <p style={{ margin: 0, fontSize: 14, flex: '1 1 320px' }}>
              <strong>Today&apos;s game is still on the older lyrics</strong>, because {today.players} {today.players === 1 ? 'player has' : 'players have'} already
              played it. Your changes reach the game tomorrow, or switch now. That clears today&apos;s scores and leaderboard so everyone can play again.
            </p>
            <button type="button" className="btn btn-ghost" disabled={busy}
              onClick={() => confirm(`Restart today's game with the new lyrics? ${today.players} ${today.players === 1 ? 'player loses' : 'players lose'} today's score and can play again.`) && run({ restartToday: true }, "Today's game now uses the new lyrics.")}
              style={{ minHeight: 44 }}>
              Use the new lyrics in today&apos;s game
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

function LyricsBox({ label, value, onChange, bn = false }: { label: string; value: string; onChange: (v: string) => void; bn?: boolean }) {
  const file = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState('');
  async function upload(f: File | undefined) {
    setErr('');
    if (!f) return;
    if (f.size > 200_000) return setErr('That file is too big for lyrics (max 200 KB).');
    const t = await f.text();
    if (t.includes('�') || /à[¦§]/.test(t)) return setErr(`"${f.name}" isn't saved as UTF-8, so the Bangla would come out garbled. Open it in Notepad, choose Save As → Encoding: UTF-8, and upload it again.`);
    if (value.trim() && !confirm(`Replace the ${label.toLowerCase()} with "${f.name}"?`)) return;
    onChange(t.replace(/^﻿/, ''));
  }
  return (
    <div style={{ display: 'grid', gap: 6, minWidth: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <span style={{ fontSize: 14, fontWeight: 600 }}>{label} <span style={{ fontWeight: 400, color: 'var(--muted-2)' }}>· {countLines(value)} lines</span></span>
        <button type="button" className="btn btn-ghost" onClick={() => file.current?.click()} style={{ minHeight: 36, padding: '0 12px', fontSize: 13 }}>Upload .txt</button>
        <input ref={file} type="file" accept=".txt,text/plain" hidden onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }} />
      </div>
      <textarea className={`input${bn ? ' bn' : ''}`} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} spellCheck={false}
        style={{ ...area, fontSize: bn ? 17 : 15 }} />
      {err && <p className="error" role="alert">{err}</p>}
    </div>
  );
}

// ───────── backup / restore ─────────

function Backup({ content, save }: { content: Content; save: (p: object) => Promise<Saved> }) {
  const file = useRef<HTMLInputElement>(null);
  const { busy, run, note, setMsg } = useSaver(save);

  function download() {
    const { event, nights, songs } = content;
    const blob = new Blob([JSON.stringify({ event, nights, songs }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `cholo-content-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function restore(f: File | undefined) {
    if (!f) return;
    let data: { event?: unknown; nights?: unknown; songs?: unknown };
    try {
      data = JSON.parse(await f.text());
    } catch {
      return setMsg({ ok: false, text: 'That file is not valid JSON.' });
    }
    const parts = (['event', 'nights', 'songs'] as const).filter((k) => k in data);
    if (!parts.length) return setMsg({ ok: false, text: 'That file has no event, line-up or songs in it.' });
    if (!confirm(`Replace ${parts.join(', ')} with the contents of "${f.name}"? This goes live straight away.`)) return;
    run(Object.fromEntries(parts.map((k) => [k, data[k]])), 'Restored. It is live on the site.');
  }

  return (
    <section className="card" style={{ padding: 20, display: 'grid', gap: 12 }}>
      <h2 className="display" style={{ fontSize: 26 }}>Backup and restore</h2>
      <p style={hint}>Download everything as one JSON file, or upload one to replace the event details, line-up and songs in one go.</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
        <button type="button" className="btn btn-gp" onClick={download} style={{ minHeight: 44 }}>Download content (.json)</button>
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => file.current?.click()} style={{ minHeight: 44 }}>Upload content (.json)</button>
        <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => { restore(e.target.files?.[0]); e.target.value = ''; }} />
        <button type="button" className="btn btn-ghost" disabled={busy}
          onClick={() => confirm('Reset event details, line-up and songs to the defaults in event.ts? Download a backup first if you want to keep the current content.') && run({ reset: true }, 'Reset to the defaults.')}
          style={{ minHeight: 44, color: '#b42318', borderColor: '#b42318' }}>
          Reset to defaults
        </button>
      </div>
      {note}
    </section>
  );
}
