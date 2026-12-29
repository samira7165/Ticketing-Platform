// Turns green-screen clips of band members (in assets-src/) into the transparent looping videos the 3D line-up plays.
//
//   node scripts/prepare-member-video.mjs                 → every band folder in assets-src/members/
//   node scripts/prepare-member-video.mjs warfaze         → one band
//   options: --start 1.5 --end 13     use only this part of each clip (seconds)
//            --low 20 --high 55       the green key: a pixel whose green is more than `high` above both its red and
//                                     blue is removed, below `low` it's kept, soft in between (0–255). Lower --high
//                                     if green remains; raise --low if edges of the person go see-through.
//            --no-loop-fade           don't bake the 0.3 s crossfade that hides the loop seam
//            --prores                 also write <slug>.prores.mov (ProRes 4444 with alpha), for the Safari step on a Mac
//
// In:  assets-src/members/<band-id>/<member-slug>.(mp4|mov|mkv|webm)   8–15 s, one person, full body, feet in shot
// Out: public/bands/<band-id>/members/<member-slug>.webm       VP9 with alpha, 1600 px tall (desktop)
//      public/bands/<band-id>/members/<member-slug>-720.webm   VP9 with alpha, 720 px tall (phones)
//      public/bands/<band-id>/members/<member-slug>.png/.webp  poster frame (also the photo fallback)
//
// Steps: green-difference key (alpha from how far green exceeds red and blue: removes the screen at any brightness,
// even where it falls off into shadow, and keeps black clothes, dark hair and skin) → despill → 1 px alpha erosion and a slight alpha blur (no green halo, no hard cut line) → crop to
// the person over the whole clip → 1600 px tall with 20 px padding → the last 0.3 s crossfaded into the first 0.3 s, so
// the loop has no seam. Target: ≤ 3 MB per desktop clip (the script warns above that).
// Safari can't play VP9 alpha: it needs HEVC with alpha (.mov), which only Apple's encoder makes. See README.
// Needs ffmpeg and ffprobe on the PATH.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { basename, extname, join } from 'node:path';

const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : fallback; };
const flag = (name) => args.includes(`--${name}`);
const only = args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--') && !['--no-loop-fade', '--prores'].includes(args[i - 1])));

const HEIGHT = 1600;
const MOBILE = 720;
const PAD = 20;
const FADE = 0.3;
const MAX_BYTES = 3 * 1024 * 1024;
const root = join(process.cwd(), 'assets-src', 'members');
if (!existsSync(root)) { console.log(`Nothing to do: put clips in ${root}/<band-id>/<member-slug>.mp4 first.`); process.exit(0); }
try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); } catch { console.error('ffmpeg is not on the PATH.'); process.exit(1); }

const run = (a) => execFileSync('ffmpeg', ['-hide_banner', '-y', ...a], { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] });
/** ffmpeg's log (stderr), where analysis filters like bbox print. */
const ffLog = (a) => String(spawnSync('ffmpeg', ['-hide_banner', ...a], { maxBuffer: 1 << 28 }).stderr ?? '');
const duration = (file) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString().trim());
const even = (v) => Math.floor(v / 2) * 2;

const start = Number(opt('start', 0));
const end = opt('end') ? Number(opt('end')) : null;
const LOW = Number(opt('low', 20));
const HIGH = Number(opt('high', 55));
/** The key as a filtergraph: input [in], output [out] in RGBA (gbrap). */
const keyer = (input, output) => `[${input}]format=gbrap,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)'`
  + `:a='clip(255*(${HIGH}-(g(X,Y)-max(r(X,Y),b(X,Y))))/${HIGH - LOW},0,255)'[${output}]`;
const VIDEO = new Set(['.mp4', '.mov', '.mkv', '.webm', '.m4v']);
const bands = readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory() && (!only || d.name === only)).map((d) => d.name);
const done = [];
const warnings = [];

