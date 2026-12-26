// Draws what the LED wall and the side screens show, onto plain canvases that the scene uses as glowing textures.
// Band logos and member photos come from BANDS (lib/event.ts). A missing image shows the name in big type instead;
// the page only passes paths that exist on disk, so nothing 404s.
import type { Band } from '@/lib/event';
import { pad2 } from '@/lib/experience';

export const SCREEN = { w: 1024, h: 560 };
export const SIDE = { w: 256, h: 384 };

const INK = '#F3EEE4';
const STAGE = '#141311';
const MUTED = '#A9A293';

type Fonts = { display: string; body: string; mono: string; bn: string };
let fonts: Fonts = { display: 'sans-serif', body: 'sans-serif', mono: 'monospace', bn: 'sans-serif' };

/** Reads the next/font families from the CSS variables and waits until the weights we draw with have loaded. */
export async function loadFonts() {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  fonts = { display: v('--font-display', 'sans-serif'), body: v('--font-body', 'sans-serif'), mono: v('--font-mono', 'monospace'), bn: v('--font-bn', 'sans-serif') };
  await Promise.all([
    document.fonts.load(`800 100px ${fonts.display}`),
    document.fonts.load(`600 20px ${fonts.body}`),
    document.fonts.load(`500 20px ${fonts.mono}`),
    document.fonts.load(`700 40px ${fonts.bn}`, 'চলো বাংলাদেশ'),
  ]).catch(() => {});
}

// ── Images ──
const images = new Map<string, Promise<HTMLImageElement | null>>();
const loaded = new Map<string, HTMLImageElement | null>();
/** Starts loading an image once (only paths the page said exist). The result is cached for drawing. */
export function loadImage(src: string, available: Set<string>) {
  if (!available.has(src)) return Promise.resolve(null);
  let p = images.get(src);
  if (!p) {
    p = new Promise((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => { loaded.set(src, img); resolve(img); };
      img.onerror = () => { loaded.set(src, null); resolve(null); };
      img.src = src;
    });
    images.set(src, p);
  }
  return p;
}
/** Loads a band's logo and member photos (called for the current and the next band only). */
export function preloadBand(band: Band | undefined, available: Set<string>) {
  if (!band) return Promise.resolve();
  return Promise.all([loadImage(band.logo, available), ...band.members.map((m) => loadImage(m.photo, available))]).then(() => {});
}
const img = (src: string) => loaded.get(src) ?? null;

