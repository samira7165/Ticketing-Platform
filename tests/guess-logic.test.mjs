// Unit tests for Guess the Song rules. Run: npm test  (Node 22.6+ runs the .ts module directly)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CONFIG, cleanConfig, compareEntries, effectiveElapsed, maxSessionScore, pickDistractors, periodStart,
  planQuestions, rankPlayers, readiness, scoreAnswer, summarise, normTitle,
} from '../src/lib/games/guess/logic.ts';

// Deterministic random numbers so failures are reproducible.
const seeded = (seed = 42) => () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const song = (id, title, artist, genre = 'Rock', popular = false) => ({ id, title, artist, genre, popular });

const LIB = [
  song('a1', 'Shohor', 'Band A', 'Rock', true), song('a2', 'Nodi', 'Band A', 'Rock'), song('a3', 'Megh', 'Band A', 'Rock'),
  song('b1', 'Brishti', 'Band B', 'Rock', true), song('b2', 'Rasta', 'Band B', 'Pop'), song('c1', 'Akash', 'Band C', 'Folk', true),
  song('c2', 'Mati', 'Band C', 'Folk'), song('d1', 'Gaan', 'Band D', 'Pop'), song('d2', 'Raat', 'Band D', 'Pop'), song('e1', 'Bhalobasha', 'Band E', 'Fusion'),
];

test('score: 100 + floor(seconds left × 10), max 200 per question', () => {
  const s = DEFAULT_CONFIG.scoring;
  assert.equal(scoreAnswer(true, 0, 10_000, s), 200);
  assert.equal(scoreAnswer(true, 3_450, 10_000, s), 165); // 6.55 s left → floor(65.5) = 65
  assert.equal(scoreAnswer(true, 10_000, 10_000, s), 100);
  assert.equal(scoreAnswer(true, 12_000, 10_000, s), 100); // never negative bonus
  assert.equal(scoreAnswer(false, 1_000, 10_000, s), 0);
  assert.equal(maxSessionScore(DEFAULT_CONFIG, 'medium'), 1000);
});

test('timing: the client can claim at most the network tolerance', () => {
  assert.equal(effectiveElapsed(2_000, 2_300, 1_500), 2_000); // honest client with latency: trusted
  assert.equal(effectiveElapsed(0, 5_000, 1_500), 3_500); // cheater says 0 ms after 5 s: floored
  assert.equal(effectiveElapsed(9_000, 4_000, 1_500), 4_000); // can't be slower than the server saw
  assert.equal(effectiveElapsed('nonsense', 4_000, 1_500), 4_000);
  assert.equal(effectiveElapsed(-50, 200, 1_500), 0);
});

test('questions: requested count, no repeated songs, 4 distinct titles including the answer', () => {
  for (let seed = 1; seed < 30; seed++) {
    const qs = planQuestions(LIB, LIB, 5, 2, 'medium', seeded(seed));
    assert.equal(qs.length, 7);
    assert.equal(new Set(qs.map((q) => q.songId)).size, 7, 'a song repeated in one game');
    for (const q of qs) {
      assert.equal(q.options.length, 4);
      assert.equal(new Set(q.options.map((o) => normTitle(o.title))).size, 4, 'ambiguous duplicate titles');
      assert.ok(q.options.some((o) => o.id === q.songId), 'answer missing from options');
    }
  }
});

test('questions: the answer lands in every position across games', () => {
  const positions = new Set();
  for (let seed = 1; seed < 60; seed++) {
    for (const q of planQuestions(LIB, LIB, 5, 0, 'medium', seeded(seed))) positions.add(q.options.findIndex((o) => o.id === q.songId));
  }
  assert.deepEqual([...positions].sort(), [0, 1, 2, 3]);
});

test('questions: duplicate titles (even with different spelling) never appear twice', () => {
  const lib = [...LIB, song('x1', 'SHOHOR!', 'Band Z', 'Rock'), song('x2', 'shohor', 'Band Y', 'Pop')];
  for (let seed = 1; seed < 20; seed++) {
    const qs = planQuestions(lib, lib, 5, 0, 'medium', seeded(seed));
    const titles = qs.map((q) => normTitle(q.options.find((o) => o.id === q.songId).title));
    assert.equal(new Set(titles).size, titles.length);
    for (const q of qs) assert.equal(new Set(q.options.map((o) => normTitle(o.title))).size, 4);
  }
});

