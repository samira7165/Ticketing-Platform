// Two synthetic green-screen clips for testing the video members, like a band would film them: a figure that sways
// and bobs and moves an arm in front of a green backdrop, with soft edges and green spill (blur + H.264 chroma), so the
// keying, despill and edge clean-up get a real workout. Used only for /experience?members=test on the dev server.
//
//   node scripts/make-test-videos.mjs   → assets-src/members/test/clip-a.mp4, clip-b.mp4
//   then: node scripts/prepare-member-video.mjs test
//
// The figure is drawn in Chromium's canvas (Playwright) and animated by ffmpeg.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';

const out = join(process.cwd(), 'assets-src', 'members', 'test');
mkdirSync(out, { recursive: true });
const tmp = join(tmpdir(), `test-videos-${process.pid}`);
mkdirSync(tmp, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage();
const parts = await page.evaluate(() => {
  const draw = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d')); return c.toDataURL('image/png'); };
  const looks = { a: { shirt: '#d9622b', legs: '#2f4a7a', skin: '#c58c66', hair: '#1d1410' }, b: { shirt: '#b8323a', legs: '#1b1b1f', skin: '#a8714f', hair: '#2a1a12' } };
  const out = {};
  for (const [k, c] of Object.entries(looks)) {
    // Body without the right arm (that one is a separate layer, so it can move).
    out[`body-${k}`] = draw(420, 1500, (g) => {
      g.translate(210, 0);
      g.fillStyle = c.legs;
      g.beginPath(); g.roundRect(-78, 700, 70, 760, 30); g.fill();
      g.beginPath(); g.roundRect(8, 700, 70, 760, 30); g.fill();
      g.fillStyle = '#111'; g.beginPath(); g.roundRect(-92, 1430, 96, 46, 18); g.fill(); g.beginPath(); g.roundRect(-4, 1430, 96, 46, 18); g.fill();
      g.fillStyle = c.shirt;
      g.beginPath(); g.moveTo(-120, 300); g.quadraticCurveTo(0, 250, 120, 300); g.lineTo(100, 740); g.lineTo(-100, 740); g.closePath(); g.fill();
      g.beginPath(); g.roundRect(-150, 300, 52, 380, 26); g.fill(); // left arm
      g.fillStyle = c.skin;
      g.beginPath(); g.ellipse(-124, 700, 28, 34, 0, 0, Math.PI * 2); g.fill();
      g.fillRect(-26, 200, 52, 80);
      g.beginPath(); g.ellipse(0, 150, 78, 98, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = c.hair;
      g.beginPath(); g.ellipse(0, 110, 84, 70, 0, Math.PI, 0); g.fill();
    });
    out[`arm-${k}`] = draw(120, 460, (g) => {
      g.fillStyle = c.shirt; g.beginPath(); g.roundRect(34, 20, 52, 380, 26); g.fill();
      g.fillStyle = c.skin; g.beginPath(); g.ellipse(60, 420, 28, 34, 0, 0, Math.PI * 2); g.fill();
    });
  }
  return out;
});
await browser.close();
for (const [name, url] of Object.entries(parts)) writeFileSync(join(tmp, `${name}.png`), Buffer.from(url.split(',')[1], 'base64'));

for (const [k, period, green] of [['a', 4, '0x00b140'], ['b', 3, '0x1fbf3a']]) {
  const file = join(out, `clip-${k}.mp4`);
  // Green backdrop (with a soft lighting falloff, like a real one), the body swaying and bobbing, the arm swinging.
  const graph = [
    `color=c=${green}:s=1080x1920:d=10:r=30,format=rgb24,vignette=angle=0.6[bg]`,
    `[1:v]loop=-1:1:0,setpts=N/30/TB[body]`,
    `[2:v]loop=-1:1:0,setpts=N/30/TB,rotate=a='0.25*sin(2*PI*t/${period / 2})':c=none:ow=rotw(0.3):oh=roth(0.3)[arm]`,
    `[bg][body]overlay=x='(W-w)/2+40*sin(2*PI*t/${period})':y='300+8*sin(4*PI*t/${period})':shortest=1[s1]`,
    `[s1][arm]overlay=x='W/2-4+40*sin(2*PI*t/${period})':y='575+8*sin(4*PI*t/${period})':shortest=1,gblur=sigma=1.6,format=yuv420p[v]`,
  ].join(';');
  execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'anullsrc', '-i', join(tmp, `body-${k}.png`), '-i', join(tmp, `arm-${k}.png`),
    '-filter_complex', graph, '-map', '[v]', '-t', '10', '-c:v', 'libx264', '-crf', '20', '-preset', 'veryfast', file], { stdio: 'inherit' });
  console.log(`Wrote ${file}`);
}
rmSync(tmp, { recursive: true, force: true });
