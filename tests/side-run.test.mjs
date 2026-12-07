import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runnerVoiceGate } from '../src/lib/games/sing/pitch.ts';
import { advanceSideRun, gateOpening, gateX, gateY, groundY, newSideRun, pitchY, runnerCombo, runnerPitchY, runNotes, runTravel } from '../src/lib/games/sing/game.ts';

test('higher notes raise the ball up through the labeled openings', () => {
  assert.deepEqual(runNotes.map(({ semi }) => pitchY(semi)), [74, 58, 42, 26]);
  assert.equal(pitchY(3), 50);
  assert.ok(gateX(0.4, 0) < gateX(0, 0));
});

test('holding each upcoming note clears successive gates', () => {
  const run = newSideRun();
  for (let frame = 0; frame < 4_000 && run.score < 15; frame++) {
    advanceSideRun(run, 1 / 60, gateY(run.queue[0]), () => 0.9);
  }
  assert.equal(run.score, 15);
  assert.equal(run.avoided, 15);
});

test('gates have varied openings and wider spacing without jumping when the score changes', () => {
  const distances = [1, 2, 3, 4, 5].map((index) => gateX(0, index) - gateX(0, index - 1));
  assert.ok(distances.every((distance) => distance > 27));
  assert.ok(new Set(distances).size > 1);
  assert.notDeepEqual(gateOpening(0, 0), gateOpening(0, 1));
  assert.equal(gateX(1, 1, 0), gateX(0, 0, 1));
});

test('small pitch changes move the ball between note heights without snapping', () => {
  assert.equal(runnerPitchY(0), gateY(0));
  assert.ok(runnerPitchY(-0.25) > gateY(0));
  assert.ok(runnerPitchY(0.25) < gateY(0));
  assert.ok(runnerPitchY(0.5) < runnerPitchY(0.25));
  assert.equal(runnerPitchY(1), (gateY(0) + gateY(1)) / 2);
  assert.equal(runnerPitchY(2), gateY(1));
});

test('a mismatched gate pitch holds the ball at the same gate', () => {
  const correct = newSideRun();
  const wrong = newSideRun();
  for (let frame = 0; frame < 400; frame++) {
    if (correct.score === 0) advanceSideRun(correct, 1 / 60, gateY(0), undefined, 0.5, 0);
    if (wrong.score === 0) advanceSideRun(wrong, 1 / 60, gateY(0), undefined, 0.5, 1);
  }
  assert.equal(correct.score, 1);
  assert.equal(correct.avoided, 1);
  assert.equal(wrong.score, 0);
  assert.equal(wrong.avoided, 0);
  assert.equal(wrong.blocked, true);
  assert.equal(wrong.speed, 0);
  assert.match(wrong.event.label, /Sa to retry/);
});

test('pitch an octave above Sa rises and an octave below Sa sinks', () => {
  assert.ok(runnerPitchY(12) < runnerPitchY(5));
  assert.ok(runnerPitchY(-12) < groundY);
  assert.ok(runnerPitchY(-12) > runnerPitchY(-2));
  assert.ok(runnerPitchY(-2) > runnerPitchY(0));
});

test('mic gating accepts a quiet note after loud calibration and rejects the measured noise floor', () => {
  const noise = 0.001;
  const normal = 0.08;
  assert.equal(runnerVoiceGate(noise, noise, normal, 1, false).audible, false);
  assert.equal(runnerVoiceGate(0.003, noise, normal, 1, false).audible, true);
  assert.equal(runnerVoiceGate(0.0018, noise, normal, 1, true).audible, true);
});

