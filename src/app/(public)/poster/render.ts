// Drawing for the fan poster maker: brand templates, stickers, photos, text and brush strokes, all on a
// 1080×1350 (4:5) canvas that fits Instagram and Facebook feeds. Pure canvas code, no React, so the editor
// and the PNG export draw exactly the same thing.
import { field, hashSeed, NIGHT_HUES, PALETTE, rng } from '@/lib/delta';

export const W = 1080;
export const H = 1350;
const TAU = Math.PI * 2;
type Ctx = CanvasRenderingContext2D;

export const FONTS = {
  display: '"Telenor Evolution", system-ui, sans-serif',
  bn: '"Hind Siliguri", sans-serif',
  body: '"Telenor Evolution", system-ui, sans-serif',
} as const;
export type FontId = keyof typeof FONTS;
const EMOJI_FONT = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';

/* ── colour helpers (colours are always #rrggbb: they come from our palette or <input type="color">) ── */
function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const withAlpha = (hex: string, a: number) => `rgba(${rgb(hex).join(',')},${a})`;
/** Ink on light colours, paper on dark ones. */
export function contrast(hex: string) {
  const [r, g, b] = rgb(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? PALETTE.ink : PALETTE.paper;
}

/* ── templates ── */
export type TemplateId = 'night' | 'sun' | 'wave' | 'river' | 'blank';
export type Colors = { bg: string; accent: string };
export const TEMPLATES: { id: TemplateId; label: string; colors: Colors }[] = [
  { id: 'night', label: 'Night show', colors: { bg: '#14175c', accent: '#ffd23f' } },
  { id: 'sun', label: 'Sun burst', colors: { bg: '#ffd23f', accent: '#0e1116' } },
  { id: 'wave', label: 'Sound wave', colors: { bg: '#19aaf8', accent: '#f6f3ec' } },
  { id: 'river', label: 'River', colors: { bg: '#0e1116', accent: '#19aaf8' } },
  { id: 'blank', label: 'Blank', colors: { bg: '#f6f3ec', accent: '#0e1116' } },
];

function headline(ctx: Ctx, color: string) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 34px ${FONTS.body}`;
  ctx.fillText("I'M GOING TO", 72, H - 330);
  ctx.font = `800 156px ${FONTS.display}`;
  ctx.fillText('Cholo', 62, H - 190, W - 124);
  ctx.fillText('Bangladesh', 62, H - 60, W - 124);
  ctx.restore();
}

function night(ctx: Ctx, c: Colors) {
  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = c.accent;
  for (const [x, spread] of [[170, 260], [540, 320], [910, 260]]) {
    ctx.beginPath();
    ctx.moveTo(x - 16, 0);
    ctx.lineTo(x + 16, 0);
    ctx.lineTo(x + spread, H * 0.8);
    ctx.lineTo(x - spread, H * 0.8);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.arc(W * 0.72, H * 0.25, 150, 0, TAU);
  ctx.fill();
  // The crowd: heads, shoulders and a few hands in the air.
  const r = rng(11);
  ctx.fillStyle = PALETTE.ink;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineCap = 'round';
  ctx.lineWidth = 24;
  for (let x = -30; x < W + 60; x += 64 + r() * 20) {
    const y = H * 0.6 + r() * 60;
    ctx.beginPath();
    ctx.arc(x, y, 32, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(x - 48, y + 26, 96, H, 30);
    ctx.fill();
    if (r() < 0.4) {
      const side = r() < 0.5 ? -1 : 1;
      ctx.beginPath();
      ctx.moveTo(x + side * 34, y + 50);
      ctx.lineTo(x + side * (60 + r() * 40), y - 80 - r() * 70);
      ctx.stroke();
    }
  }
  ctx.restore();
  headline(ctx, c.accent);
}

function sun(ctx: Ctx, c: Colors) {
  const cx = W / 2, cy = H * 0.38, n = 32;
  ctx.save();
  ctx.fillStyle = c.accent;
  ctx.globalAlpha = 0.1;
  for (let i = 0; i < n; i += 2) {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, 1800, (i / n) * TAU, ((i + 1) / n) * TAU);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = c.accent;
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.arc(cx, cy, 250, 0, TAU);
  ctx.stroke();
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, 300, 0, TAU);
  ctx.stroke();
  ctx.restore();
  headline(ctx, c.accent);
}

function wave(ctx: Ctx, c: Colors) {
  ctx.save();
  ctx.strokeStyle = c.accent;
  ctx.lineWidth = 5;
  for (let k = 0; k < 14; k++) {
    ctx.globalAlpha = 0.18 + (k % 3) * 0.08;
    const y0 = 90 + k * 56;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 8) {
      const y = y0 + Math.sin(x / 150 + k * 0.55) * 42 + Math.sin(x / 47 + k * 1.3) * 9;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
  headline(ctx, c.accent);
}

// The pass art's river (see docs/art/delta-chorus.md): strands hang from a matra line and change colour
// where they run through the disc.
function river(ctx: Ctx, c: Colors) {
  const seed = hashSeed('cholo-poster');
  const F = field({ seed, flow: Math.PI / 2, scale: 2.2, warp: 1.1, turn: 1.5 });
  const r = rng(seed);
  const matraY = 150, count = 340;
  const strands: Path2D[] = [];
  for (let i = 0; i < count; i++) {
    const p = new Path2D();
    let x = ((i + 0.5 + (r() - 0.5) * 0.8) / count) * W;
    let y = matraY;
    p.moveTo(x, y);
    for (let s = 0; s < 900 && y < H + 4 && x > -4 && x < W + 4; s++) {
      const a = F(x / W, y / W);
      x += Math.cos(a) * 4;
      y += Math.max(0.6, Math.sin(a) * 4);
      p.lineTo(x, y);
    }
    strands.push(p);
  }
  ctx.save();
  ctx.lineWidth = 2.2;
  ctx.globalAlpha = 0.45;
  ctx.strokeStyle = c.accent;
  for (const p of strands) ctx.stroke(p);
  ctx.beginPath();
  ctx.arc(W * 0.66, H * 0.36, 220, 0, TAU);
  ctx.clip();
  ctx.globalAlpha = 0.9;
  ctx.strokeStyle = c.accent.toLowerCase() === PALETTE.sun.toLowerCase() ? PALETTE.gp : PALETTE.sun;
  for (const p of strands) ctx.stroke(p);
  ctx.restore();
  ctx.fillStyle = c.accent;
  ctx.fillRect(60, matraY - 6, W - 120, 12);
  const fade = ctx.createLinearGradient(0, H - 560, 0, H);
  fade.addColorStop(0, withAlpha(c.bg, 0));
  fade.addColorStop(0.55, withAlpha(c.bg, 0.92));
  fade.addColorStop(1, c.bg);
  ctx.fillStyle = fade;
  ctx.fillRect(0, H - 560, W, 560);
  headline(ctx, contrast(c.bg));
}

export const isBuiltInTemplate = (id: string): id is TemplateId => TEMPLATES.some((t) => t.id === id);

/** Draws an uploaded template image so it covers the whole poster (cropping the edges if its shape differs). */
export function drawCover(ctx: Ctx, img: HTMLImageElement) {
  const k = Math.max(W / img.naturalWidth, H / img.naturalHeight);
  const w = img.naturalWidth * k, h = img.naturalHeight * k;
  ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
}

export function drawTemplate(ctx: Ctx, id: TemplateId, c: Colors) {
  ctx.fillStyle = c.bg;
  ctx.fillRect(0, 0, W, H);
  if (id === 'night') night(ctx, c);
  else if (id === 'sun') sun(ctx, c);
  else if (id === 'wave') wave(ctx, c);
  else if (id === 'river') river(ctx, c);
}

/* ── stickers ── */
export const EMOJIS = ['🎸', '🎤', '🥁', '🎧', '🎶', '🔥', '⭐', '✨', '❤️', '😍', '🤘', '🙌', '📣', '🌙', '☀️', '🎉'];
export type BadgeId = 'going' | 'cholo' | 'night1' | 'night2' | 'night3' | 'flag' | 'frontrow';
export const BADGES: { id: BadgeId; label: string }[] = [
  { id: 'going', label: "I'm going!" },
  { id: 'cholo', label: 'চলো!' },
  { id: 'frontrow', label: 'Front row!' },
  // One concert day: a single ticket sticker. night2/night3 stay drawable for posters made before.
  { id: 'night1', label: 'Concert ticket' },
  { id: 'flag', label: 'Bangladesh flag' },
];
const BADGE_SIZE: Record<BadgeId, [number, number]> = {
  going: [340, 340], cholo: [360, 150], frontrow: [390, 230], night1: [380, 160], night2: [380, 160], night3: [380, 160], flag: [300, 180],
};
export const badgeSize = (id: BadgeId) => BADGE_SIZE[id];

function centred(ctx: Ctx, font: string, color: string, text: string, x: number, y: number) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

/** Draws a badge centred on (0, 0). */
export function drawBadge(ctx: Ctx, id: BadgeId) {
  ctx.save();
  ctx.lineJoin = 'round';
  if (id === 'going') {
    const n = 18;
    ctx.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const rad = i % 2 ? 136 : 168, a = (i / (n * 2)) * TAU - Math.PI / 2;
      if (i) ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fillStyle = PALETTE.sun;
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = PALETTE.ink;
    ctx.stroke();
    ctx.rotate(-0.14);
    centred(ctx, `800 58px ${FONTS.display}`, PALETTE.ink, "I'm", 0, -40);
    centred(ctx, `800 74px ${FONTS.display}`, PALETTE.ink, 'going!', 0, 32);
  } else if (id === 'cholo') {
    ctx.beginPath();
    ctx.roundRect(-180, -75, 360, 150, 75);
    ctx.fillStyle = PALETTE.ink;
    ctx.fill();
    centred(ctx, `700 104px ${FONTS.bn}`, PALETTE.sun, 'চলো!', 0, 10);
  } else if (id === 'frontrow') {
    // Stroke first, then fill: the fill hides the seam where the tail meets the bubble.
    ctx.beginPath();
    ctx.roundRect(-195, -110, 390, 170, 48);
    ctx.moveTo(-110, 50);
    ctx.lineTo(-150, 115);
    ctx.lineTo(-40, 50);
    ctx.closePath();
    ctx.lineWidth = 14;
    ctx.strokeStyle = PALETTE.ink;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    centred(ctx, `800 62px ${FONTS.display}`, PALETTE.ink, 'Front row!', 0, -25);
  } else if (id === 'flag') {
    ctx.beginPath();
    ctx.roundRect(-150, -90, 300, 180, 10);
    ctx.fillStyle = '#006a4e';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-15, 0, 60, 0, TAU);
    ctx.fillStyle = '#f42a41';
    ctx.fill();
  } else {
    const night = Number(id.slice(-1));
    ctx.beginPath();
    ctx.moveTo(-190, -80);
    ctx.lineTo(190, -80);
    ctx.lineTo(190, -24);
    ctx.arc(190, 0, 24, -Math.PI / 2, Math.PI / 2, true);
    ctx.lineTo(190, 80);
    ctx.lineTo(-190, 80);
    ctx.lineTo(-190, 24);
    ctx.arc(-190, 0, 24, Math.PI / 2, -Math.PI / 2, true);
    ctx.closePath();
    ctx.fillStyle = (NIGHT_HUES[night] ?? NIGHT_HUES[1])[0];
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = PALETTE.ink;
    ctx.stroke();
    ctx.setLineDash([10, 10]);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(110, -66);
    ctx.lineTo(110, 66);
    ctx.stroke();
    centred(ctx, `800 52px ${FONTS.display}`, PALETTE.ink, 'ADMIT ONE', -40, -8);
    centred(ctx, `700 20px ${FONTS.body}`, PALETTE.ink, 'CHOLO BANGLADESH', -40, 44);
    centred(ctx, `44px ${EMOJI_FONT}`, PALETTE.ink, '★', 152, 2);
  }
  ctx.restore();
}

/* ── items: things placed on the poster, each centred on (x, y) with its own scale and rotation ── */
type Base = { id: string; x: number; y: number; scale: number; rot: number };
export type Item =
  | (Base & { kind: 'photo'; img: string; w: number; h: number })
  | (Base & { kind: 'emoji'; emoji: string })
  | (Base & { kind: 'badge'; badge: BadgeId })
  | (Base & { kind: 'text'; text: string; color: string; font: FontId; outline: boolean });

const TEXT_PX = 96;
const LINE_H = TEXT_PX * 1.15;
// Bold = Telenor Evolution ExtraBold Slanted, Plain = Medium, Bangla = Hind Siliguri bold.
const textFont = (f: FontId) => `${f === 'display' ? 'italic 800' : f === 'body' ? 500 : 700} ${TEXT_PX}px ${FONTS[f]}`;
const textLines = (t: string) => (t.trim() ? t.split('\n').slice(0, 6) : [' ']);

/** Size of an item before scaling, in poster pixels. */
export function itemSize(ctx: Ctx, it: Item): [number, number] {
  if (it.kind === 'photo') return [it.w, it.h];
  if (it.kind === 'emoji') return [200, 200];
  if (it.kind === 'badge') return BADGE_SIZE[it.badge];
  ctx.save();
  ctx.font = textFont(it.font);
  const lines = textLines(it.text);
  const w = Math.max(...lines.map((l) => ctx.measureText(l).width));
  ctx.restore();
  return [Math.max(60, w + 30), lines.length * LINE_H + 20];
}

export function drawItem(ctx: Ctx, it: Item, images: Map<string, CanvasImageSource>) {
  ctx.save();
  ctx.translate(it.x, it.y);
  ctx.rotate(it.rot);
  ctx.scale(it.scale, it.scale);
  if (it.kind === 'photo') {
    const img = images.get(it.img);
    if (img) ctx.drawImage(img, -it.w / 2, -it.h / 2, it.w, it.h);
  } else if (it.kind === 'emoji') {
    centred(ctx, `160px ${EMOJI_FONT}`, PALETTE.ink, it.emoji, 0, 10);
  } else if (it.kind === 'badge') {
    drawBadge(ctx, it.badge);
  } else {
    ctx.font = textFont(it.font);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    const lines = textLines(it.text);
    lines.forEach((line, i) => {
      const y = (i - (lines.length - 1) / 2) * LINE_H;
      if (it.outline) {
        ctx.lineWidth = 14;
        ctx.strokeStyle = contrast(it.color);
        ctx.strokeText(line, 0, y);
      }
      ctx.fillStyle = it.color;
      ctx.fillText(line, 0, y);
    });
  }
  ctx.restore();
}

/* ── brush strokes ── */
export type DrawTool = 'pen' | 'marker' | 'brush' | 'spray' | 'eraser';
export type Stroke = { tool: DrawTool; color: string; size: number; points: number[]; seed: number };

/** Draws one stroke. The eraser cuts through whatever is already on ctx, so strokes go on their own layer. */
export function drawStroke(ctx: Ctx, s: Stroke) {
  const p = s.points;
  if (p.length < 2) return;
  ctx.save();
  if (s.tool === 'spray') {
    const r = rng(s.seed), rad = s.size * 2.5, dot = Math.max(2.5, s.size / 4);
    ctx.fillStyle = s.color;
    // Fill the gaps between samples too, so a fast swipe still leaves an even cloud.
    for (let i = 0; i < p.length; i += 2) {
      const px = i ? p[i - 2] : p[i], py = i ? p[i - 1] : p[i + 1];
      const steps = Math.max(1, Math.ceil(Math.hypot(p[i] - px, p[i + 1] - py) / (rad * 0.5)));
      for (let t = 1; t <= steps; t++) {
        const cx = px + ((p[i] - px) * t) / steps, cy = py + ((p[i + 1] - py) * t) / steps;
        for (let k = 0; k < 22; k++) {
          const a = r() * TAU, d = rad * Math.sqrt(r());
          ctx.fillRect(cx + Math.cos(a) * d, cy + Math.sin(a) * d, dot, dot);
        }
      }
    }
    ctx.restore();
    return;
  }
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = s.color;
  if (s.tool === 'pen') ctx.lineWidth = s.size;
  else if (s.tool === 'marker') { ctx.lineWidth = s.size * 3; ctx.globalAlpha = 0.5; }
  else if (s.tool === 'brush') { ctx.lineWidth = s.size * 2; ctx.shadowBlur = s.size * 1.2; ctx.shadowColor = s.color; ctx.globalAlpha = 0.9; }
  else { ctx.lineWidth = s.size * 2.5; ctx.globalCompositeOperation = 'destination-out'; ctx.strokeStyle = '#000'; }
  ctx.beginPath();
  ctx.moveTo(p[0], p[1]);
  if (p.length === 2) ctx.lineTo(p[0] + 0.1, p[1]); // a single tap leaves a dot
  // Smooth the line through the midpoints between samples.
  for (let i = 2; i < p.length - 2; i += 2) ctx.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2);
  if (p.length > 2) ctx.lineTo(p[p.length - 2], p[p.length - 1]);
  ctx.stroke();
  ctx.restore();
}
