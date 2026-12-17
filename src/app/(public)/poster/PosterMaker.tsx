'use client';

// The fan poster maker. Editing happens in the browser: fans' photos are only sent as part of a finished poster.
// The poster is downloaded (or shared) as a PNG, and a copy goes to the team (Admin → Fan media); the page says so.
// Templates: the built-in designs plus background images the team uploads in Admin → Fan media.
// Layers, bottom to top: template, items (photos, stickers, text), then drawing.
import { useEffect, useRef, useState } from 'react';
import { savedPlayer } from '@/lib/player-client';
import s from './poster.module.css';
import {
  BADGES, EMOJIS, FONTS, H, TEMPLATES, W, badgeSize, drawBadge, drawCover, drawItem, drawStroke, drawTemplate, isBuiltInTemplate, itemSize,
  type Colors, type DrawTool, type FontId, type Item, type Stroke,
} from './render';

type Tool = 'move' | DrawTool;
/** template: a built-in template id, or the id of a template the team uploaded. */
type Doc = { template: string; colors: Colors; items: Item[]; strokes: Stroke[] };
type TeamTemplate = { id: string; label: string; imageUrl: string };
type Pt = { x: number; y: number };
type Drag = { mode: 'move' | 'scale' | 'rotate'; start: Pt; item: Item; startDist: number; startAngle: number; moved: boolean };
const LOGO = { key: 'brand-logo', src: '/brand/cholo-bangladesh.png', w: 1698, h: 932 };

type Panel = 'templates' | 'stickers' | 'photos' | 'text';

const TOOLS: { id: Tool; icon: string; label: string }[] = [
  { id: 'move', icon: '✋', label: 'Move' },
  { id: 'pen', icon: '✏️', label: 'Pen' },
  { id: 'marker', icon: '🖍️', label: 'Marker' },
  { id: 'brush', icon: '🖌️', label: 'Paint' },
  { id: 'spray', icon: '💨', label: 'Spray' },
  { id: 'eraser', icon: '🧽', label: 'Eraser' },
];
const PANELS: { id: Panel; label: string }[] = [
  { id: 'templates', label: 'Template' },
  { id: 'stickers', label: 'Stickers' },
  { id: 'photos', label: 'Photos' },
  { id: 'text', label: 'Text' },
];
const COLORS = ['#0e1116', '#ffffff', '#ffd23f', '#19aaf8', '#3ddc84', '#2b2f8f', '#f42a41', '#ff6fb5', '#ff8a00', '#006a4e'];
const FONT_LABELS: Record<FontId, string> = { display: 'Bold', bn: 'বাংলা', body: 'Plain' };
const HISTORY = 40;
const PHOTO_MAX = 1600; // longest side kept from a fan's photo, in pixels
const HANDLE = 11; // handle radius, in screen pixels
const HIT = 24; // how close a finger must be to grab a handle, in screen pixels
const ROT_GAP = 34; // rotate handle distance above the item, in screen pixels

const uid = () => Math.random().toString(36).slice(2, 10);
const freshDoc = (): Doc => ({ template: TEMPLATES[0].id, colors: { ...TEMPLATES[0].colors }, items: [], strokes: [] });
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
function makeCanvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function Swatches({ value, onPick }: { value: string; onPick: (c: string) => void }) {
  return (
    <div className={s.swatches}>
      {COLORS.map((c) => (
        <button key={c} type="button" className={s.swatch} style={{ background: c }} aria-label={`Colour ${c}`} aria-pressed={value.toLowerCase() === c} onClick={() => onPick(c)} />
      ))}
      <input className={s.picker} type="color" value={value.toLowerCase()} onChange={(e) => onPick(e.target.value)} aria-label="Pick any colour" title="Pick any colour" />
    </div>
  );
}

