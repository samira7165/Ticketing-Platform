// Draws what the LED screen shows, onto plain canvases that the scene uses as glowing textures.
// Before the first band: the official Cholo Bangladesh logo. Then each band of the line-up (lib/event.ts): its logo
// and name, then the logo small while its members stand on the stage. A missing image shows the name in big type instead;
// the page only passes paths that exist on disk, so nothing 404s.
import type { Band } from '@/lib/event';
import { BRAND, pad2 } from '@/lib/experience';

export const SCREEN = { w: 1024, h: 560 };


const INK = '#F3EEE4';
const IDLE_TOP = '#1466e0';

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
  return loadImage(band.logo, available).then((logo) => { if (logo && !lightLogo(band.logo, logo)) croppedLogo(band.logo, logo); });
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

  const brand = view.mode === 'idle' ? img(BRAND.screen) : null;
  if (brand) {
    // The official logo on GP blue, as on the real arch before the show.
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, IDLE_TOP);
    g.addColorStop(1, '#0d4cbd');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    drawContain(ctx, brand, 90, 40, w - 180, h - 130);
    ctx.textAlign = 'center';
    ctx.font = `500 22px ${fonts.mono}`;
    ctx.fillStyle = INK;
    ctx.fillText('LIVE  ·  NIGHT 01', w / 2, h - 44);
  } else if (view.mode === 'idle' || view.mode === 'ending') {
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
    // The band's logo on a tile in the logo's own background colour, with the band's name underneath.
    const { band } = view;
    ctx.fillStyle = band.color;
    ctx.globalAlpha = 0.22;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;
    const logo = img(band.logo);
    ctx.textAlign = 'center';
    if (logo) {
      const s = Math.min(700 / logo.width, 290 / logo.height);
      const lw = logo.width * s;
      const lh = logo.height * s;
      const pad = 22;
      roundRect(ctx, (w - lw) / 2 - pad, 46, lw + pad * 2, lh + pad * 2, 22);
      ctx.fillStyle = band.logoBg ?? '#0b0b0b';
      ctx.fill();
      ctx.drawImage(logo, (w - lw) / 2, 46 + pad, lw, lh);
      // Dimmed so white tiles stay under the bloom threshold and the logo stays sharp instead of glowing white.
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.fill();
      const size = fitText(ctx, band.name.toUpperCase(), 800, fonts.display, w - 120, 64);
      ctx.fillStyle = INK;
      ctx.fillText(band.name.toUpperCase(), w / 2, Math.min(46 + lh + pad * 2 + 30 + size, h - 92));
    } else {
      fitText(ctx, band.name, 800, fonts.display, w - 100, 150);
      ctx.fillStyle = INK;
      ctx.fillText(band.name, w / 2, h / 2 + 40);
    }
    ctx.font = `500 22px ${fonts.mono}`;
    ctx.fillStyle = band.color;
    ctx.fillText(`BAND ${pad2(view.index + 1)} / ${pad2(view.total)}  ·  NIGHT ${pad2(band.night)}`, w / 2, h - 44);
  } else {
    // The members are on the stage itself now (lineup/Lineup.tsx): the wall keeps the band's logo, small, at the top,
    // and leaves the rest dark so it doesn't compete with them.
    const { band } = view;
    ctx.fillStyle = band.color;
    ctx.globalAlpha = 0.1;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    const logo = img(band.logo);
    if (logo) {
      const s = Math.min(340 / logo.width, 130 / logo.height);
      const lw = logo.width * s;
      const lh = logo.height * s;
      const pad = 14;
      // Low enough to stay in shot when the camera drops to frame the line-up.
      const top = 120;
      roundRect(ctx, (w - lw) / 2 - pad, top, lw + pad * 2, lh + pad * 2, 14);
      ctx.fillStyle = band.logoBg ?? '#0b0b0b';
      ctx.fill();
      ctx.drawImage(logo, (w - lw) / 2, top + pad, lw, lh);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.fill();
    } else {
      fitText(ctx, band.name, 800, fonts.display, 520, 64);
      ctx.fillStyle = INK;
      ctx.fillText(band.name, w / 2, 200);
    }
  }
  scanlines(ctx, w, h);
  ctx.restore();
}

