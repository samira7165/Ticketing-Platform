// Crowd silhouettes: 16 people seen from behind, drawn as vector paths (curves only: no boxes, no straight edges
// except the cut at the ground, which is never seen). They are rasterised once, when the scene loads (~20 ms, no
// downloads), into two texture atlases:
//   sharp – for the mid crowd. A = the silhouette, R = a thin band just inside the outline (the rim light),
//           G = phone screens (they glow).
//   soft  – the same, pre-blurred, for the few big foreground people (a cheap depth of field).
// One cell = one person from the ground to above raised hands: 0.98 m × 2.3 m.
import * as THREE from 'three';

type Hair = 'short' | 'long' | 'bun' | 'cap' | 'hijab' | 'curly';
type Hand = 'open' | 'fist' | 'phone';
type Arm = { up: false } | { up: true; hand: Hand; spread: number; lean: number };
export type Shape = { hair: Hair; left: Arm; right: Arm; build: number; weight: number };

const down: Arm = { up: false };
const up = (hand: Hand, spread = 0.5, lean = 0): Arm => ({ up: true, hand, spread, lean });

/** The 16 people. `weight` sets how often each one appears (about 1 in 6 people holds a phone). */
export const SHAPES: Shape[] = [
  { hair: 'short', left: down, right: down, build: 1.05, weight: 1.6 },
  { hair: 'long', left: down, right: down, build: 0.92, weight: 1.4 },
  { hair: 'bun', left: down, right: down, build: 0.9, weight: 1.1 },
  { hair: 'cap', left: down, right: down, build: 1.08, weight: 1.2 },
  { hair: 'hijab', left: down, right: down, build: 0.95, weight: 1.3 },
  { hair: 'curly', left: down, right: down, build: 1, weight: 1 },
  { hair: 'short', left: up('open', 0.7), right: up('open', 0.7), build: 1.05, weight: 0.9 },
  { hair: 'long', left: down, right: up('open', 0.45, 0.1), build: 0.92, weight: 0.9 },
  { hair: 'cap', left: down, right: up('fist', 0.25), build: 1.08, weight: 0.8 },
  { hair: 'bun', left: down, right: up('phone', 0.2), build: 0.9, weight: 0.85 },
  { hair: 'hijab', left: up('phone', 0.15), right: down, build: 0.95, weight: 0.8 },
  { hair: 'short', left: up('fist', 0.55), right: up('fist', 0.55), build: 1.1, weight: 0.7 },
  { hair: 'long', left: up('open', 0.95, -0.1), right: up('open', 0.95, 0.1), build: 0.9, weight: 0.7 },
  { hair: 'curly', left: down, right: up('phone', 0.3), build: 1, weight: 0.75 },
  { hair: 'cap', left: up('open', 0.6), right: up('open', 0.35), build: 1.05, weight: 0.7 },
  { hair: 'hijab', left: down, right: up('open', 0.5), build: 0.95, weight: 0.8 },
];

export const CELL = { w: 192, h: 448, cols: 8, rows: 2, metres: { w: 0.98, h: 2.3 } };
/** Height in the cell (0 = ground, 1 = top) of the shoulders: raised arms wave above it. */
export const SHOULDER = 0.62;

export const hasPhone = (s: Shape) => (s.left.up && s.left.hand === 'phone') || (s.right.up && s.right.hand === 'phone');
export const hasRaisedArm = (s: Shape) => s.left.up || s.right.up;

// ── drawing (cell-local pixels; ground at y = H) ──
const W = CELL.w;
const H = CELL.h;
const cx = W / 2;

function ellipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  ctx.fill();
}

function body(ctx: CanvasRenderingContext2D, build: number) {
  const sw = 42 * build;
  ctx.beginPath();
  ctx.moveTo(cx - sw - 7, H);
  ctx.bezierCurveTo(cx - sw - 5, 330, cx - sw - 3, 240, cx - sw, 198);
  ctx.bezierCurveTo(cx - sw + 1, 179, cx - sw + 13, 168, cx - 23, 164);
  ctx.bezierCurveTo(cx - 15, 161, cx - 11, 158, cx - 10, 146);
  ctx.bezierCurveTo(cx - 8, 138, cx + 8, 138, cx + 10, 146);
  ctx.bezierCurveTo(cx + 11, 158, cx + 15, 161, cx + 23, 164);
  ctx.bezierCurveTo(cx + sw - 13, 168, cx + sw - 1, 179, cx + sw, 198);
  ctx.bezierCurveTo(cx + sw + 3, 240, cx + sw + 5, 330, cx + sw + 7, H);
  ctx.closePath();
  ctx.fill();
}