test('a collision drops the ball, then pitch moves it vertically while the gate stays blocked', () => {
  const run = newSideRun();
  run.streak = 3;
  const misses = new Set();
  for (let frame = 0; frame < 300 && !run.blocked; frame++) {
    advanceSideRun(run, 1 / 60, gateY(3), () => 0.9);
    if (run.event?.sound === 'miss') misses.add(run.event);
  }
  assert.equal(misses.size, 1);
  assert.equal(run.score, 0);
  assert.equal(run.queue[0], 0);
  assert.equal(run.speed, 0);
  assert.equal(run.avoided, 0);
  assert.equal(run.streak, 0);
  const blockedProgress = run.progress;
  for (let frame = 0; frame < 31; frame++) advanceSideRun(run, 1 / 60, gateY(3));
  assert.ok(run.y > groundY - 1);
  for (let frame = 0; frame < 60; frame++) advanceSideRun(run, 1 / 60, gateY(3));
  assert.equal(run.progress, blockedProgress);
  assert.ok(Math.abs(run.y - gateY(3)) < 0.1);
  for (let frame = 0; frame < 300 && run.score === 0; frame++) {
    advanceSideRun(run, 1 / 60, gateY(0), () => 0.9);
  }
  assert.equal(run.score, 1);
  assert.equal(run.queue[0], 1);
  assert.equal(run.event.label, 'Gate cleared on retry');
  for (let frame = 0; frame < 400 && run.score === 1; frame++) {
    advanceSideRun(run, 1 / 60, gateY(1), () => 0.9);
  }
  assert.equal(run.score, 2);
  assert.equal(run.avoided, 1);
  assert.equal(run.streak, 1);
});

test('voice intensity changes speed without stopping travel, and expert is faster', () => {
  const quiet = newSideRun();
  const loud = newSideRun();
  const expert = newSideRun('expert');
  advanceSideRun(quiet, 0.1, gateY(0), undefined, 0);
  advanceSideRun(loud, 0.1, gateY(0), undefined, 1);
  advanceSideRun(expert, 0.1, gateY(0), undefined, 1);
  const traveled = (run) => runTravel(run.progress, run.score);
  assert.ok(traveled(quiet) > 0);
  assert.ok(traveled(loud) > traveled(quiet));
  assert.ok(traveled(expert) > traveled(loud));
});

test('sustained Sa floats through its gate at changing volume and silence lands', () => {
  const run = newSideRun();
  const sa = runnerPitchY(0);
  for (let frame = 0; frame < 400 && run.score < 1; frame++) {
    advanceSideRun(run, 1 / 60, sa, () => 0.9, frame % 2 ? 0 : 1, 0);
  }
  assert.equal(run.y, sa);
  assert.equal(run.score, 1);
  assert.equal(run.avoided, 1);
  const distance = runTravel(run.progress, run.score);
  for (let frame = 0; frame < 60; frame++) advanceSideRun(run, 1 / 60, groundY, undefined, null);
  assert.equal(runTravel(run.progress, run.score), distance);
  assert.equal(run.speed, 0);
  assert.equal(run.y, groundY);
});

test('notes build score and streak, and the pickup course grants all four power-ups', () => {
  const run = newSideRun();
  const acquired = new Set();
  for (let frame = 0; frame < 6000 && run.score < 12; frame++) {
    advanceSideRun(run, 1 / 60, gateY(run.queue[0]), () => 0.2);
    for (const [power, expiry] of Object.entries(run.powers)) if (expiry > run.clock) acquired.add(power);
  }
  assert.equal(run.avoided, 12);
  assert.equal(run.collected, 12);
  assert.equal(runnerCombo(run.streak), 5);
  assert.ok(run.points > run.meters + run.collected * 40);
  assert.deepEqual([...acquired], ['shield', 'slow', 'double', 'magnet']);
});

test('shield saves the combo while the obstacle still blocks the ball', () => {
  const run = newSideRun();
  run.streak = 3;
  run.powers.shield = 10;
  run.powers.slow = 10;
  advanceSideRun(run, 0.1, groundY);
  assert.ok(run.speed < 1);
  for (let frame = 0; frame < 600 && run.score === 0; frame++) advanceSideRun(run, 1 / 60, groundY);
  assert.equal(run.score, 0);
  assert.equal(run.blocked, true);
  assert.equal(run.streak, 3);
  assert.equal(run.avoided, 0);
  assert.equal(run.powers.shield, 0);
  assert.equal(run.event.label, 'Shield saved your combo');
});

test('a close pass awards a near-miss bonus and double points multiply awards', () => {
  const standard = newSideRun();
  const doubled = newSideRun();
  doubled.powers.double = 8;
  for (let frame = 0; frame < 300 && standard.score === 0; frame++) {
    advanceSideRun(standard, 1 / 60, gateY(0) + 8);
    advanceSideRun(doubled, 1 / 60, gateY(0) + 8);
  }
  assert.equal(standard.nearMisses, 1);
  assert.equal(standard.event.label, 'Near miss');
  assert.equal(doubled.points - doubled.meters, 2 * (standard.points - standard.meters));
});