// ── The backdrop behind a band on stage ──
const marks = new Map<string, HTMLCanvasElement | null>();
/** A black-on-white logo as light ink on nothing, so it sits on the backdrop without a white tile. Null for logos with
 *  colour in them or a dark background: those keep their tile. */
function lightLogo(src: string, logo: HTMLImageElement) {
  if (marks.has(src)) return marks.get(src)!;
  const cv = document.createElement('canvas');
  cv.width = logo.width;
  cv.height = logo.height;
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, cv.width, cv.height);
  g.drawImage(logo, 0, 0);
  const d = g.getImageData(0, 0, cv.width, cv.height);
  let coloured = 0;
  let light = 0;
  for (let i = 0; i < d.data.length; i += 4) {
    const [r, gr, b] = [d.data[i], d.data[i + 1], d.data[i + 2]];
    if (Math.max(r, gr, b) - Math.min(r, gr, b) > 50) coloured++;
    const l = (r + gr + b) / 3;
    if (l > 200) light++;
    d.data[i] = 255; d.data[i + 1] = 244; d.data[i + 2] = 230;
    d.data[i + 3] = 255 - l;
  }
  const n = d.data.length / 4;
  const ok = coloured < n * 0.02 && light > n * 0.4;
  if (ok) g.putImageData(d, 0, 0);
  marks.set(src, ok ? cv : null);
  return ok ? cv : null;
}