function head(ctx: CanvasRenderingContext2D, hair: Hair) {
  const hy = 133;
  switch (hair) {
    case 'short':
      ellipse(ctx, cx, hy, 17, 21);
      // A few soft tufts so the crown isn't a perfect ellipse.
      for (const [dx, dy, r] of [[-9, -17, 7], [0, -20, 7.5], [9, -17, 7], [13, -9, 6]] as const) ellipse(ctx, cx + dx, hy + dy, r, r * 0.8);
      break;
    case 'long':
      ellipse(ctx, cx, hy, 18, 21);
      ctx.beginPath();
      ctx.moveTo(cx - 18, hy - 4);
      ctx.bezierCurveTo(cx - 24, hy + 20, cx - 27, hy + 52, cx - 22, hy + 74);
      ctx.bezierCurveTo(cx - 8, hy + 80, cx + 8, hy + 80, cx + 22, hy + 74);
      ctx.bezierCurveTo(cx + 27, hy + 52, cx + 24, hy + 20, cx + 18, hy - 4);
      ctx.bezierCurveTo(cx + 10, hy - 26, cx - 10, hy - 26, cx - 18, hy - 4);
      ctx.fill();
      break;
    case 'bun':
      ellipse(ctx, cx, hy, 16.5, 20.5);
      ellipse(ctx, cx + 2, hy - 25, 10.5, 9.5);
      break;
    case 'cap':
      ellipse(ctx, cx, hy + 2, 16.5, 19);
      ellipse(ctx, cx, hy - 8, 19.5, 14);
      ellipse(ctx, cx + 19, hy - 3, 13, 4.5, -0.18); // the brim, turned to one side
      break;
    case 'hijab':
      ellipse(ctx, cx, hy, 19, 22.5);
      ctx.beginPath();
      ctx.moveTo(cx - 19, hy);
      ctx.bezierCurveTo(cx - 22, hy + 26, cx - 30, hy + 42, cx - 40, hy + 58);
      ctx.bezierCurveTo(cx - 14, hy + 66, cx + 14, hy + 66, cx + 40, hy + 58);
      ctx.bezierCurveTo(cx + 30, hy + 42, cx + 22, hy + 26, cx + 19, hy);
      ctx.fill();
      break;
    case 'curly':
      ellipse(ctx, cx, hy + 2, 17, 20);
      for (let i = 0; i < 9; i++) {
        const a = -Math.PI * 0.95 + (i / 8) * Math.PI * 0.9 - 0.05;
        ellipse(ctx, cx + Math.cos(a) * 17, hy - 4 + Math.sin(a) * 19, 11, 10);
      }
      break;
  }
}

function stroke(ctx: CanvasRenderingContext2D, width: number, x0: number, y0: number, qx: number, qy: number, x1: number, y1: number) {
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo(qx, qy, x1, y1);
  ctx.stroke();
}

/** One arm. side: -1 left, 1 right. Draws the phone screen (if any) into `screen`. */
function arm(ctx: CanvasRenderingContext2D, screen: CanvasRenderingContext2D, a: Arm, side: -1 | 1, build: number) {
  const sw = 42 * build;
  if (!a.up) {
    // Arms down: just a soft bulge along the side of the body.
    stroke(ctx, 17, cx + side * (sw - 4), 184, cx + side * (sw + 9), 236, cx + side * (sw + 5), 300);
    return;
  }
  const sx = cx + side * (sw - 9);
  const sy = 178;
  const ex = sx + side * (16 + a.spread * 16);
  const ey = 104 + Math.abs(a.lean) * 10;
  const wx = ex + side * (-4 + a.spread * 8) + a.lean * 30;
  const wy = 50 + a.spread * 6;
  stroke(ctx, 19, sx, sy, sx + side * 14, sy - 42, ex, ey); // upper arm
  stroke(ctx, 15, ex, ey, ex + side * 2, (ey + wy) / 2, wx, wy); // forearm
  const ang = Math.atan2(wy - ey, wx - ex); // direction the forearm points (up is negative y)
  const dirX = Math.cos(ang);
  const dirY = Math.sin(ang);
  const px = wx + dirX * 9;
  const py = wy + dirY * 9;
  if (a.hand === 'fist') {
    ellipse(ctx, px, py, 10, 11.5, ang + Math.PI / 2);
    return;
  }
  if (a.hand === 'phone') {
    ellipse(ctx, px, py, 9, 10.5, ang + Math.PI / 2);
    ctx.save();
    ctx.translate(px + dirX * 18, py + dirY * 18);
    ctx.rotate(ang + Math.PI / 2);
    ctx.beginPath();
    ctx.roundRect(-12, -21, 24, 42, 6);
    ctx.fill();
    screen.save();
    screen.setTransform(ctx.getTransform());
    screen.beginPath();
    screen.roundRect(-9.5, -18.5, 19, 37, 4);
    screen.fill();
    screen.restore();
    ctx.restore();
    return;
  }
  // Open hand: palm, four fingers fanned along the forearm direction, and a thumb.
  ellipse(ctx, px, py, 8.5, 10.5, ang + Math.PI / 2);
  for (let f = 0; f < 4; f++) {
    const fa = ang + (f - 1.5) * 0.22;
    const len = [13, 16, 15.5, 12.5][f];
    const bx = px + dirX * 7 + Math.cos(fa + Math.PI / 2) * (f - 1.5) * 4;
    const by = py + dirY * 7 + Math.sin(fa + Math.PI / 2) * (f - 1.5) * 4;
    stroke(ctx, 4.4, bx, by, bx + Math.cos(fa) * len * 0.5, by + Math.sin(fa) * len * 0.5, bx + Math.cos(fa) * len, by + Math.sin(fa) * len);
  }
  const ta = ang - side * 1.05;
  stroke(ctx, 4.8, px, py, px + Math.cos(ta) * 6, py + Math.sin(ta) * 6, px + Math.cos(ta) * 12, py + Math.sin(ta) * 12);
}

