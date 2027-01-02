// Turns a whole-band cut-out (one picture, transparent background) into the stage image for that band.
//
//   node scripts/prepare-group-photo.mjs            → every band listed below
//   node scripts/prepare-group-photo.mjs miles      → one band
//
// Steps: remove a white sticker border if there is one, pull the edge in, light the picture like the stage backdrop
// (blue from the left, red from the right, softer towards the floor), resize, sharpen, and save PNG + WebP with the
// 20 px padding the line-up expects. Enlarging smooths edges; it can't add detail that the photo doesn't have. sharp
// comes with Next.js. Then add the band to BAND_MEMBERS in src/lib/event.ts with the printed proportions.
import { mkdirSync } from 'node:fs';
import sharp from 'sharp';

// border: remove pure white reached from outside. holes: a point inside each white gap the border doesn't reach.
// hair: [left, top, right, bottom] boxes where white shows between strands.
// haze: boxes where the white fades into the person (backlit hair, soft edges). Gentler: only what's reached from outside.
// erase: boxes to clear completely (leftover ground under a shoe).
// foot: a box around the end of a leg that runs on too far: its lower edge is rounded like a shoe, all below is cleared.
// patch: boxes where pale leftovers of the old background sit on dark clothes; filled in from the cloth around them.
// white: how white the border is (default 250). All in photo pixels.
// contrast: 0–1, for a photo with greyish blacks: deepens them and brings the colours back.
// lift: 0–1, for a very dark photo: brightens the shadows and leaves the bright parts alone.
// even: 0–1, for a photo where some people stand in shadow: brings each area towards the same exposure, keeping its detail.
// relight: 0 = keep the photo's own light, 1 = full stage light. trim: pixels to pull the edge in.
const BANDS = {
  warfaze: { src: 'assets-src/members/warfaze/warfaze.png', scale: 2, sharpen: 1.6, relight: 0, trim: 0 },
  miles: {
    src: 'assets-src/group-photos/miles.png', scale: 0.75, sharpen: 0.6, relight: 0.7, trim: 2, border: true,
    holes: [[2350, 414, 2364, 451], [1283, 437, 1321, 471], [782, 453, 791, 488], [2355, 456, 2400, 498], [1627, 461, 1644, 490], [1645, 471, 1659, 500],
      [1990, 964, 2013, 1124], [2495, 992, 2513, 1139], [915, 1032, 937, 1210], [340, 1056, 361, 1214], [1750, 1060, 1775, 1105]],
    hair: [[495, 420, 545, 520], [765, 420, 805, 520], [1265, 320, 1350, 505], [1590, 260, 1685, 510], [2035, 400, 2130, 620], [2325, 370, 2445, 620], [2690, 110, 2790, 330], [2985, 220, 3065, 335]],
  },
  artcell: {
    src: 'assets-src/group-photos/artcell.png', scale: 1.3, sharpen: 1, relight: 0.55, contrast: 0.8, trim: 2, border: true, white: 248,
    holes: [[1233, 776, 1302, 1454], [1125, 1188, 1128, 1218], [1671, 638, 1689, 692], [1302, 344, 1315, 354]],
    haze: [[140, 165, 230, 430], [385, 260, 440, 470], [985, 130, 1110, 370], [1230, 100, 1640, 360], [1590, 350, 1690, 740], [1545, 560, 1590, 760], [1225, 760, 1310, 1480], [1112, 1170, 1142, 1490]],
  },
  shironamhin: {
    src: 'assets-src/group-photos/shironamhin.png', scale: 0.9, sharpen: 0.6, relight: 0.4, trim: 3, border: true, white: 248,
    holes: [[235, 923, 259, 1079], [1738, 1086, 1799, 1282], [1291, 1537, 1342, 1769], [1030, 1584, 1105, 2380], [2046, 1692, 2090, 2066]],
    erase: [[2500, 2528, 2999, 2660]],
    patch: [[105, 1925, 215, 2040], [160, 2190, 250, 2305], [375, 1585, 425, 1700]],
  },
  aurthohin: {
    src: 'assets-src/group-photos/aurthohin.png', scale: 0.9, sharpen: 0.6, relight: 0.25, contrast: 0.7, lift: 1, even: 0.6, trim: 6, border: true, white: 248,
    holes: [[1887, 1405, 1945, 1919]],
    hair: [[890, 110, 990, 170]],
    haze: [[725, 100, 1050, 400], [1205, 110, 1440, 370]],
    erase: [[670, 1325, 710, 1446]],
    foot: [[1935, 1960, 2110, 2040]],
  },
};
const PAD = 20;
const WHITE = 250;
const HAZE = 30;
const only = process.argv[2];