for (const band of bands) {
  const dir = join(root, band);
  const out = join(process.cwd(), 'public', 'bands', band, 'members');
  mkdirSync(out, { recursive: true });
  for (const name of readdirSync(dir)) {
    if (!VIDEO.has(extname(name).toLowerCase())) continue;
    const src = join(dir, name);
    const slug = basename(name, extname(name)).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const range = ['-ss', String(start), ...(end !== null ? ['-to', String(end)] : []), '-i', src];
    const len = (end ?? duration(src)) - start;
    if (len < 2) { warnings.push(`${band}/${name}: shorter than 2 s, skipped`); continue; }

    // 1. Where the person is, over the whole clip (so the crop never cuts a moving arm).
    const [fw, fh] = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', src]).toString().trim().split(',').map(Number);
    const log = ffLog([...range, '-filter_complex', `${keyer('0:v', 'k')};[k]alphaextract,bbox=min_val=40`, '-f', 'null', '-']);
    let x0 = Infinity, x1 = -1, y0 = Infinity, y1 = -1;
    for (const m of log.matchAll(/x1:(\d+) x2:(\d+) y1:(\d+) y2:(\d+)/g)) {
      x0 = Math.min(x0, +m[1]); x1 = Math.max(x1, +m[2]); y0 = Math.min(y0, +m[3]); y1 = Math.max(y1, +m[4]);
    }
    if (x1 < 0) { warnings.push(`${band}/${name}: nothing left after keying (try a higher --high)`); continue; }
    const cx = Math.max(0, x0 - 2);
    const cy = Math.max(0, y0 - 2);
    const cw = even(Math.min(fw - cx, x1 - x0 + 4));
    const ch = even(Math.min(fh - cy, y1 - y0 + 4));
    if (cw >= fw - 4 && ch >= fh - 4) warnings.push(`${band}/${name}: the key kept the whole frame; lower --high or light the green screen more evenly`);

    // 2. Key, despill, clean the edge, crop, scale, pad, bake the loop crossfade; then the three outputs.
    const fade = !flag('no-loop-fade') && len > FADE * 4;
    const clean = `despill=type=green:mix=0.6:expand=0:alpha=0,format=yuva444p,`
      + `erosion=threshold0=0:threshold1=0:threshold2=0,gblur=sigma=0.7:planes=8,`
      + `crop=${cw}:${ch}:${cx}:${cy},scale=-2:${HEIGHT - PAD * 2}:flags=lanczos,pad=iw+${PAD * 2}:ih+${PAD * 2}:${PAD}:${PAD}:color=black@0`;
    const loop = fade
      ? `split=2[a][b];[a]trim=start=${FADE},setpts=PTS-STARTPTS[m];[b]trim=end=${FADE},setpts=PTS-STARTPTS[h];[m][h]xfade=transition=fade:duration=${FADE}:offset=${(len - FADE * 2).toFixed(3)}`
      : 'null';
    const outs = flag('prores') ? 4 : 3;
    // Video in BT.709 and tagged so: browsers decode untagged video as BT.709, and ffmpeg's default (BT.601) would shift
    // the colours (orange turns olive). The poster stays RGB.
    const yuv = 'out_color_matrix=bt709:out_range=tv';
    const graph = `${keyer('0:v', 'keyed')};[keyed]${clean},${loop},format=yuva444p,split=${outs}[d0][s][p0]${outs === 4 ? '[q]' : ''};`
      + `[d0]scale=${yuv},format=yuva420p[d];[s]scale=-2:${MOBILE}:flags=lanczos:${yuv},format=yuva420p[s2];[p0]format=rgba[p]`;
    const webm = join(out, `${slug}.webm`);
    const vp9 = (rate) => ['-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-crf', '34', '-b:v', rate, '-auto-alt-ref', '0', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '3', '-an'];
    run([...range, '-filter_complex', graph,
      '-map', '[d]', ...vp9('1.8M'), webm,
      '-map', '[s2]', ...vp9('0.7M'), join(out, `${slug}-720.webm`),
      '-map', '[p]', '-frames:v', '1', '-update', '1', join(out, `${slug}.png`),
      ...(outs === 4 ? ['-map', '[q]', '-c:v', 'prores_ks', '-profile:v', '4444', '-pix_fmt', 'yuva444p10le', '-an', join(out, `${slug}.prores.mov`)] : []),
    ]);
    // The poster as WebP too (the photo loader prefers it).
    run(['-i', join(out, `${slug}.png`), '-c:v', 'libwebp', '-quality', '90', join(out, `${slug}.webp`)]);

    const size = statSync(webm).size;
    if (size > MAX_BYTES) warnings.push(`${band}/${slug}.webm is ${(size / 1048576).toFixed(1)} MB (target ≤ 3 MB): trim it with --start/--end`);
    done.push({ band, slug, size, mobile: statSync(join(out, `${slug}-720.webm`)).size, seconds: fade ? len - FADE : len });
  }
}

for (const d of done) {
  console.log(`${d.band}/${d.slug}: ${d.seconds.toFixed(1)} s loop, ${(d.size / 1048576).toFixed(2)} MB (720p: ${(d.mobile / 1048576).toFixed(2)} MB)`);
}
for (const w of warnings) console.log(`Note: ${w}`);
if (done.length) {
  console.log('\nIn BAND_MEMBERS (src/lib/event.ts), give each member a video (add `mov` once you have the Safari file):');
  for (const d of done) console.log(`    photo: memberPhoto('${d.band}', '${d.slug}'), video: { webm: '/bands/${d.band}/members/${d.slug}.webm', poster: '/bands/${d.band}/members/${d.slug}.png' },`);
}