function drawPerson(ctx: CanvasRenderingContext2D, screen: CanvasRenderingContext2D, s: Shape) {
  ctx.fillStyle = '#000';
  ctx.strokeStyle = '#000';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  screen.fillStyle = '#000';
  body(ctx, s.build);
  arm(ctx, screen, s.left, -1, s.build);
  arm(ctx, screen, s.right, 1, s.build);
  head(ctx, s.hair);
}

const canvas = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};

/**
 * Blurs a canvas by shrinking it and scaling it back up, halving and doubling a step at a time so the result is
 * smooth rather than blocky (works everywhere, unlike ctx.filter).
 */
function blurred(src: HTMLCanvasElement, factor: number, outW = src.width, outH = src.height) {
  const resize = (from: HTMLCanvasElement, w: number, h: number) => {
    const c = canvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(from, 0, 0, c.width, c.height);
    return c;
  };
  let cur = src;
  let f = 1;
  while (f * 2 <= factor) {
    f *= 2;
    cur = resize(cur, src.width / f, src.height / f);
  }
  if (f < factor) cur = resize(cur, src.width / factor, src.height / factor);
  while (cur.width * 2 < outW) cur = resize(cur, cur.width * 2, cur.height * 2);
  return resize(cur, outW, outH);
}

function toTexture(data: Uint8Array, w: number, h: number) {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** Rasterises every shape into the sharp and soft atlases. Texture row 0 is the top of the image. */
export function buildAtlases() {
  const AW = CELL.w * CELL.cols;
  const AH = CELL.h * CELL.rows;
  const SOFT = 0.5; // the soft atlas is half resolution: it's blurred anyway
  const sw = Math.round(AW * SOFT);
  const sh = Math.round(AH * SOFT);
  const sharp = new Uint8Array(AW * AH * 4);
  const soft = new Uint8Array(sw * sh * 4);
  const cw = Math.round(W * SOFT);
  const ch = Math.round(H * SOFT);

  SHAPES.forEach((shape, i) => {
    const mask = canvas(W, H);
    const screen = canvas(W, H);
    drawPerson(mask.getContext('2d')!, screen.getContext('2d')!, shape);
    // Rim band: the silhouette minus a slightly blurred copy of itself leaves a thin band inside the outline.
    const edge = canvas(W, H);
    const ectx = edge.getContext('2d')!;
    ectx.drawImage(mask, 0, 0);
    ectx.globalCompositeOperation = 'destination-out';
    ectx.drawImage(blurred(mask, 3.2), 0, 0);
    ectx.drawImage(blurred(mask, 3.2), 0, 0);

    const m = mask.getContext('2d')!.getImageData(0, 0, W, H).data;
    const e = ectx.getImageData(0, 0, W, H).data;
    const g = screen.getContext('2d')!.getImageData(0, 0, W, H).data;
    const ox = (i % CELL.cols) * W;
    const oy = Math.floor(i / CELL.cols) * H;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const s = (y * W + x) * 4 + 3;
        const d = ((oy + y) * AW + ox + x) * 4;
        sharp[d] = Math.min(255, e[s] * 2);
        sharp[d + 1] = g[s];
        sharp[d + 3] = m[s];
      }
    }

    // Soft copy for the foreground.
    const sm = blurred(mask, 9, cw, ch).getContext('2d')!.getImageData(0, 0, cw, ch).data;
    const se = blurred(edge, 9, cw, ch).getContext('2d')!.getImageData(0, 0, cw, ch).data;
    const sg = blurred(screen, 6, cw, ch).getContext('2d')!.getImageData(0, 0, cw, ch).data;
    const sox = (i % CELL.cols) * cw;
    const soy = Math.floor(i / CELL.cols) * ch;
    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        const s = (y * cw + x) * 4 + 3;
        const d = ((soy + y) * sw + sox + x) * 4;
        soft[d] = Math.min(255, se[s] * 2);
        soft[d + 1] = sg[s];
        soft[d + 3] = sm[s];
      }
    }
  });

  return { sharp: toTexture(sharp, AW, AH), soft: toTexture(soft, sw, sh) };
}

/** Picks a shape index at random, by weight. */
export function pickShape(rand: () => number, only?: (s: Shape) => boolean) {
  const list = SHAPES.map((s, i) => ({ s, i })).filter(({ s }) => !only || only(s));
  const total = list.reduce((n, { s }) => n + s.weight, 0);
  let r = rand() * total;
  for (const { s, i } of list) {
    r -= s.weight;
    if (r <= 0) return i;
  }
  return list[list.length - 1].i;
}