for (const [band, o] of Object.entries(BANDS)) {
  if (only && band !== only) continue;
  const { data: d, info: { width: w, height: h } } = await sharp(o.src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const white = o.white ?? WHITE;
  const A = (i) => d[i * 4 + 3];
  const low = (i) => Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
  const near = (i) => { const x = i % w; return [x ? i - 1 : i, x < w - 1 ? i + 1 : i, i >= w ? i - w : i, i < w * (h - 1) ? i + w : i]; };

  if (o.border) {
    const queue = [];
    for (let i = 0; i < w * h; i++) if (A(i) < 128) { d[i * 4 + 3] = 0; queue.push(i); }
    for (const [l, t, r, b] of o.holes ?? []) for (let y = t; y <= b; y++) for (let x = l; x <= r; x++) {
      const i = y * w + x;
      if (low(i) >= white && A(i)) { d[i * 4 + 3] = 0; queue.push(i); }
    }
    while (queue.length) for (const n of near(queue.pop())) if (A(n) && low(n) >= white) { d[n * 4 + 3] = 0; queue.push(n); }
  }
  for (const [l, t, r, b] of o.erase ?? []) for (let y = t; y <= b; y++) for (let x = l; x <= r; x++) d[(y * w + x) * 4 + 3] = 0;
  for (const [l, t, r, b] of o.foot ?? []) for (let x = l; x <= r; x++) {
    const u = Math.abs((x - l) / (r - l) - 0.5) * 2;
    for (let y = Math.round(t + (b - t) * (1 - u ** 4) ** 0.5); y < h; y++) d[(y * w + x) * 4 + 3] = 0;
  }
  // Patch: mark the pale pixels and a few around them, then fill from the rim inwards with the average of what's known.
  for (const [l, t, r, b] of o.patch ?? []) {
    let todo = new Set();
    const spread = 5;
    for (let y = t; y <= b; y++) for (let x = l; x <= r; x++) {
      const i = y * w + x;
      if (!A(i) || low(i) < 75) continue;
      for (let v = -spread; v <= spread; v++) for (let u = -spread; u <= spread; u++) if (A(i + v * w + u)) todo.add(i + v * w + u);
    }
    while (todo.size) {
      const done = [];
      for (const i of todo) {
        const known = [];
        for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const n = i + v * w + u; if (A(n) && !todo.has(n)) known.push(n); }
        if (known.length) done.push([i, [0, 1, 2].map((c) => known.reduce((s, n) => s + d[n * 4 + c], 0) / known.length)]);
      }
      if (!done.length) break;
      for (const [i, v] of done) { for (let c = 0; c < 3; c++) d[i * 4 + c] = v[c]; todo.delete(i); }
    }
  }
  // White between dark strands: the paler (and greyer) a pixel, the more see-through; what stays is hair-dark.
  for (const [l, t, r, b] of o.hair ?? []) for (let y = t; y <= b; y++) for (let x = l; x <= r; x++) {
    const i = y * w + x;
    const hi = Math.max(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
    if (!A(i) || hi - low(i) > 40 || hi < 90) continue;
    d[i * 4 + 3] = Math.round(A(i) * Math.max(0, 1 - (hi - 90) / 120));
    for (let c = 0; c < 3; c++) d[i * 4 + c] = Math.min(d[i * 4 + c], 70);
  }
  // Haze: from the removed background inwards, up to HAZE px and only through pale grey. Each pixel is taken as a mix of
  // white and the person: the white part turns see-through, so lit hair keeps its own colour.
  if (o.haze) {
    const seen = new Uint8Array(w * h);
    const inBox = new Uint8Array(w * h);
    for (const [l, t, r, b] of o.haze) for (let y = t; y <= b; y++) inBox.fill(1, y * w + l, y * w + r + 1);
    let front = [];
    for (let i = 0; i < w * h; i++) if (inBox[i] && !A(i)) front.push(i);
    for (let k = 0; k < HAZE && front.length; k++) {
      const next = [];
      for (const p of front) for (const n of near(p)) {
        if (seen[n] || !inBox[n] || !A(n)) continue;
        seen[n] = 1;
        const lo = low(n);
        if (lo < 150 || Math.max(d[n * 4], d[n * 4 + 1], d[n * 4 + 2]) - lo > 45) continue;
        const a = Math.max(0.02, Math.min(1, (245 - lo) / 95));
        d[n * 4 + 3] = Math.round(A(n) * a);
        for (let c = 0; c < 3; c++) d[n * 4 + c] = Math.max(0, Math.min(255, (d[n * 4 + c] - 255 * (1 - a)) / a));
        next.push(n);
      }
      front = next;
    }
  }
  // Pull the edge in, so no light fringe from the old background shows.
  for (let k = 0; k < o.trim; k++) {
    const a = Uint8Array.from({ length: w * h }, (_, i) => A(i));
    for (let i = 0; i < w * h; i++) if (a[i]) d[i * 4 + 3] = Math.min(a[i], ...near(i).map((n) => a[n]));
  }
  let [x0, y0, x1, y1] = [w, h, 0, 0];
  for (let i = 0; i < w * h; i++) if (A(i) > 40) { const x = i % w, y = (i / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }

  if (o.contrast) {
    for (let i = 0; i < w * h; i++) {
      if (!A(i)) continue;
      const v = [0, 1, 2].map((c) => Math.max(0, (d[i * 4 + c] - 20) / 235) ** 1.18 * 255);
      const grey = 0.3 * v[0] + 0.59 * v[1] + 0.11 * v[2];
      for (let c = 0; c < 3; c++) {
        const to = Math.max(0, Math.min(255, grey + (v[c] - grey) * 1.18));
        d[i * 4 + c] = d[i * 4 + c] + (to - d[i * 4 + c]) * o.contrast;
      }
    }
  }

  if (o.lift) {
    for (let i = 0; i < w * h; i++) {
      if (!A(i)) continue;
      const grey = (0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2]) / 255;
      const gain = 1 + 1.3 * o.lift * (1 - grey) ** 2.5;
      for (let c = 0; c < 3; c++) d[i * 4 + c] = Math.min(255, d[i * 4 + c] * gain);
    }
  }

  if (o.even) {
    // The brightness around each point, from a small blurred copy that counts only the people, not the empty background.
    const sw = Math.round(w / 8), sh = Math.round(h / 8);
    const pre = Buffer.alloc(w * h * 3);
    for (let i = 0; i < w * h; i++) {
      pre[i * 3] = ((0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2]) * A(i)) / 255;
      pre[i * 3 + 1] = A(i);
    }
    const small = await sharp(pre, { raw: { width: w, height: h, channels: 3 } }).resize(sw, sh, { fit: 'fill' }).blur(6).raw().toBuffer();
    const soft = await sharp(small, { raw: { width: sw, height: sh, channels: 3 } }).resize(w, h, { fit: 'fill', kernel: 'cubic' }).raw().toBuffer();
    for (let i = 0; i < w * h; i++) {
      if (!A(i)) continue;
      const around = (soft[i * 3] / Math.max(soft[i * 3 + 1], 1)) * 255;
      const gain = Math.min(3, Math.max(1, (80 / Math.max(around, 6)) ** (o.even * (1 - Math.min(1, ((i / w) | 0) / (h * 0.6)) * 0.9)))); // most on faces, little on legs
      const top = Math.max(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
      const g = Math.min(gain, top > 0 ? Math.max(1, 235 / top) : 1); // never burns out
      for (let c = 0; c < 3; c++) d[i * 4 + c] = Math.min(255, d[i * 4 + c] * g);
    }
  }

  if (o.relight) {
    for (let i = 0; i < w * h; i++) {
      if (!A(i)) continue;
      const u = ((i % w) - x0) / (x1 - x0), v = (((i / w) | 0) - y0) / (y1 - y0);
      const left = Math.max(0, 1 - u * 1.7), right = Math.max(0, u * 1.7 - 0.7);
      const fall = 1.06 - 0.4 * Math.min(1, Math.max(0, (v - 0.25) / 0.75)); // from above and in front
      const tint = [1 - 0.13 * left + 0.04 * right, 0.97 - 0.06 * left - 0.09 * right, 1.03 + 0.14 * left - 0.03 * right];
      for (let c = 0; c < 3; c++) d[i * 4 + c] = Math.min(255, d[i * 4 + c] * (1 + (tint[c] * fall - 1) * o.relight));
    }
  }
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
  const W = Math.round(cw * o.scale), H = Math.round(ch * o.scale);
  const cut = await sharp(d, { raw: { width: w, height: h, channels: 4 } }).extract({ left: x0, top: y0, width: cw, height: ch }).png().toBuffer();
  const big = await sharp(cut).resize(W, H, { kernel: 'lanczos3', fit: 'fill' }).sharpen({ sigma: o.sharpen, m1: 0.5, m2: 1.6 }).png().toBuffer();
  const pad = (img) => sharp(img).extend({ top: PAD, bottom: PAD, left: PAD, right: PAD, background: { r: 0, g: 0, b: 0, alpha: 0 } });
  const out = `public/bands/${band}/members`;
  mkdirSync(out, { recursive: true });
  // The WebP is what browsers load; the PNG is only the fallback, so it is kept smaller.
  const small = await sharp(cut).resize({ width: Math.min(cw, 1400) }).png().toBuffer();
  await pad(small).png({ compressionLevel: 9 }).toFile(`${out}/${band}.png`);
  await pad(big).webp({ quality: 88, alphaQuality: 100 }).toFile(`${out}/${band}.webp`);
  console.log(`${band}: ${W + PAD * 2} × ${H + PAD * 2} px. On stage, width = height × ${(W / H).toFixed(3)}`);
}