test('difficulty: hard prefers the same artist, easy avoids it, medium prefers the same genre', () => {
  const target = LIB[0]; // Band A, Rock
  const hard = pickDistractors(target, LIB, 'hard', seeded(3));
  assert.equal(hard.filter((d) => d.artist === 'Band A').length, 2, 'hard should use both other Band A songs');
  const easy = pickDistractors(target, LIB, 'easy', seeded(3));
  assert.equal(easy.filter((d) => d.artist === 'Band A').length, 0);
  const medium = pickDistractors(target, LIB, 'medium', seeded(3));
  assert.ok(medium.some((d) => d.genre === 'Rock' && d.artist !== 'Band A'), 'medium should include a same-genre song by another band');
});

test('easy mode plays popular songs first', () => {
  const qs = planQuestions(LIB, LIB, 3, 0, 'easy', seeded(9));
  assert.ok(qs.every((q) => LIB.find((s) => s.id === q.songId).popular));
});

test('readiness: blocks games the library cannot fill', () => {
  assert.equal(readiness(LIB.slice(0, 3), LIB.slice(0, 3), 5).ok, false); // < 4 titles
  assert.equal(readiness(LIB.slice(0, 4), LIB, 5).ok, false); // 4 playable songs, 5 questions
  assert.equal(readiness(LIB, LIB, 5).ok, true);
  assert.equal(planQuestions(LIB.slice(0, 3), LIB.slice(0, 3), 5, 0, 'medium', seeded(1)).length, 0);
});

test('summary: voided questions are not counted, accuracy and average time', () => {
  const s = summarise([
    { correct: true, answered: true, voided: false, elapsedMs: 2000, points: 180 },
    { correct: false, answered: true, voided: false, elapsedMs: 4000, points: 0 },
    { correct: false, answered: false, voided: false, elapsedMs: 10000, points: 0 },
    { correct: false, answered: false, voided: true, elapsedMs: 0, points: 0 },
    { correct: true, answered: true, voided: false, elapsedMs: 3000, points: 170 },
  ]);
  assert.deepEqual(s, { score: 350, questions: 4, correct: 2, incorrect: 1, unanswered: 1, accuracy: 50, avgResponseMs: 3000 });
});

test('leaderboard: best game per player (never a total), then accuracy, then speed', () => {
  const e = (playerId, score, accuracy, avgResponseMs, finishedAt = 1) => ({ playerId, score, accuracy, avgResponseMs, finishedAt });
  const rows = rankPlayers([
    e('p1', 500, 60, 3000), e('p1', 700, 80, 4000), e('p1', 300, 40, 5000), // p1 plays 3 times: best 700
    e('p2', 700, 80, 2500), // same score and accuracy, faster → above p1
    e('p3', 700, 100, 6000), // same score, more accurate → first
    e('p4', 900, 80, 3000, 5),
  ]);
  assert.deepEqual(rows.map((r) => [r.entry.playerId, r.entry.score]), [['p4', 900], ['p3', 700], ['p2', 700], ['p1', 700]]);
  assert.equal(rows.find((r) => r.entry.playerId === 'p1').games, 3);
  assert.ok(compareEntries(e('x', 1, 1, 1, 1), e('y', 1, 1, 1, 2)) < 0, 'earlier finish wins a full tie');
});

test('config: values are clamped and the default difficulty is always on', () => {
  const c = cleanConfig({ questionsPerSession: 99, defaultDifficulty: 'hard', difficulties: { ...DEFAULT_CONFIG.difficulties, hard: { enabled: false, clipSeconds: 0.2, answerSeconds: 500 } }, nights: [1, 7], scoring: { basePoints: -5, bonusPerSecond: 10 } }, DEFAULT_CONFIG, [1, 2, 3]);
  assert.equal(c.questionsPerSession, 20);
  assert.equal(c.difficulties.hard.enabled, true);
  assert.equal(c.difficulties.hard.clipSeconds, 1);
  assert.equal(c.difficulties.hard.answerSeconds, 60);
  assert.deepEqual(c.nights, [1]);
  assert.equal(c.scoring.basePoints, 0);
  assert.throws(() => cleanConfig({ startsAt: '2026-12-10T00:00:00Z', endsAt: '2026-12-01T00:00:00Z' }, DEFAULT_CONFIG, [1]), /end date/);
});

test('leaderboard reset: weekly starts Saturday 00:00 Dhaka, monthly on the 1st', () => {
  const wed = Date.parse('2026-12-02T10:00:00+06:00'); // a Wednesday
  assert.equal(new Date(periodStart('weekly', wed)).toISOString(), '2026-11-27T18:00:00.000Z'); // Sat 28 Nov 00:00 +06
  assert.equal(new Date(periodStart('monthly', wed)).toISOString(), '2026-11-30T18:00:00.000Z'); // 1 Dec 00:00 +06
  assert.equal(periodStart('never', wed), 0);
});
