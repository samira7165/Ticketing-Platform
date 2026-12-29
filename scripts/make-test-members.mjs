// Grey full-body silhouettes for testing the 3D line-up before real member photos exist. They're used only on the
// dev server with /experience?members=test (src/components/experience/lineup/test-members.ts).
//
//   node scripts/make-test-members.mjs        → public/bands/test/<pose>-<1|2>.png and .webp
//
// The images are cut-outs like the real ones (transparent background, trimmed, 1600 px tall with 20 px padding), so
// they go through the same standee shader. Drawn in Chromium's canvas (Playwright), so nothing else is needed.
// Also writes a small Gaussian-splat figure for testing the splat path (members/splat-a.splat).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const out = join(process.cwd(), 'public', 'bands', 'test');
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage();
const files = await page.evaluate(() => {
  const poses = ['vocal', 'guitar', 'drums', 'keys', 'plain'];
  const result = {};
  for (const pose of poses) {
    for (const v of [1, 2]) {
      const W = 900;
      const H = 1600;
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const g = c.getContext('2d');
      const k = (H - 40) / 512; // drawn on a 256 × 512 grid, like the in-scene silhouette, then scaled up
      g.translate(W / 2, 20);
      g.scale(k, k);
      const broad = v === 2 ? 1.08 : 1;
      g.fillStyle = v === 1 ? '#8b8f98' : '#9a9590';
      g.strokeStyle = g.fillStyle;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      // head (variant 2 has longer hair), neck, torso
      g.beginPath(); g.ellipse(0, 34, 24, 30, 0, 0, Math.PI * 2); g.fill();
      if (v === 2) { g.beginPath(); g.ellipse(0, 40, 28, 36, 0, Math.PI * 1.05, Math.PI * 1.95, true); g.fill(); }
      g.fillRect(-10, 58, 20, 22);
      g.beginPath();
      g.moveTo(-52 * broad, 88); g.quadraticCurveTo(0, 72, 52 * broad, 88);
      g.lineTo(44 * broad, 262); g.lineTo(-44 * broad, 262); g.closePath(); g.fill();
      // legs, a little apart
      g.lineWidth = 34;
      g.beginPath(); g.moveTo(-22, 256); g.lineTo(-34, 492); g.stroke();
      g.beginPath(); g.moveTo(22, 256); g.lineTo(34, 492); g.stroke();
      g.lineWidth = 22;
      const arm = (x0, y0, cx, cy, x1, y1) => { g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x1, y1); g.stroke(); };
      if (pose === 'guitar') {
        arm(-48, 96, -66, 180, -20, 206);
        arm(48, 96, 72, 150, 60, 172);
        g.beginPath(); g.ellipse(-16, 222, 50, 38, -0.5, 0, Math.PI * 2); g.fill();
        g.lineWidth = 12;
        g.beginPath(); g.moveTo(-6, 206); g.lineTo(104, 136); g.stroke();
      } else if (pose === 'vocal') {
        arm(-48, 96, -64, 190, -54, 250);
        arm(48, 96, 64, 110, 18, 56);
        g.lineWidth = 8;
        g.beginPath(); g.moveTo(14, 52); g.lineTo(26, 92); g.stroke(); // the mic
      } else if (pose === 'drums') {
        arm(-48, 96, -86, 150, -98, 118);
        arm(48, 96, 86, 150, 98, 118);
        g.lineWidth = 6;
        g.beginPath(); g.moveTo(-98, 118); g.lineTo(-128, 60); g.stroke();
        g.beginPath(); g.moveTo(98, 118); g.lineTo(128, 60); g.stroke();
      } else if (pose === 'keys') {
        arm(-48, 96, -70, 170, -60, 200);
        arm(48, 96, 70, 170, 60, 200);
      } else {
        arm(-48, 96, -64, 190, -54, 250);
        arm(48, 96, 64, 190, 54, 250);
      }
      // Trimmed to the figure's width + 20 px either side, like prepare-members.mjs does.
      const a = g.getImageData(0, 0, W, H).data;
      let x0 = W, x1 = 0;
      for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x++) if (a[(y * W + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; }
      const t = document.createElement('canvas');
      t.width = x1 - x0 + 41;
      t.height = H;
      t.getContext('2d').drawImage(c, x0 - 20, 0, t.width, H, 0, 0, t.width, H);
      result[`${pose}-${v}.png`] = t.toDataURL('image/png');
      result[`${pose}-${v}.webp`] = t.toDataURL('image/webp', 0.9);
    }
  }
  return result;
});
await browser.close();

for (const [name, url] of Object.entries(files)) {
  writeFileSync(join(out, name), Buffer.from(url.split(',')[1], 'base64'));
}
console.log(`Wrote ${Object.keys(files).length} files to ${out}`);

// A Gaussian-splat test member (public/bands/test/members/splat-a.splat): a rough figure made of ~24k small splats, in
// the common .splat layout (32 bytes each: position, scale, RGBA, rotation) and the usual capture orientation (y down).
{
  const parts = [
    // [centre x, centre y (up), centre z, radius x, y, z, colour, share]
    [0, 1.62, 0, 0.1, 0.12, 0.11, [196, 140, 102], 0.08], // head
    [0, 1.71, -0.01, 0.11, 0.07, 0.12, [29, 20, 16], 0.05], // hair
    [0, 1.2, 0, 0.21, 0.3, 0.12, [40, 90, 160], 0.3], // torso
    [-0.27, 1.2, 0, 0.06, 0.28, 0.06, [40, 90, 160], 0.07], // arms
    [0.27, 1.2, 0.05, 0.06, 0.28, 0.06, [40, 90, 160], 0.07],
    [-0.1, 0.46, 0, 0.08, 0.44, 0.08, [30, 30, 34], 0.17], // legs
    [0.1, 0.46, 0, 0.08, 0.44, 0.08, [30, 30, 34], 0.17],
    [0, 0.03, 0.04, 0.2, 0.03, 0.12, [15, 15, 15], 0.09], // shoes
  ];
  const N = 24000;
  const buf = Buffer.alloc(N * 32);
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let i = 0;
  for (const [cx, cy, cz, rx, ry, rz, col, share] of parts) {
    const n = Math.round(N * share);
    for (let k = 0; k < n && i < N; k++, i++) {
      // A point on (or just inside) the ellipsoid's surface.
      let x, y, z, d;
      do { x = rand() * 2 - 1; y = rand() * 2 - 1; z = rand() * 2 - 1; d = x * x + y * y + z * z; } while (d > 1 || d < 0.01);
      const r = Math.sqrt(d);
      const t = 0.85 + rand() * 0.15;
      const o = i * 32;
      buf.writeFloatLE(cx + (x / r) * rx * t, o);
      buf.writeFloatLE(-(cy + (y / r) * ry * t), o + 4); // y down
      buf.writeFloatLE(cz + (z / r) * rz * t, o + 8);
      for (let j = 0; j < 3; j++) buf.writeFloatLE(0.012 + rand() * 0.01, o + 12 + j * 4);
      const shade = 0.8 + rand() * 0.3;
      col.forEach((v, j) => buf.writeUInt8(Math.min(255, Math.round(v * shade)), o + 24 + j));
      buf.writeUInt8(235, o + 27);
      buf.writeUInt8(255, o + 28); buf.writeUInt8(128, o + 29); buf.writeUInt8(128, o + 30); buf.writeUInt8(128, o + 31); // identity
    }
  }
  const dir = join(out, 'members');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'splat-a.splat'), buf.subarray(0, i * 32));
  console.log(`Wrote a ${i}-splat test member to ${join(dir, 'splat-a.splat')}`);
}