const crops = new Map<string, HTMLCanvasElement>();
/** The logo without the empty margin of its own background, so its tile fits snugly around it. */
function croppedLogo(src: string, logo: HTMLImageElement) {
  const done = crops.get(src);
  if (done) return done;
  const cv = document.createElement('canvas');
  cv.width = logo.width;
  cv.height = logo.height;
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(logo, 0, 0);
  const d = g.getImageData(0, 0, cv.width, cv.height).data;
  let [x0, y0, x1, y1] = [cv.width, cv.height, -1, -1];
  for (let i = 0; i < d.length; i += 4) {
    if (Math.abs(d[i] - d[0]) + Math.abs(d[i + 1] - d[1]) + Math.abs(d[i + 2] - d[2]) < 90) continue;
    const x = (i / 4) % cv.width;
    const y = Math.floor(i / 4 / cv.width);
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  const out = document.createElement('canvas');
  const ok = x1 > x0 && y1 > y0;
  out.width = ok ? x1 - x0 + 1 : cv.width;
  out.height = ok ? y1 - y0 + 1 : cv.height;
  out.getContext('2d')!.drawImage(cv, ok ? -x0 : 0, ok ? -y0 : 0);
  crops.set(src, out);
  return out;
}

/** Stage lighting over the whole arch: blue from the left and red from the right, a warm glow low behind the band,
 *  soft shafts of light and drifting smoke, with the band's logo in the dome. */
function backdrop(ctx: CanvasRenderingContext2D, band: Band) {
  const { width: w, height: h } = ctx.canvas;
  ctx.drawImage(prepareLighting(w, h), 0, 0);
  bandMark(ctx, band);
}
/** The lighting without a logo: the same for every band, so it's painted once. */
let lighting: HTMLCanvasElement | null = null;
/** Paints the lighting ahead of time (while the stage loads), so the first band doesn't wait for it. */
export function prepareLighting(w: number, h: number) {
  if (lighting?.width !== w || lighting.height !== h) {
    lighting = document.createElement('canvas');
    lighting.width = w;
    lighting.height = h;
    const g = lighting.getContext('2d')!;
    paintLighting(g);
    g.getImageData(0, 0, 1, 1); // finish the painting now rather than when it's first used
  }
  return lighting;
}
function paintLighting(ctx: CanvasRenderingContext2D) {
  const { width: w, height: h } = ctx.canvas;
  const base = ctx.createLinearGradient(0, 0, w, h * 0.25);
  base.addColorStop(0, '#0b1f6b');
  base.addColorStop(0.5, '#3a1160');
  base.addColorStop(1, '#6b0f2c');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  const glow = (x: number, y: number, r: number, color: string) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  };
  ctx.globalCompositeOperation = 'lighter';
  // Shafts from the top, fading on the way down.
  ctx.filter = `blur(${Math.round(w / 73)}px)`;
  for (const [x, lean, width, color] of [[0.12, 0.2, 0.09, '80, 130, 255'], [0.32, 0.08, 0.07, '150, 110, 255'], [0.68, -0.08, 0.07, '255, 110, 150'], [0.88, -0.2, 0.09, '255, 100, 80']] as const) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, `rgba(${color}, 0.38)`);
    g.addColorStop(0.85, `rgba(${color}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo((x - 0.012) * w, 0); ctx.lineTo((x + 0.012) * w, 0);
    ctx.lineTo((x + lean + width) * w, h); ctx.lineTo((x + lean - width) * w, h);
    ctx.fill();
  }
  ctx.filter = 'none';
  glow(w * 0.5, h * 0.98, w * 0.6, 'rgba(255, 140, 70, 0.5)');
  // Smoke: many faint puffs, the same every time.
  let r = 77;
  const rand = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 46; i++) glow(rand() * w, h * (0.5 + rand() * 0.5), w * (0.06 + rand() * 0.14), `rgba(255, 190, 170, ${0.02 + rand() * 0.035})`);
  ctx.globalCompositeOperation = 'source-over';
}

function bandMark(ctx: CanvasRenderingContext2D, band: Band) {
  const { width: w, height: h } = ctx.canvas;
  const logo = img(band.logo);
  const top = h * 0.33; // the middle of the arch, well above the band's heads
  ctx.textAlign = 'center';
  if (logo) {
    const mark = lightLogo(band.logo, logo);
    const art = mark ?? croppedLogo(band.logo, logo);
    const s = Math.min((w * (mark ? 0.52 : 0.42)) / art.width, (h * (mark ? 0.18 : 0.15)) / art.height);
    const lw = art.width * s;
    const lh = art.height * s;
    if (!mark) {
      roundRect(ctx, (w - lw) / 2 - 16, top, lw + 32, lh + 32, 16);
      ctx.fillStyle = band.logoBg ?? '#0b0b0b';
      ctx.fill();
    }
    ctx.globalAlpha = mark ? 0.85 : 0.72; // white lettering on a tile stays under the bloom threshold
    ctx.drawImage(art, (w - lw) / 2, mark ? top : top + 16, lw, lh);
    ctx.globalAlpha = 1;
  } else {
    fitText(ctx, band.name, 800, fonts.display, w * 0.5, 90);
    ctx.fillStyle = INK;
    ctx.fillText(band.name, w / 2, top + 80);
  }
}

// ── The arch screen ──
/** The background colour each view fills the screen with (so the arch's dome around the content matches it). */
function background(view: ScreenView) {
  if (view.mode === 'idle') return img(BRAND.screen) ? IDLE_TOP : '#0a1a2b';
  if (view.mode === 'ending') return '#140d10';
  const c = parseInt(view.band.color.slice(1), 16);
  const k = view.mode === 'logo' ? 0.22 : 0.14;
  const mix = (v: number, base: number) => Math.round(base + (v - base) * k);
  return `rgb(${mix((c >> 16) & 255, 5)}, ${mix((c >> 8) & 255, 5)}, ${mix(c & 255, 6)})`;
}

/**
 * The arch-shaped LED screen: the same content as before (drawScreen's canvas), placed in the lower part of the
 * arch, with the dome above it filled in the view's colour and a soft glow.
 */
export function composeArch(ctx: CanvasRenderingContext2D, content: HTMLCanvasElement, view: ScreenView) {
  const { width: w, height: h } = ctx.canvas;
  if (view.mode === 'members') { ctx.save(); backdrop(ctx, view.band); ctx.restore(); return; }
  ctx.save();
  ctx.fillStyle = background(view);
  ctx.fillRect(0, 0, w, h);
  const glow = ctx.createRadialGradient(w / 2, h * 0.3, 10, w / 2, h * 0.3, w * 0.62);
  glow.addColorStop(0, 'rgba(255, 255, 255, 0.12)');
  glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  const cw = w * 0.92;
  const ch = (cw * SCREEN.h) / SCREEN.w;
  const top = (h - ch) * 0.45; // a little above the middle, so it clears the crowd's heads
  scanlines(ctx, w, top);
  ctx.drawImage(content, (w - cw) / 2, top, cw, ch);
  ctx.restore();
}
