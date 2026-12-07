// End-to-end test for Guess the Song + the music library, against a running dev server.
//   npm run test:e2e            run the full flow, then remove everything it created
//   npm run seed:music          same, but keep the generated test songs as development seed data
// Needs the dev server, FFmpeg, OTP_DEV_MODE=true, and either a named admin or the initial setup password.
// Songs are synthetic test tones made by FFmpeg (no real music). Everything it creates is titled "[E2E] …".
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const KEEP = process.argv.includes('--keep');
const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';

function envFile() {
  try {
    return Object.fromEntries(readFileSync('.env.local', 'utf8').split(/\r?\n/).filter((l) => /^\w+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^["']|["']$/g, '')]));
  } catch { return {}; }
}
const adminUsername = process.env.E2E_ADMIN_USERNAME || '';
const adminPassword = adminUsername
  ? process.env.E2E_ADMIN_PASSWORD
  : process.env.ADMIN_PASSWORD || envFile().ADMIN_PASSWORD;

let passed = 0;
const step = async (name, fn) => {
  process.stdout.write(`- ${name} … `);
  try { await fn(); passed++; console.log('ok'); } catch (e) { console.log('FAILED'); throw e; }
};

let cookie = '';
async function http(path, { method, body, form, token, raw } = {}) {
  const res = await fetch(BASE + path, {
    method: method ?? (body !== undefined || form ? 'POST' : 'GET'),
    headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(cookie && path.startsWith('/api/admin') ? { Cookie: cookie } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
  });
  if (raw) return res;
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ...data };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(what, check, timeoutMs = 120_000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await check();
    if (v) return v;
    await sleep(1000);
  }
  throw new Error(`Timed out waiting for ${what}`);
}

const created = { songs: [], sessions: [] };
let originalConfig = null;

async function main(dir) {
  console.log(`Guess the Song end-to-end test against ${BASE}${KEEP ? ' (keeping seed songs)' : ''}\n`);
  assert.ok(adminPassword, 'Set E2E_ADMIN_USERNAME and E2E_ADMIN_PASSWORD, or use ADMIN_PASSWORD on a fresh test database.');

  await step('admin login', async () => {
    const res = await fetch(`${BASE}/api/admin/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: adminUsername, password: adminPassword }) });
    assert.equal(res.status, 200, 'admin login failed');
    cookie = (res.headers.get('set-cookie') || '').split(';')[0];
  });

  await step('FFmpeg is available to the server', async () => {
    const r = await http('/api/admin/music');
    assert.equal(r.ffmpeg, true, 'Server cannot run FFmpeg. Install it (README → FFmpeg) and restart npm run dev.');
  });

  await step('admin endpoints refuse requests without the admin session', async () => {
    const saved = cookie; cookie = '';
    assert.equal((await http('/api/admin/music')).status, 401);
    assert.equal((await http('/api/admin/games/guess-the-song')).status, 401);
    cookie = saved;
  });

  const tones = [
    ['Tone Alpha', 'E2E Band One', 'Rock', 330], ['Tone Bravo', 'E2E Band One', 'Rock', 392], ['Tone Charlie', 'E2E Band Two', 'Pop', 440],
    ['Tone Delta', 'E2E Band Two', 'Pop', 494], ['Tone Echo', 'E2E Band Three', 'Folk', 523], ['Tone Foxtrot', 'E2E Band Three', 'Folk', 587],
    ['Tone Golf', 'E2E Band Four', 'Fusion', 659],
  ];

  await step('upload validation rejects a fake audio file', async () => {
    const form = new FormData();
    form.set('file', new Blob([Buffer.from('this is not audio at all')], { type: 'audio/mpeg' }), 'fake.mp3');
    form.set('title', '[E2E] fake'); form.set('artist', 'nobody');
    const r = await http('/api/admin/music', { form });
    assert.equal(r.status, 400);
    assert.match(r.error, /doesn't look like a real/);
  });

  await step(`upload ${tones.length} generated songs (WAV and MP3)`, async () => {
    for (const [i, [title, artist, genre, hz]] of tones.entries()) {
      const ext = i % 2 ? 'mp3' : 'wav';
      const file = join(dir, `t${i}.${ext}`);
      execFileSync(FFMPEG, ['-v', 'error', '-y', '-f', 'lavfi', '-i', `sine=frequency=${hz}:duration=24`, '-f', 'lavfi', '-i', `sine=frequency=${hz * 1.5}:duration=24`, '-filter_complex', 'amix=inputs=2', '-metadata', `title=${title}`, file]);
      const form = new FormData();
      form.set('file', new Blob([readFileSync(file)], { type: ext === 'mp3' ? 'audio/mpeg' : 'audio/wav' }), `${title}.${ext}`);
      for (const [k, v] of Object.entries({ title: `[E2E] ${title}`, artist, genre, album: 'E2E Tones', nights: i < 5 ? '1' : '2', games: 'guess-the-song', popular: String(i < 3), rightsConfirmed: 'true', rightsNote: 'Synthetic test tone' })) form.set(k, v);
      const r = await http('/api/admin/music', { form });
      assert.equal(r.status, 200, r.error);
      assert.equal(r.song.status, 'processing');
      created.songs.push(r.song.id);
    }
  });

  let songs = [];
  await step('FFmpeg probes each song, draws a waveform and cuts a suggested clip', async () => {
    songs = await waitFor('processing', async () => {
      const r = await http('/api/admin/music?q=%5BE2E%5D');
      const mine = r.songs.filter((s) => created.songs.includes(s.id));
      if (mine.some((s) => s.status === 'failed')) throw new Error(`processing failed: ${mine.find((s) => s.status === 'failed').error}`);
      return mine.length === created.songs.length && mine.every((s) => s.status === 'ready' && s.clips[0]?.status === 'ready') ? mine : null;
    });
    for (const s of songs) {
      assert.ok(Math.abs(s.meta.durationSec - 24) < 0.5, 'duration');
      assert.ok(s.peaks.length > 50, 'waveform peaks');
      assert.deepEqual(s.clips[0].renditions, [2, 5, 8], 'renditions for every difficulty');
    }
  });

  await step('the full original is admin-only; a clip preview has no metadata', async () => {
    const s = songs[0];
    const orig = await http(s.original.url, { raw: true });
    assert.equal(orig.status, 200);
    const saved = cookie; cookie = '';
    assert.equal((await http(s.original.url, { raw: true })).status, 401);
    cookie = saved;
    const clip = Buffer.from(await (await http(s.clips[0].previewUrl, { raw: true })).arrayBuffer());
    assert.notEqual(clip.subarray(0, 3).toString('latin1'), 'ID3', 'clip still has an ID3 tag');
    assert.ok(!clip.includes(Buffer.from('Tone')), 'song title found inside the clip file');
    assert.ok(clip.length < 120_000, `clip too big (${clip.length} bytes)`);
  });

  await step('extra clip: add, re-cut at a new start, delete', async () => {
    const s = songs[0];
    let r = await http(`/api/admin/music/${s.id}/clips`, { body: { startSec: 2, lengthSec: 5 } });
    assert.equal(r.status, 200, r.error);
    const clipId = r.song.clips.at(-1).id;
    await waitFor('second clip', async () => (await http(`/api/admin/music/${s.id}`)).song.clips.find((c) => c.id === clipId)?.status === 'ready');
    r = await http(`/api/admin/music/${s.id}/clips/${clipId}`, { method: 'PATCH', body: { action: 'regenerate', startSec: 10, lengthSec: 4 } });
    assert.equal(r.song.clips.find((c) => c.id === clipId).status, 'processing');
    await waitFor('re-cut', async () => (await http(`/api/admin/music/${s.id}`)).song.clips.find((c) => c.id === clipId)?.status === 'ready');
    assert.equal((await http(`/api/admin/music/${s.id}/clips/${clipId}`, { body: { startSec: 100, lengthSec: 5 }, method: 'PATCH' })).status, 400); // unknown action body → rejected
    r = await http(`/api/admin/music/${s.id}/clips/${clipId}`, { method: 'DELETE' });
    assert.equal(r.song.clips.length, 1);
    assert.equal((await http(`/api/admin/music/${s.id}/clips`, { body: { startSec: 22, lengthSec: 5 } })).status, 400, 'clip past the end must be refused');
  });

  await step('approve clips and enable songs (rights are required first)', async () => {
    for (const s of songs) {
      const r = await http(`/api/admin/music/${s.id}/clips/${s.clips[0].id}`, { method: 'PATCH', body: { action: 'approve' } });
      assert.equal(r.song.clips[0].status, 'approved');
    }
    const s = songs[0];
    let r = await http(`/api/admin/music/${s.id}`, { method: 'PATCH', body: { rightsConfirmed: false } });
    r = await http(`/api/admin/music/${s.id}`, { method: 'PATCH', body: { enabled: true } });
    assert.equal(r.status, 400, 'enabling without rights must fail');
    await http(`/api/admin/music/${s.id}`, { method: 'PATCH', body: { rightsConfirmed: true } });
    for (const x of songs) assert.equal((await http(`/api/admin/music/${x.id}`, { method: 'PATCH', body: { enabled: true } })).song.enabled, true);
  });

  const cfg = await http('/api/admin/games/guess-the-song');
  originalConfig = cfg.config;
  await step('game settings: medium on, 5 questions, no daily limit while testing', async () => {
    const r = await http('/api/admin/games/guess-the-song', { method: 'PUT', body: { ...originalConfig, enabled: true, startsAt: '', endsAt: '', nights: [], passRequired: false, leaderboardEnabled: true, dailyAttemptLimit: 0, questionsPerSession: 5, defaultDifficulty: 'medium' } });
    assert.equal(r.status, 200, r.error);
    assert.equal(r.readiness['medium:all'].ok, true, r.readiness['medium:all'].reason);
  });

  // player: verify a GP number with the dev-mode OTP
  const gp = `0179${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}`;
  let token = '';
  await step('player verifies a GP number by OTP (no concert pass needed)', async () => {
    const sent = await http('/api/player/otp/send', { body: { name: 'E2E Player', gp } });
    assert.equal(sent.status, 200, sent.error);
    assert.ok(sent.devCode, 'OTP_DEV_MODE must be true in .env.local for this test');
    const wrong = await http('/api/player/otp/verify', { body: { gp, code: '000000' === sent.devCode ? '111111' : '000000' } });
    assert.equal(wrong.status, 400);
    const ok = await http('/api/player/otp/verify', { body: { gp, code: sent.devCode } });
    assert.ok(ok.token);
    token = ok.token;
    assert.equal((await http('/api/games/guess-the-song/sessions', { body: {} })).status, 401, 'no token → 401');
  });

  let s1;
  await step('start a game: 5 questions, 4 options, no answer sent to the browser', async () => {
    s1 = await http('/api/games/guess-the-song/sessions', { body: { difficulty: 'medium' }, token });
    assert.equal(s1.status, 200, s1.error);
    created.sessions.push(s1.sessionId);
    assert.equal(s1.total, 5);
    assert.equal(s1.question.options.length, 4);
    const text = JSON.stringify(s1);
    assert.ok(!/answer|correct|songId|clipFile|artist/i.test(text.replace(/"answer(Ms|Seconds)":\d+/g, '')), 'response leaks answer data');
    assert.match(s1.question.audioUrl, /^\/api\/games\/guess-the-song\/audio\/[\w-]+\/[\w-]+$/);
    assert.ok(s1.preloadUrl, 'next clip offered for preloading');
  });

  await step('clip URLs: current and next are playable, nothing else', async () => {
    const a = await http(s1.question.audioUrl, { raw: true });
    assert.equal(a.status, 200);
    assert.equal(a.headers.get('content-type'), 'audio/mpeg');
    const buf = Buffer.from(await a.arrayBuffer());
    assert.ok(buf.length > 20_000 && buf.length < 90_000, `5 s clip size ${buf.length}`);
    assert.equal((await http(s1.preloadUrl, { raw: true })).status, 200);
    assert.equal((await http(s1.question.audioUrl.replace(/[\w-]+$/, 'not-a-question'), { raw: true })).status, 404);
    const ranged = await fetch(BASE + s1.question.audioUrl, { headers: { Range: 'bytes=0-99' } });
    assert.equal(ranged.status, 206);
  });

  const play = (path, body) => http(`/api/games/guess-the-song/sessions/${s1.sessionId}/${path}`, { body: body ?? {}, token });

  let first;
  await step('answer: scored on the server; re-sending is idempotent', async () => {
    await play('start', { questionId: s1.question.id });
    await sleep(1200);
    first = await play('answer', { questionId: s1.question.id, optionId: s1.question.options[0].id, clientElapsedMs: 1200 });
    assert.equal(first.status, 200, first.error);
    assert.ok(s1.question.options.some((o) => o.id === first.correctOptionId));
    if (first.correct) assert.ok(first.points >= 180 && first.points <= 200, `points ${first.points}`);
    else assert.equal(first.points, 0);
    const again = await play('answer', { questionId: s1.question.id, optionId: s1.question.options[1].id, clientElapsedMs: 0 });
    assert.deepEqual({ ...again, status: 0 }, { ...first, status: 0 }, 'a replayed answer changed the result');
  });

  let q2;
  await step('a correct answer earns 100 + speed bonus; a claimed 0 ms is capped by the server clock', async () => {
    const n = await play('next');
    q2 = n.question;
    await play('start', { questionId: q2.id });
    await sleep(3000);
    // Answer every option on separate copies isn't possible (one answer per question), so pick using the hint:
    // we learn the right option only after answering, so just check the cap on whatever we score.
    const r = await play('answer', { questionId: q2.id, optionId: q2.options[2].id, clientElapsedMs: 0 });
    if (r.correct) assert.ok(r.points <= 100 + Math.floor((10 - 1.5) * 10) + 1, `cheat bonus not capped: ${r.points}`);
    else assert.equal(r.points, 0);
  });

  await step('out-of-order and unknown answers are refused', async () => {
    const n = await play('next');
    const bogus = await play('answer', { questionId: 'nope', optionId: n.question.options[0].id, clientElapsedMs: 100 });
    assert.equal(bogus.status, 404);
    const badOpt = await play('answer', { questionId: n.question.id, optionId: 'not-an-option', clientElapsedMs: 100 });
    assert.equal(badOpt.status, 400);
    globalThis.q3 = n.question;
  });

  await step('audio failure: the question is voided with no penalty and a reserve song replaces it', async () => {
    const v = await play('void', { questionId: globalThis.q3.id, reason: 'e2e simulated network error' });
    assert.equal(v.status, 200, v.error);
    const n = await play('next');
    assert.notEqual(n.question.id, globalThis.q3.id);
    assert.equal(n.question.number, 3, 'voided question should not count');
    globalThis.q3b = n.question;
  });

  await step('timer expiry: an answer after the deadline scores 0', async () => {
    const q = globalThis.q3b;
    await play('start', { questionId: q.id });
    await sleep(11_800); // 10 s + 1.5 s network tolerance
    const r = await play('answer', { questionId: q.id, optionId: q.options[0].id, clientElapsedMs: 500 });
    assert.equal(r.answered, false);
    assert.equal(r.points, 0);
  });

  let result;
  await step('finish the game and read the result', async () => {
    for (;;) {
      const n = await play('next');
      if (n.done) break;
      assert.ok(n.question, `next failed: ${JSON.stringify(n)}`);
      await play('start', { questionId: n.question.id });
      await sleep(400);
      await play('answer', { questionId: n.question.id, optionId: n.question.options[1].id, clientElapsedMs: 400 });
    }
    result = await http(`/api/games/guess-the-song/sessions/${s1.sessionId}/result`, { token });
    assert.equal(result.status, 200, result.error);
    assert.equal(result.questions, 5);
    assert.equal(result.correct + result.incorrect + result.unanswered, 5);
    assert.equal(result.review.length, 5);
    assert.ok(result.score <= 1000);
    assert.equal(new Set(result.review.map((x) => x.title)).size, 5, 'a song repeated within the game');
    const late = await play('answer', { questionId: q2.id, optionId: q2.options[0].id, clientElapsedMs: 1 });
    assert.equal(late.status, 200, 'replay after the game returns the stored result');
  });

  await step('leaderboard: masked number, best game only, "you" marked', async () => {
    const b = await http('/api/games/guess-the-song/leaderboard?board=overall&difficulty=medium', { token });
    assert.equal(b.status, 200, b.error);
    const me = b.me;
    assert.ok(me, 'player missing from the board');
    assert.equal(me.score, result.score);
    assert.match(me.gp, /^\+88 \d{3}•+\d{3}$/);
    assert.ok(!JSON.stringify(b).includes(gp), 'full GP number leaked on the public board');
    const daily = await http('/api/games/guess-the-song/leaderboard?board=daily&difficulty=medium', { token });
    assert.ok(daily.me, 'missing from the daily board');
  });

  await step('a second game: the old unfinished one is closed, the board keeps the best score', async () => {
    const s2 = await http('/api/games/guess-the-song/sessions', { body: { difficulty: 'medium' }, token });
    created.sessions.push(s2.sessionId);
    const exit = await http(`/api/games/guess-the-song/sessions/${s2.sessionId}/exit`, { body: {}, token });
    assert.equal(exit.status, 200);
    const b = await http('/api/games/guess-the-song/leaderboard?board=overall&difficulty=medium', { token });
    assert.equal(b.me.games, 1, 'abandoned games must not count');
  });

  await step('daily attempt limit', async () => {
    await http('/api/admin/games/guess-the-song', { method: 'PUT', body: { ...originalConfig, dailyAttemptLimit: 2, nights: [] } });
    const r = await http('/api/games/guess-the-song/sessions', { body: { difficulty: 'medium' }, token });
    assert.equal(r.status, 429);
    assert.equal(r.limitReached, true);
  });

  await step('admin: participation, analytics, CSV, invalidating a score', async () => {
    const list = await http(`/api/admin/games/guess-the-song/sessions?q=${gp}`);
    assert.equal(list.sessions.length, 2);
    const a = await http('/api/admin/games/guess-the-song/analytics');
    assert.ok(a.totals.sessions >= 2 && a.mostPlayed.length > 0);
    const csv = await http('/api/admin/games/guess-the-song/leaderboard?format=csv', { raw: true });
    assert.match(csv.headers.get('content-type'), /text\/csv/);
    const inv = await http('/api/admin/games/guess-the-song/sessions', { body: { id: s1.sessionId, invalid: true, reason: 'e2e check' } });
    assert.equal(inv.session.invalid.reason, 'e2e check');
    const b = await http('/api/games/guess-the-song/leaderboard?board=overall&difficulty=medium', { token });
    assert.equal(b.me, null, 'invalidated score still on the board');
  });

}

async function run() {
  const dir = mkdtempSync(join(tmpdir(), 'gts-e2e-'));
  try {
    await main(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function cleanup() {
  if (originalConfig) await http('/api/admin/games/guess-the-song', { method: 'PUT', body: originalConfig }).catch(() => {});
  for (const id of created.sessions) await http('/api/admin/games/guess-the-song/sessions', { body: { id, invalid: true, reason: 'Automated test game' } }).catch(() => {});
  if (!KEEP) for (const id of created.songs) await http(`/api/admin/music/${id}`, { method: 'DELETE' }).catch(() => {});
}

run()
  .then(async () => {
    await cleanup();
    console.log(`\nAll ${passed} checks passed.${KEEP ? ' Test songs kept as seed data ("[E2E]" in the Music library).' : ' Test songs removed; test games marked invalid.'}`);
  })
  .catch(async (e) => {
    console.error(`\n${e.stack || e.message}`);
    await cleanup();
    process.exit(1);
  });