export function PosterMaker() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const [doc, setDocState] = useState<Doc>(freshDoc);
  const docRef = useRef(doc);
  const past = useRef<Doc[]>([]);
  const future = useRef<Doc[]>([]);
  const mergeKey = useRef<string | null>(null);
  const [, setHistoryTick] = useState(0);
  const [tool, setTool] = useState<Tool>('pen');
  const [color, setColor] = useState('#ffd23f');
  const [size, setSize] = useState(12);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selRef = useRef<string | null>(null);
  const [panel, setPanel] = useState<Panel>('templates');
  const [fontsReady, setFontsReady] = useState(false);
  const fontsRef = useRef(false);
  const [thumbs, setThumbs] = useState<{ templates: Record<string, string>; badges: Record<string, string> }>({ templates: {}, badges: {} });
  const [teamTemplates, setTeamTemplates] = useState<TeamTemplate[]>([]);
  const teamRef = useRef<TeamTemplate[]>([]);
  const loadingImages = useRef(new Set<string>());
  const sentDoc = useRef<Doc | null>(null);
  const [canShare, setCanShare] = useState(false);
  const [error, setError] = useState('');
  const images = useRef(new Map<string, CanvasImageSource>());
  const tplCache = useRef<{ key: string; canvas: HTMLCanvasElement | null }>({ key: '', canvas: null });
  const paintCache = useRef<{ strokes: Stroke[] | null; canvas: HTMLCanvasElement | null; live: HTMLCanvasElement | null }>({ strokes: null, canvas: null, live: null });
  const liveStroke = useRef<Stroke | null>(null);
  const drag = useRef<Drag | null>(null);
  const frame = useRef(0);

  /* ── drawing ── */
  const pxScale = () => W / (canvasRef.current?.clientWidth || W); // poster pixels per screen pixel
  const measureCtx = () => canvasRef.current!.getContext('2d')!;

  function geometry(it: Item) {
    const [w, h] = itemSize(measureCtx(), it);
    const c = Math.cos(it.rot), sn = Math.sin(it.rot);
    const at = (lx: number, ly: number): Pt => ({ x: it.x + (lx * c - ly * sn) * it.scale, y: it.y + (lx * sn + ly * c) * it.scale });
    return {
      corners: [at(-w / 2, -h / 2), at(w / 2, -h / 2), at(w / 2, h / 2), at(-w / 2, h / 2)],
      top: at(0, -h / 2),
      scale: at(w / 2, h / 2),
      rotate: at(0, -h / 2 - (ROT_GAP * pxScale()) / it.scale),
    };
  }

  function hitItem(p: Pt): Item | undefined {
    const items = docRef.current.items;
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      const [w, h] = itemSize(measureCtx(), it);
      const dx = p.x - it.x, dy = p.y - it.y, c = Math.cos(-it.rot), sn = Math.sin(-it.rot);
      const lx = (dx * c - dy * sn) / it.scale, ly = (dx * sn + dy * c) / it.scale;
      if (Math.abs(lx) <= w / 2 && Math.abs(ly) <= h / 2) return it;
    }
  }

  function drawSelection(ctx: CanvasRenderingContext2D) {
    const it = docRef.current.items.find((i) => i.id === selRef.current);
    if (!it) return;
    const g = geometry(it), k = pxScale();
    ctx.save();
    ctx.strokeStyle = '#19aaf8';
    ctx.lineWidth = 2 * k;
    ctx.setLineDash([8 * k, 6 * k]);
    ctx.beginPath();
    g.corners.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(g.top.x, g.top.y);
    ctx.lineTo(g.rotate.x, g.rotate.y);
    ctx.stroke();
    ctx.lineWidth = 3 * k;
    for (const p of [g.scale, g.rotate]) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, HANDLE * k, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Draws the whole poster onto ctx; the editor adds selection handles, the export doesn't. */
  function composite(ctx: CanvasRenderingContext2D, withHandles: boolean) {
    const d = docRef.current;
    const tpl = tplCache.current;
    const teamImage = isBuiltInTemplate(d.template) ? undefined : teamTemplateImage(d.template);
    const key = `${d.template}|${d.colors.bg}|${d.colors.accent}|${fontsRef.current}|${teamImage ? 'loaded' : ''}`;
    tpl.canvas ??= makeCanvas(W, H);
    if (tpl.key !== key) {
      const t = tpl.canvas.getContext('2d')!;
      t.clearRect(0, 0, W, H);
      if (isBuiltInTemplate(d.template)) drawTemplate(t, d.template, d.colors);
      else {
        t.fillStyle = d.colors.bg;
        t.fillRect(0, 0, W, H);
        if (teamImage) drawCover(t, teamImage);
      }
      tpl.key = key;
    }
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(tpl.canvas, 0, 0);
    for (const it of d.items) drawItem(ctx, it, images.current);
    const paint = paintCache.current;
    paint.canvas ??= makeCanvas(W, H);
    if (paint.strokes !== d.strokes) {
      const p = paint.canvas.getContext('2d')!;
      p.clearRect(0, 0, W, H);
      for (const st of d.strokes) drawStroke(p, st);
      paint.strokes = d.strokes;
    }
    const live = liveStroke.current;
    if (live) {
      paint.live ??= makeCanvas(W, H);
      const l = paint.live.getContext('2d')!;
      l.clearRect(0, 0, W, H);
      l.drawImage(paint.canvas, 0, 0);
      drawStroke(l, live);
      ctx.drawImage(paint.live, 0, 0);
    } else {
      ctx.drawImage(paint.canvas, 0, 0);
    }
    if (withHandles) drawSelection(ctx);
  }

  /** An uploaded template's image, once loaded; starts loading it (and redraws when ready) the first time. */
  function teamTemplateImage(id: string): HTMLImageElement | undefined {
    const key = `team:${id}`;
    const ready = images.current.get(key) as HTMLImageElement | undefined;
    const url = teamRef.current.find((t) => t.id === id)?.imageUrl;
    if (!ready && url && !loadingImages.current.has(key)) {
      loadingImages.current.add(key);
      const img = new Image();
      img.onload = () => { images.current.set(key, img); requestDraw(); };
      img.onerror = () => { loadingImages.current.delete(key); setError('That template could not be loaded. Try another one.'); };
      img.src = url;
    }
    return ready;
  }

  function requestDraw() {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const c = canvasRef.current;
      if (c) composite(c.getContext('2d')!, true);
    });
  }

  /* ── history ── */
  function pushSnapshot() {
    past.current = [...past.current.slice(-(HISTORY - 1)), docRef.current];
    future.current = [];
    mergeKey.current = null;
  }
  /** Saves a change. Changes with the same merge key in a row (typing, dragging a colour picker) undo as one. */
  function commit(next: Doc, merge?: string) {
    if (!merge || merge !== mergeKey.current) pushSnapshot();
    mergeKey.current = merge ?? null;
    docRef.current = next;
    setDocState(next);
    setHistoryTick((t) => t + 1);
  }
  function step(from: React.RefObject<Doc[]>, to: React.RefObject<Doc[]>) {
    const next = from.current.pop();
    if (!next) return;
    to.current.push(docRef.current);
    mergeKey.current = null;
    docRef.current = next;
    setDocState(next);
    setHistoryTick((t) => t + 1);
  }
  const undo = () => step(past, future);
  const redo = () => step(future, past);

  /* ── items ── */
  const selected = doc.items.find((i) => i.id === selectedId);
  function select(id: string | null) {
    selRef.current = id;
    setSelectedId(id);
    requestDraw();
  }
  function addItem(it: Item) {
    commit({ ...docRef.current, items: [...docRef.current.items, it] });
    select(it.id);
    setTool('move');
  }
  const spot = () => ({ x: W / 2 + (Math.random() - 0.5) * 200, y: H * 0.42 + (Math.random() - 0.5) * 200, rot: 0 });
  function updateItem(id: string, patch: Record<string, unknown>, merge?: string) {
    const d = docRef.current;
    commit({ ...d, items: d.items.map((i) => (i.id === id ? ({ ...i, ...patch } as Item) : i)) }, merge);
  }
  function removeSelected() {
    const id = selRef.current;
    if (!id) return;
    commit({ ...docRef.current, items: docRef.current.items.filter((i) => i.id !== id) });
    select(null);
  }
  function reorder(toFront: boolean) {
    const d = docRef.current;
    const it = d.items.find((i) => i.id === selRef.current);
    if (!it) return;
    const rest = d.items.filter((i) => i !== it);
    commit({ ...d, items: toFront ? [...rest, it] : [it, ...rest] });
  }
  function duplicate() {
    const it = docRef.current.items.find((i) => i.id === selRef.current);
    if (it) addItem({ ...it, id: uid(), x: it.x + 40, y: it.y + 40 });
  }
  function fillPoster() {
    const d = docRef.current;
    const it = d.items.find((i) => i.id === selRef.current);
    if (it?.kind !== 'photo') return;
    const filled: Item = { ...it, x: W / 2, y: H / 2, rot: 0, scale: Math.max(W / it.w, H / it.h) };
    commit({ ...d, items: [filled, ...d.items.filter((i) => i !== it)] });
  }

  // The official Cholo Bangladesh logo, as a sticker fans can move and resize like a photo.
  async function addLogo() {
    setError('');
    if (!images.current.has(LOGO.key)) {
      try {
        const el = new Image();
        el.src = LOGO.src;
        await el.decode();
        images.current.set(LOGO.key, el);
      } catch {
        setError('The logo could not load. Try again.');
        return;
      }
    }
    addItem({ id: uid(), kind: 'photo', img: LOGO.key, w: LOGO.w, h: LOGO.h, ...spot(), scale: 0.5 });
  }

  async function addPhotos(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    setError('');
    for (const file of files.slice(0, 6)) {
      if (!file.type.startsWith('image/')) { setError('Choose photos (JPG, PNG or similar).'); continue; }
      try {
        const bmp = await createImageBitmap(file);
        const k = Math.min(1, PHOTO_MAX / Math.max(bmp.width, bmp.height));
        const c = makeCanvas(Math.round(bmp.width * k), Math.round(bmp.height * k));
        c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
        bmp.close();
        const img = uid();
        images.current.set(img, c);
        addItem({ id: uid(), kind: 'photo', img, w: c.width, h: c.height, ...spot(), scale: Math.min(1, 640 / Math.max(c.width, c.height)) });
      } catch {
        setError('One photo could not be opened. Try another one.');
      }
    }
  }

  /* ── pointer: drawing and moving ── */
  function toPoster(e: { clientX: number; clientY: number }): Pt {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * W) / r.width, y: ((e.clientY - r.top) * H) / r.height };
  }

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (drag.current || liveStroke.current) return; // a second finger: ignore
    const p = toPoster(e);
    e.currentTarget.setPointerCapture(e.pointerId);
    if (tool !== 'move') {
      liveStroke.current = { tool, color, size, points: [p.x, p.y], seed: Math.floor(Math.random() * 1e9) };
      requestDraw();
      return;
    }
    const sel = docRef.current.items.find((i) => i.id === selRef.current);
    const reach = HIT * pxScale();
    let target: Item | undefined;
    let mode: Drag['mode'] = 'move';
    if (sel) {
      const g = geometry(sel);
      if (dist(p, g.rotate) <= reach) { target = sel; mode = 'rotate'; }
      else if (dist(p, g.scale) <= reach) { target = sel; mode = 'scale'; }
    }
    target ??= hitItem(p);
    if (!target) return select(null);
    select(target.id);
    drag.current = { mode, start: p, item: target, startDist: Math.max(1, dist(p, target)), startAngle: Math.atan2(p.y - target.y, p.x - target.x), moved: false };
  }

  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    const dr = drag.current;
    if (dr) {
      const p = toPoster(e), it = dr.item;
      if (!dr.moved) {
        if (dist(p, dr.start) < 3) return;
        dr.moved = true;
        pushSnapshot();
      }
      let next: Item;
      if (dr.mode === 'move') next = { ...it, x: it.x + p.x - dr.start.x, y: it.y + p.y - dr.start.y };
      else if (dr.mode === 'scale') next = { ...it, scale: clamp((it.scale * dist(p, it)) / dr.startDist, 0.05, 20) };
      else {
        let rot = it.rot + Math.atan2(p.y - it.y, p.x - it.x) - dr.startAngle;
        const square = Math.round(rot / (Math.PI / 2)) * (Math.PI / 2);
        if (Math.abs(rot - square) < 0.06) rot = square; // snap to straight
        next = { ...it, rot };
      }
      const d = docRef.current;
      docRef.current = { ...d, items: d.items.map((i) => (i.id === it.id ? next : i)) };
      requestDraw();
      return;
    }
    const live = liveStroke.current;
    if (!live) return;
    const events = e.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const ev of events.length ? events : [e.nativeEvent]) {
      const p = toPoster(ev);
      const n = live.points.length;
      if (Math.hypot(p.x - live.points[n - 2], p.y - live.points[n - 1]) >= 2) live.points.push(p.x, p.y);
    }
    requestDraw();
  }

  function onPointerUp() {
    const dr = drag.current;
    drag.current = null;
    if (dr?.moved) {
      setDocState(docRef.current);
      setHistoryTick((t) => t + 1);
    }
    const live = liveStroke.current;
    liveStroke.current = null;
    if (live) commit({ ...docRef.current, strokes: [...docRef.current.strokes, live] });
  }

  /* ── export ── */
  function exportBlob(type = 'image/png', quality?: number): Promise<Blob> {
    const c = makeCanvas(W, H);
    composite(c.getContext('2d')!, false);
    return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('export failed'))), type, quality));
  }
  /** Sends the team a copy (a smaller JPEG) of the poster, once per version. Failures don't bother the fan. */
  async function sendTeamCopy() {
    const d = docRef.current;
    if (sentDoc.current === d) return;
    sentDoc.current = d;
    try {
      const form = new FormData();
      form.append('file', await exportBlob('image/jpeg', 0.9), 'poster.jpg');
      form.append('template', TEMPLATES.find((t) => t.id === d.template)?.label ?? teamRef.current.find((t) => t.id === d.template)?.label ?? '');
      const token = savedPlayer()?.token;
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/fan/posters`, { method: 'POST', body: form, headers: token ? { Authorization: `Bearer ${token}` } : undefined });
      if (!res.ok) throw new Error(`status ${res.status}`);
    } catch (e) {
      sentDoc.current = null; // try again next time
      console.warn('[poster] could not send the team copy:', (e as Error).message);
    }
  }
  async function download() {
    setError('');
    void sendTeamCopy();
    try {
      const url = URL.createObjectURL(await exportBlob());
      const a = document.createElement('a');
      a.href = url;
      a.download = 'cholo-bangladesh-poster.png';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      setError('Could not save the poster. Try again.');
    }
  }
  async function share() {
    setError('');
    void sendTeamCopy();
    try {
      const file = new File([await exportBlob()], 'cholo-bangladesh-poster.png', { type: 'image/png' });
      await navigator.share({ files: [file], title: 'My Cholo Bangladesh poster' });
    } catch (err) {
      if ((err as Error).name !== 'AbortError') setError('Could not share. Use Download instead.');
    }
  }

  /* ── effects ── */
  // Redraw after every render (one frame at most). docRef is the source of truth: commit, undo and drags set it.
  useEffect(() => requestDraw());

  useEffect(() => {
    let off = false;
    Promise.all([
      document.fonts.load(`800 100px "Telenor Evolution"`),
      document.fonts.load(`italic 800 100px "Telenor Evolution"`),
      document.fonts.load(`500 100px "Telenor Evolution"`),
      document.fonts.load(`700 100px "Hind Siliguri"`, 'চলো'),
    ]).catch(() => {}).finally(() => {
      if (off) return;
      fontsRef.current = true;
      setFontsReady(true);
    });
    fetch(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/fan/templates?kind=poster`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((r: { templates?: TeamTemplate[] }) => {
        if (off || !r.templates) return;
        teamRef.current = r.templates;
        setTeamTemplates(r.templates);
      })
      .catch(() => {}); // the built-in templates still work
    setCanShare(typeof navigator.canShare === 'function' && navigator.canShare({ files: [new File([''], 'poster.png', { type: 'image/png' })] }));
    const canvas = canvasRef.current!;
    const ro = new ResizeObserver(() => requestDraw()); // handles are sized in screen pixels
    ro.observe(canvas);
    return () => { off = true; ro.disconnect(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const big = makeCanvas(W, H), bctx = big.getContext('2d')!;
    const small = makeCanvas(216, 270), sctx = small.getContext('2d')!;
    const templates: Record<string, string> = {};
    for (const t of TEMPLATES) {
      drawTemplate(bctx, t.id, t.colors);
      sctx.drawImage(big, 0, 0, 216, 270);
      templates[t.id] = small.toDataURL('image/jpeg', 0.82);
    }
    const bc = makeCanvas(200, 200), bx = bc.getContext('2d')!;
    const badges: Record<string, string> = {};
    for (const b of BADGES) {
      const [w, h] = badgeSize(b.id), k = 180 / Math.max(w, h);
      bx.clearRect(0, 0, 200, 200);
      bx.save();
      bx.translate(100, 100);
      bx.scale(k, k);
      drawBadge(bx, b.id);
      bx.restore();
      badges[b.id] = bc.toDataURL();
    }
    setThumbs({ templates, badges });
  }, [fontsReady]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select')) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && selRef.current) { e.preventDefault(); removeSelected(); }
      else if (e.key === 'Escape') select(null);
    };
    const onLeave = (e: BeforeUnloadEvent) => {
      const d = docRef.current;
      if (d.items.length || d.strokes.length) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('beforeunload', onLeave);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('beforeunload', onLeave); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const drawing = tool !== 'move';
  const selectedLabel = selected ? { photo: 'photo', emoji: 'sticker', badge: 'sticker', text: 'text' }[selected.kind] : '';

  return (
    <div className={s.maker}>
      <div className={s.stageCol}>
        <div className={s.toolbar} role="toolbar" aria-label="Drawing tools">
          {TOOLS.map((t) => (
            <button key={t.id} type="button" className={s.tool} aria-pressed={tool === t.id} onClick={() => { setTool(t.id); if (t.id !== 'move') select(null); }} title={t.label}>
              <span aria-hidden="true">{t.icon}</span>
              <small>{t.label}</small>
            </button>
          ))}
          <span className={s.sep} aria-hidden="true" />
          <button type="button" className={s.tool} onClick={undo} disabled={!past.current.length} title="Undo (Ctrl+Z)"><span aria-hidden="true">↶</span><small>Undo</small></button>
          <button type="button" className={s.tool} onClick={redo} disabled={!future.current.length} title="Redo (Ctrl+Y)"><span aria-hidden="true">↷</span><small>Redo</small></button>
        </div>
        {drawing && (
          <div className={s.toolbar}>
            <label className={s.size}>
              <span>Size</span>
              <input type="range" min={2} max={48} value={size} onChange={(e) => setSize(Number(e.target.value))} />
              <span className={s.dot} style={{ width: clamp(size, 4, 40), height: clamp(size, 4, 40), background: tool === 'eraser' ? 'var(--sand)' : color }} aria-hidden="true" />
            </label>
            {tool !== 'eraser' && <Swatches value={color} onPick={setColor} />}
          </div>
        )}
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          className={s.canvas}
          style={{ cursor: drawing ? 'crosshair' : 'grab' }}
          role="img"
          aria-label="Your poster"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        />
        <p className={s.hint}>
          {drawing ? 'Draw on the poster. Pick ✋ Move to drag, resize or turn photos, stickers and text.' : 'Drag to move. Pull the corner dot to resize and the top dot to turn.'}
        </p>
      </div>

      <div className={`card ${s.panel}`}>
        {selected && (
          <section className={s.section} aria-label="Selected item">
            <h2 className={s.h}>Selected {selectedLabel}</h2>
            {selected.kind === 'text' && (
              <>
                <textarea className={s.input} rows={2} maxLength={120} value={selected.text} onChange={(e) => updateItem(selected.id, { text: e.target.value }, `text:${selected.id}`)} aria-label="Text" />
                <div className={s.row}>
                  {(Object.keys(FONT_LABELS) as FontId[]).map((f) => (
                    <button key={f} type="button" className={s.chip} aria-pressed={selected.font === f} style={{ fontFamily: FONTS[f] }} onClick={() => updateItem(selected.id, { font: f })}>{FONT_LABELS[f]}</button>
                  ))}
                  <label className={s.check}>
                    <input type="checkbox" checked={selected.outline} onChange={(e) => updateItem(selected.id, { outline: e.target.checked })} /> Outline
                  </label>
                </div>
                <Swatches value={selected.color} onPick={(c) => updateItem(selected.id, { color: c }, `color:${selected.id}`)} />
              </>
            )}
            <div className={s.row}>
              {selected.kind === 'photo' && <button type="button" className={s.chip} onClick={fillPoster}>Fill poster</button>}
              <button type="button" className={s.chip} onClick={() => reorder(true)}>Bring to front</button>
              <button type="button" className={s.chip} onClick={() => reorder(false)}>Send to back</button>
              <button type="button" className={s.chip} onClick={duplicate}>Duplicate</button>
              <button type="button" className={`${s.chip} ${s.danger}`} onClick={removeSelected}>Delete</button>
            </div>
          </section>
        )}

        <div className={s.tabs} role="tablist" aria-label="Add to your poster">
          {PANELS.map((p) => (
            <button key={p.id} type="button" role="tab" className={s.tab} aria-selected={panel === p.id} onClick={() => setPanel(p.id)}>{p.label}</button>
          ))}
        </div>

        {panel === 'templates' && (
          <section className={s.section}>
            <div className={s.templates}>
              {teamTemplates.map((t) => (
                <button key={t.id} type="button" className={s.template} aria-pressed={doc.template === t.id} onClick={() => commit({ ...docRef.current, template: t.id })}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={t.imageUrl} alt="" />
                  <span>{t.label}</span>
                </button>
              ))}
              {TEMPLATES.map((t) => (
                <button key={t.id} type="button" className={s.template} aria-pressed={doc.template === t.id} onClick={() => commit({ ...docRef.current, template: t.id, colors: { ...t.colors } })}>
                  {thumbs.templates[t.id]
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={thumbs.templates[t.id]} alt="" />
                    : <span className={s.thumbFallback} style={{ background: t.colors.bg }} />}
                  <span>{t.label}</span>
                </button>
              ))}
            </div>
            {isBuiltInTemplate(doc.template) && (
              <>
                <h3 className={s.h}>Background colour</h3>
                <Swatches value={doc.colors.bg} onPick={(c) => commit({ ...docRef.current, colors: { ...docRef.current.colors, bg: c } }, 'bg')} />
              </>
            )}
            {isBuiltInTemplate(doc.template) && doc.template !== 'blank' && (
              <>
                <h3 className={s.h}>Design colour</h3>
                <Swatches value={doc.colors.accent} onPick={(c) => commit({ ...docRef.current, colors: { ...docRef.current.colors, accent: c } }, 'accent')} />
              </>
            )}
          </section>
        )}

        {panel === 'stickers' && (
          <section className={s.section}>
            <div className={s.badges}>
              <button type="button" className={s.sticker} aria-label="Add the Cholo Bangladesh logo" onClick={addLogo}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/brand/cholo-bangladesh-480.webp" alt="" />
              </button>
              {BADGES.map((b) => (
                <button key={b.id} type="button" className={s.sticker} aria-label={`Add ${b.label} sticker`} onClick={() => addItem({ id: uid(), kind: 'badge', badge: b.id, ...spot(), scale: 0.8 })}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {thumbs.badges[b.id] ? <img src={thumbs.badges[b.id]} alt="" /> : b.label}
                </button>
              ))}
            </div>
            <div className={s.emojis}>
              {EMOJIS.map((em) => (
                <button key={em} type="button" className={s.sticker} aria-label={`Add ${em} sticker`} onClick={() => addItem({ id: uid(), kind: 'emoji', emoji: em, ...spot(), scale: 0.8 })}>{em}</button>
              ))}
            </div>
          </section>
        )}

        {panel === 'photos' && (
          <section className={s.section}>
            <button type="button" className="btn btn-sun" onClick={() => photoInput.current?.click()}>Add your photos</button>
            <input ref={photoInput} type="file" accept="image/*" multiple hidden onChange={addPhotos} />
            <p className={s.hint}>Your photos stay on your phone while you edit. Use “Fill poster” to make a photo the background.</p>
          </section>
        )}

        {panel === 'text' && (
          <section className={s.section}>
            <div className={s.row}>
              {['Cholo!', 'I’m going!', 'চলো বাংলাদেশ', 'See you there'].map((t) => (
                <button key={t} type="button" className={s.chip} style={{ fontFamily: /[ঀ-৿]/.test(t) ? FONTS.bn : undefined }} onClick={() => addItem({ id: uid(), kind: 'text', text: t, color: '#ffffff', font: /[ঀ-৿]/.test(t) ? 'bn' : 'display', outline: true, ...spot(), scale: 1 })}>{t}</button>
              ))}
            </div>
            <button type="button" className="btn btn-ghost" onClick={() => addItem({ id: uid(), kind: 'text', text: 'Your text', color: '#ffffff', font: 'display', outline: true, ...spot(), scale: 1 })}>Add your own text</button>
          </section>
        )}

        <section className={s.section}>
          <div className={s.row}>
            <button type="button" className="btn btn-sun" onClick={download}>Download poster</button>
            {canShare && <button type="button" className="btn btn-ghost" onClick={share}>Share</button>}
          </div>
          <p className={s.hint} style={{ textAlign: 'left' }}>When you download or share, a copy of your finished poster goes to the Cholo Bangladesh team.</p>
          {error && <p className="error" role="alert">{error}</p>}
          <div className={s.row}>
            <button type="button" className={s.chip} onClick={() => commit({ ...docRef.current, strokes: [] })} disabled={!doc.strokes.length}>Clear drawing</button>
            <button type="button" className={`${s.chip} ${s.danger}`} onClick={() => { if (confirm('Start a new poster? This clears everything.')) { commit(freshDoc()); select(null); } }}>Start over</button>
          </div>
        </section>
      </div>
    </div>
  );
}
