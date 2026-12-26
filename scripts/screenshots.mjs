// Playwright screenshots of every public page, plus the landing page at 5 scroll positions with and
// without reduced motion. Also reports horizontal overflow (anything wider than the viewport) and console errors.
//
//   node scripts/screenshots.mjs [baseUrl=http://localhost:3000] [outDir=.screenshots]
//
// Needs `npx playwright install chromium` once.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:3000';
const out = process.argv[3] || '.screenshots';
mkdirSync(out, { recursive: true });

const PAGES = ['/', '/register', '/merch', '/lyrics', '/game', '/game/finish-the-line', '/game/finish-the-line/leaderboard',
  '/game/guess-the-song', '/game/guess-the-song/leaderboard', '/game/sa-re-ga-run', '/game/sing-the-note',
  '/going', '/poster', '/moments', '/contest', '/requests'];
const WIDTHS = [390, 1440];
const slug = (p) => (p === '/' ? 'home' : p.slice(1).replaceAll('/', '_'));

const browser = await chromium.launch();
const problems = [];

async function open(width, reduced) {
  const ctx = await browser.newContext({
    viewport: { width, height: width < 600 ? 844 : 900 },
    deviceScaleFactor: 1,
    reducedMotion: reduced ? 'reduce' : 'no-preference',
    hasTouch: width < 600,
    isMobile: width < 600,
  });
  // Skip the once-per-session intro, except where a test asks for it.
  await ctx.addInitScript(() => { if (!location.search.includes('intro')) sessionStorage.setItem('gpc-intro', '1'); });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`${width}px ${page.url()}: console: ${m.text().slice(0, 200)}`); });
  page.on('pageerror', (e) => problems.push(`${width}px ${page.url()}: ${e.message}`));
  return { ctx, page };
}

async function overflow(page, label) {
  const found = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const bad = [];
    if (document.documentElement.scrollWidth > vw + 1) bad.push(`page is ${document.documentElement.scrollWidth}px wide`);
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      if (!r.width || getComputedStyle(el).position === 'fixed') continue;
      // Skip pieces inside intentional horizontal scrollers or clipped containers.
      if (el.closest('.back-viewport, .marquee, [data-rail], .band-strip, .gts-viz')) continue;
      let clipped = false;
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const o = getComputedStyle(p).overflowX;
        if (o === 'hidden' || o === 'clip' || o === 'auto' || o === 'scroll') { clipped = true; break; }
      }
      if (!clipped && r.right > vw + 1) bad.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} right edge ${Math.round(r.right)}`);
      if (bad.length > 6) break;
    }
    return bad;
  });
  for (const f of found) problems.push(`${label}: ${f}`);
}

for (const width of WIDTHS) {
  const { ctx, page } = await open(width, false);
  for (const p of PAGES) {
    await page.goto(base + p, { waitUntil: 'networkidle' });
    await page.waitForTimeout(900);
    await overflow(page, `${width}px ${p}`);
    await page.screenshot({ path: join(out, `${slug(p)}-${width}.png`), fullPage: p !== '/' });
  }
  await ctx.close();
}

// Landing: 5 scroll positions, with and without reduced motion.
for (const reduced of [false, true]) {
  for (const width of WIDTHS) {
    const { ctx, page } = await open(width, reduced);
    await page.goto(base + '/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1000);
    const h = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    for (const [i, f] of [0.12, 0.3, 0.5, 0.7, 0.92].entries()) {
      await page.evaluate((y) => window.scrollTo(0, y), Math.round(h * f));
      await page.waitForTimeout(1400);
      await page.screenshot({ path: join(out, `home-scroll${i + 1}-${width}${reduced ? '-reduced' : ''}.png`) });
    }
    await ctx.close();
  }
}

// The intro tear, mid-flight, once.
{
  const { ctx, page } = await open(1440, false);
  await page.goto(base + '/?intro', { waitUntil: 'commit' });
  await page.waitForTimeout(650);
  await page.screenshot({ path: join(out, 'home-intro-1440.png') });
  await ctx.close();
}

await browser.close();
console.log(problems.length ? `Problems:\n- ${[...new Set(problems)].join('\n- ')}` : 'No overflow or console errors found.');
console.log(`Screenshots in ${out}`);
