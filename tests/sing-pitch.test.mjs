// Unit tests for Sing the Note: pitch detection and the game rules. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decimate, detectPitch, median, rms, semitonesFor, semitonesFrom, semitonesNear } from '../src/lib/games/sing/pitch.ts';
import { BALL_X, LIVES, NOTES, nearestNote, newGame, nextNoteIndex, step, upcoming } from '../src/lib/games/sing/game.ts';

const SR = 48000;
const N = 2048;
// A voice-like tone: a fundamental plus harmonics (amplitudes per harmonic), with a little noise.
function tone(hz, harmonics = [1], noise = 0, seed = 7) {
  const buf = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    let v = 0;
    harmonics.forEach((a, h) => { v += a * Math.sin((2 * Math.PI * hz * (h + 1) * i) / SR); });
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    buf[i] = v * 0.2 + noise * (seed / 4294967296 - 0.5);
  }
  return buf;
}
const cents = (a, b) => 1200 * Math.log2(a / b);

test('pure tones across the singing range are found within 5 cents', () => {
  for (const hz of [82.4, 110, 146.8, 196, 261.6, 392, 523.3, 880]) {
    const r = detectPitch(tone(hz), SR);
    assert.ok(r, `no pitch for ${hz}`);
    assert.ok(Math.abs(cents(r.hz, hz)) < 5, `${hz} Hz read as ${r.hz.toFixed(2)}`);
    assert.ok(r.clarity > 0.95);
  }
});

test('a voice whose 2nd harmonic is louder than its fundamental is not read an octave up', () => {
  for (const hz of [110, 130.8, 220]) {
    const r = detectPitch(tone(hz, [0.5, 1, 0.6, 0.3, 0.15], 0.05), SR);
    assert.ok(r && Math.abs(cents(r.hz, hz)) < 10, `${hz} Hz read as ${r?.hz}`);
  }
});

test('the half-rate (decimated) buffer used in the browser gives the same answer', () => {
  const out = new Float32Array(N / 2);
  for (const hz of [98, 196, 440]) {
    const r = detectPitch(decimate(tone(hz, [0.6, 1, 0.4]), out), SR / 2);
    assert.ok(r && Math.abs(cents(r.hz, hz)) < 10, `${hz} Hz read as ${r?.hz}`);
  }
});

test('noise has no clear pitch, and silence is quiet', () => {
  const r = detectPitch(tone(200, [0], 1), SR);
  assert.ok(!r || r.clarity < 0.8, `noise clarity ${r?.clarity}`);
  assert.equal(rms(new Float32Array(N)), 0);
  assert.equal(detectPitch(new Float32Array(N), SR), null);
});

test('notes: semitones from Sa, folded by octave, and the nearest note', () => {
  const sa = 200;
  NOTES.forEach((n) => {
    const hz = sa * 2 ** (n.semi / 12);
    assert.ok(Math.abs(semitonesFrom(hz, sa) - n.semi) < 1e-9);
    assert.equal(nearestNote(semitonesFrom(hz, sa)), NOTES.indexOf(n));
    // Aiming at a note, the same note an octave lower or higher still reads as that note…
    assert.ok(Math.abs(semitonesNear(hz / 2, sa, n.semi) - n.semi) < 1e-9, `${n.name} an octave down`);
    assert.ok(Math.abs(semitonesNear(hz * 2, sa, n.semi) - n.semi) < 1e-9, `${n.name} an octave up`);
    // …and a different note never does, in any octave.
    for (const other of NOTES) {
      if (other.semi % 12 === n.semi % 12) continue;
      const wrong = sa * 2 ** (other.semi / 12);
      for (const k of [0.5, 1, 2]) assert.ok(Math.abs(semitonesNear(wrong * k, sa, n.semi) - n.semi) >= 0.99, `${other.name} passes for ${n.name}`);
    }
  });
  assert.ok(Math.abs(semitonesFor(sa * 2 ** (11 / 12) / 2, sa, 11) - 11) < 1e-9, 'low Ni aiming at Ni is Ni');
  assert.ok(Math.abs(semitonesFor(sa * 2 ** (7 / 12), sa, 0) - 7) < 1e-9, 'Pa aiming at Sa shows up at Pa, not wrapped down');
  assert.ok(Math.abs(semitonesFrom(100, 200)) < 1e-9, 'Sa an octave down is still Sa');
  assert.ok(Math.abs(semitonesFrom(sa * 2 ** (4 / 12) * 2, sa) - 4) < 1e-9, 'Ga an octave up is still Ga');
});

test('note order: the scale first, then steps of at most three notes, never the same note twice', () => {
  const seq = [];
  let last = 0;
  let seed = 3;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
  for (let i = 0; i < 200; i++) { last = nextNoteIndex(i, last, rnd); seq.push(last); }
  assert.deepEqual(seq.slice(0, 8), [0, 1, 2, 3, 4, 5, 6, 7]);
  for (let i = 8; i < seq.length; i++) {
    assert.ok(seq[i] !== seq[i - 1] && Math.abs(seq[i] - seq[i - 1]) <= 3 && seq[i] >= 0 && seq[i] < NOTES.length);
  }
  assert.equal(nextNoteIndex(20, 0, () => 0.999999), 3);
  assert.equal(median([5, 1, 3]), 3);
});

// ───────── the game itself, with simulated players ─────────

function play(singer, seconds = 90) {
  const g = newGame();
  const events = [];
  let seed = 11;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
  for (let t = 0; t < seconds && g.lives > 0; t += 1 / 60) events.push(...step(g, 1 / 60, singer(g), rnd));
  return { g, events };
}

test('game: a singer who hits every note gets through every wall, faster and faster', () => {
  const { g, events } = play((g) => ({ semi: upcoming(g) ? NOTES[upcoming(g).note].semi : 0, gravity: true }));
  assert.equal(g.lives, LIVES);
  assert.ok(g.passed >= 30, `passed ${g.passed}`);
  assert.ok(!events.some((e) => e.kind === 'hit'));
  const first = events.find((e) => e.kind === 'pass');
  assert.equal(first.points, 150, 'dead-centre first wall: 100 + 50 accuracy, no combo yet');
  assert.ok(events.filter((e) => e.kind === 'pass').at(-1).points > 300, 'the combo bonus grows');
});

test('game: a silent player sinks, hits three walls and the game ends', () => {
  const { g, events } = play(() => ({ semi: null, gravity: true }));
  assert.equal(g.lives, 0);
  assert.equal(events.filter((e) => e.kind === 'hit').length, LIVES);
  assert.equal(events.at(-1).kind, 'over');
  assert.equal(g.score, 0, 'the first wall is Sa, but a ball resting below Sa still misses it');
});

test('game: one note too high (a whole tone off) misses; a little flat still fits', () => {
  const off = play((g) => ({ semi: upcoming(g) ? NOTES[upcoming(g).note].semi + 2 : 0, gravity: true }));
  assert.equal(off.g.lives, 0);
  const flat = play((g) => ({ semi: upcoming(g) ? NOTES[upcoming(g).note].semi - 0.5 : 0, gravity: true }), 40);
  assert.equal(flat.g.lives, LIVES);
  assert.ok(flat.events.find((e) => e.kind === 'pass').points < 150, 'less accuracy bonus when off-centre');
  assert.ok(BALL_X > 0 && BALL_X < 1);
});
