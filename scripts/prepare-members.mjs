// Turns band member photos you've placed in assets-src/ into the cut-outs the 3D line-up uses.
//
//   node scripts/prepare-members.mjs            → every band folder in assets-src/members/
//   node scripts/prepare-members.mjs warfaze    → one band
//
// In:  assets-src/members/<band-id>/<member-slug>.(png|jpg|jpeg|webp)   (one person per photo, full body, feet in shot)
// Out: public/bands/<band-id>/members/<member-slug>.png and .webp       (and <member-slug>-depth.png, see below)
//
// Steps, per photo:
//  1. Background removal: a PNG that already has a transparent background is used as it is. Otherwise, if `rembg`
//     (pip install "rembg[cli]") is on your PATH, it cuts the person out. If not, the photo is skipped with a note:
//     cut it out yourself (any editor) and save it as a PNG with transparency.
//  2. Trim to the person, scale to 1600 px tall (never up), 20 px transparent padding, save PNG + WebP (quality 90).
//  3. Optional depth map, for a little relief on desktop: set MEMBERS_DEPTH_CMD to a command that takes an input
//     image and an output path, e.g. MEMBERS_DEPTH_CMD="python depth.py". It runs on the finished cut-out, so the two
//     line up; white = near. Then add `depth: '/bands/<id>/members/<slug>-depth.png'` to that member in lib/event.ts.
//
// Never download band photos from the internet for this: only use files the band or the organisers gave you.
// Image work runs in Chromium's canvas (Playwright, already a dev dependency), so nothing else needs installing.
import { execFileSync, execSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';

const HEIGHT = 1600;
const PAD = 20;
const root = join(process.cwd(), 'assets-src', 'members');
if (!existsSync(root)) {
  console.log(`Nothing to do: put photos in ${root}/<band-id>/<member-slug>.jpg first.`);
  process.exit(0);
}
const only = process.argv[2];
const bands = readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory() && (!only || d.name === only)).map((d) => d.name);

const hasRembg = (() => {
  try { execSync(process.platform === 'win32' ? 'where rembg' : 'command -v rembg', { stdio: 'ignore' }); return true; } catch { return false; }
})();
const depthCmd = process.env.MEMBERS_DEPTH_CMD;
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };

const browser = await chromium.launch();
const page = await browser.newPage();
const tmp = join(tmpdir(), `members-${process.pid}`);
mkdirSync(tmp, { recursive: true });
const done = [];
const skipped = [];

/** Trim, scale, pad; returns PNG and WebP data URLs, or null when there's no transparency to cut along. */
function process1(dataUrl, height, pad) {
  return page.evaluate(async ({ dataUrl, height, pad }) => {
    const img = new Image();
    img.src = dataUrl;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    const a = g.getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1, clear = 0;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
      const v = a[(y * c.width + x) * 4 + 3];
      if (v < 8) { clear++; continue; }
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (x1 < 0 || clear < c.width * c.height * 0.05) return null;
    const w = x1 - x0 + 1;
    const h = y1 - y0 + 1;
    const s = Math.min(1, (height - pad * 2) / h);
    const o = document.createElement('canvas');
    o.width = Math.round(w * s) + pad * 2;
    o.height = Math.round(h * s) + pad * 2;
    const og = o.getContext('2d');
    og.imageSmoothingQuality = 'high';
    og.drawImage(c, x0, y0, w, h, pad, pad, w * s, h * s);
    return { png: o.toDataURL('image/png'), webp: o.toDataURL('image/webp', 0.9) };
  }, { dataUrl, height, pad });
}

const toUrl = (file) => `data:${MIME[extname(file).toLowerCase()]};base64,${readFileSync(file).toString('base64')}`;
const save = (url, file) => writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));

for (const band of bands) {
  const dir = join(root, band);
  const out = join(process.cwd(), 'public', 'bands', band, 'members');
  mkdirSync(out, { recursive: true });
  for (const name of readdirSync(dir)) {
    const ext = extname(name).toLowerCase();
    if (!MIME[ext]) continue;
    const slug = basename(name, extname(name)).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const src = join(dir, name);
    let result = await process1(toUrl(src), HEIGHT, PAD);
    if (!result) {
      if (!hasRembg) { skipped.push(`${band}/${name}: no transparent background and rembg isn't installed`); continue; }
      const cut = join(tmp, `${band}-${slug}.png`);
      try { execFileSync('rembg', ['i', src, cut], { stdio: 'ignore' }); } catch { skipped.push(`${band}/${name}: rembg failed`); continue; }
      result = await process1(toUrl(cut), HEIGHT, PAD);
      if (!result) { skipped.push(`${band}/${name}: rembg found no person`); continue; }
    }
    const png = join(out, `${slug}.png`);
    save(result.png, png);
    save(result.webp, join(out, `${slug}.webp`));
    let depth = '';
    if (depthCmd) {
      const d = join(out, `${slug}-depth.png`);
      try { execSync(`${depthCmd} "${png}" "${d}"`, { stdio: 'ignore' }); depth = `, depth: '/bands/${band}/members/${slug}-depth.png'`; }
      catch { skipped.push(`${band}/${name}: depth command failed (cut-out saved without depth)`); }
    }
    done.push({ band, line: `    { name: '[NAME]', role: '[ROLE]', photo: memberPhoto('${band}', '${slug}')${depth} },` });
  }
}
await browser.close();
rmSync(tmp, { recursive: true, force: true });

console.log(`Prepared ${done.length} member photo(s).`);
for (const s of skipped) console.log(`Skipped ${s}`);
if (done.length) {
  console.log('\nFor BAND_MEMBERS in src/lib/event.ts (fill in names and roles; the order on stage comes from the roles):');
  for (const band of [...new Set(done.map((d) => d.band))]) {
    console.log(`  '${band}': [`);
    for (const d of done.filter((x) => x.band === band)) console.log(d.line);
    console.log('  ],');
  }
}