// ── Helpers ──
function fitText(ctx: CanvasRenderingContext2D, text: string, weight: number, family: string, max: number, start: number) {
  let size = start;
  ctx.font = `${weight} ${size}px ${family}`;
  while (size > 12 && ctx.measureText(text).width > max) {
    size -= 4;
    ctx.font = `${weight} ${size}px ${family}`;
  }
  return size;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawCover(ctx: CanvasRenderingContext2D, image: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const s = Math.max(w / image.width, h / image.height);
  const iw = image.width * s;
  const ih = image.height * s;
  ctx.drawImage(image, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
}

function drawContain(ctx: CanvasRenderingContext2D, image: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const s = Math.min(w / image.width, h / image.height);
  const iw = image.width * s;
  const ih = image.height * s;
  ctx.drawImage(image, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
}

/** LED wall texture: fine dark scanlines over everything. */
function scanlines(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
}

// ── The LED wall ──
export type ScreenView =
  | { mode: 'idle' }
  | { mode: 'logo' | 'members'; band: Band; index: number; total: number }
  | { mode: 'ending' };

export function drawScreen(ctx: CanvasRenderingContext2D, view: ScreenView) {
  const { w, h } = SCREEN;
  ctx.save();
  ctx.fillStyle = '#050506';
  ctx.fillRect(0, 0, w, h);
  ctx.textBaseline = 'alphabetic';

  if (view.mode === 'idle' || view.mode === 'ending') {
    ctx.fillStyle = view.mode === 'idle' ? '#0a1a2b' : '#1c1606';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = view.mode === 'idle' ? '#19AAF8' : '#FFD23F';
    ctx.font = `500 22px ${fonts.mono}`;
    ctx.fillText(view.mode === 'idle' ? 'LIVE  ·  NIGHT 01' : 'ENCORE', w / 2, 120);
    const title = view.mode === 'idle' ? 'CHOLO BANGLADESH' : 'YOUR NIGHT IS WAITING.';
    fitText(ctx, title, 800, fonts.display, view.mode === 'idle' ? w - 120 : w - 300, 124);
    ctx.fillStyle = INK;
    ctx.fillText(title, w / 2, 300);
    ctx.font = `700 56px ${fonts.bn}`;
    ctx.fillStyle = view.mode === 'idle' ? '#FFD23F' : '#19AAF8';
    ctx.fillText('চলো বাংলাদেশ', w / 2, 410);
  } else if (view.mode === 'logo') {
    const { band } = view;
    ctx.fillStyle = band.color;
    ctx.globalAlpha = 0.22;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;
    const logo = img(band.logo);
    if (logo) {
      drawContain(ctx, logo, 120, 80, w - 240, h - 200);
    } else {
      ctx.textAlign = 'center';
      fitText(ctx, band.name, 800, fonts.display, w - 100, 150);
      ctx.fillStyle = INK;
      ctx.fillText(band.name, w / 2, h / 2 + 40);
    }
    ctx.textAlign = 'center';
    ctx.font = `500 22px ${fonts.mono}`;
    ctx.fillStyle = band.color;
    ctx.fillText(`BAND ${pad2(view.index + 1)} / ${pad2(view.total)}  ·  NIGHT ${pad2(band.night)}`, w / 2, h - 52);
  } else {
    const { band } = view;
    ctx.fillStyle = band.color;
    ctx.globalAlpha = 0.14;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
    ctx.font = `500 20px ${fonts.mono}`;
    ctx.fillStyle = band.color;
    ctx.fillText(`THE BAND  ·  ${pad2(view.index + 1)} / ${pad2(view.total)}`, 56, 70);
    fitText(ctx, band.name, 800, fonts.display, w - 112, 56);
    ctx.fillStyle = INK;
    ctx.fillText(band.name, 56, 128);

    const n = band.members.length;
    const gap = 22;
    const cardW = Math.min(200, (w - 112 - gap * (n - 1)) / n);
    const cardH = 330;
    const x0 = (w - (cardW * n + gap * (n - 1))) / 2;
    const y0 = 168;
    band.members.forEach((m, i) => {
      const x = x0 + i * (cardW + gap);
      roundRect(ctx, x, y0, cardW, cardH, 18);
      ctx.fillStyle = '#1F1D1A';
      ctx.fill();
      ctx.save();
      roundRect(ctx, x, y0, cardW, cardH - 92, 18);
      ctx.clip();
      const photo = img(m.photo);
      if (photo) {
        drawCover(ctx, photo, x, y0, cardW, cardH - 92);
      } else {
        // A portrait silhouette in the band's colour.
        ctx.fillStyle = band.color;
        ctx.globalAlpha = 0.35;
        ctx.fillRect(x, y0, cardW, cardH - 92);
        ctx.globalAlpha = 1;
        ctx.fillStyle = STAGE;
        ctx.beginPath();
        ctx.arc(x + cardW / 2, y0 + 92, 42, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(x + cardW / 2, y0 + cardH - 92, cardW * 0.42, 84, 0, Math.PI, 0);
        ctx.fill();
      }
      ctx.restore();
      ctx.textAlign = 'left';
      fitText(ctx, m.name, 700, fonts.body, cardW - 28, 22);
      ctx.fillStyle = INK;
      ctx.fillText(m.name, x + 14, y0 + cardH - 52);
      ctx.font = `500 15px ${fonts.mono}`;
      ctx.fillStyle = MUTED;
      ctx.fillText(m.role.toUpperCase(), x + 14, y0 + cardH - 24);
    });
  }
  scanlines(ctx, w, h);
  ctx.restore();
}

/** The transition between two views: horizontal slices slip sideways and the wall flashes. amount: 1 → 0. */
export function glitch(ctx: CanvasRenderingContext2D, amount: number, seed: number) {
  if (amount <= 0) return;
  const { w, h } = SCREEN;
  let r = seed;
  const rand = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  const slices = 10;
  for (let i = 0; i < slices; i++) {
    const y = Math.floor(rand() * h);
    const sh = 8 + Math.floor(rand() * 40);
    const dx = (rand() - 0.5) * 220 * amount;
    ctx.drawImage(ctx.canvas, 0, y, w, sh, dx, y, w, sh);
  }
  ctx.fillStyle = `rgba(255, 255, 255, ${0.55 * amount * amount})`;
  ctx.fillRect(0, 0, w, h);
}

// ── Side screens ──
export function drawSide(ctx: CanvasRenderingContext2D, band: Band | null, ending: boolean) {
  const { w, h } = SIDE;
  ctx.save();
  ctx.fillStyle = '#050506';
  ctx.fillRect(0, 0, w, h);
  const color = ending ? '#FFD23F' : band?.color ?? '#19AAF8';
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.85;
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 1;
  ctx.translate(w / 2, h / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = STAGE;
  if (band && !ending) {
    fitText(ctx, band.name, 800, fonts.display, h - 40, 64);
    ctx.fillText(band.name, 0, 0);
  } else {
    ctx.font = `700 64px ${fonts.bn}`;
    ctx.fillText('চলো', 0, 0);
  }
  ctx.restore();
  scanlines(ctx, w, h);
}
