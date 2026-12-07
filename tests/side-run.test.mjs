import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runnerVoiceGate } from '../src/lib/games/sing/pitch.ts';
import { advanceSideRun, gateOpening, gateX, gateY, groundY, newSideRun, pitchY, runnerCombo, runnerPitchY, runnerVoiceY, runNotes, runTravel } from '../src/lib/games/sing/game.ts';

test('higher notes raise the ball up through the labeled openings', () => {
  assert.deepEqual(runNotes.map(({ semi }) => pitchY(semi)), [74, 58, 42, 26]);
  assert.equal(pitchY(3), 50);
  assert.ok(gateX(0.4, 0) < gateX(0, 0));
});

test('holding each upcoming note clears successive gates', () => {
  const run = newSideRun();
  for (let frame = 0; frame < 4_000 && run.score < 15 && run.outcome !== 'miss'; frame++) {
    advanceSideRun(run, 1 / 60, gateY(run.queue[0]), () => 0.9);
  }
  assert.equal(run.score, 15);
  assert.equal(run.outcome, 'clear');
});

test('gates have varied openings and wider spacing without jumping when the score changes', () => {
  const distances = [1, 2, 3, 4, 5].map((index) => gateX(0, index) - gateX(0, index - 1));
  assert.ok(distances.every((distance) => distance > 27));
  assert.ok(new Set(distances).size > 1);
  assert.notDeepEqual(gateOpening(0, 0), gateOpening(0, 1));
  assert.equal(gateX(1, 1, 0), gateX(0, 0, 1));
});

test('small pitch variations keep Sa centered in its gate', () => {
  for (const pitch of [-0.6, 0, 0.6]) assert.equal(runnerPitchY(pitch), gateY(0));
  assert.ok(runnerPitchY(1) < gateY(0));
  assert.equal(runnerPitchY(2), gateY(1));
});

test('voice mode requires each gate pitch even when the ball is lined up', () => {
  const correct = newSideRun();
  const wrong = newSideRun();
  for (let frame = 0; frame < 400; frame++) {
    if (correct.score === 0) advanceSideRun(correct, 1 / 60, gateY(0), undefined, 0.5, 0);
    if (!wrong.outcome) advanceSideRun(wrong, 1 / 60, gateY(0), undefined, 0.5, 1);
  }
  assert.equal(correct.score, 1);
  assert.equal(wrong.score, 0);
  assert.match(wrong.feedback, /hold Sa/);
});

test('pitch an octave above Sa rises and an octave below Sa sinks', () => {
  assert.ok(runnerPitchY(12) < runnerPitchY(5));
  assert.equal(runnerPitchY(-12), groundY);
  assert.ok(runnerPitchY(-2) > runnerPitchY(0));
});

test('mic gating accepts a quiet note after loud calibration and rejects the measured noise floor', () => {
  const noise = 0.001;
  const normal = 0.08;
  assert.equal(runnerVoiceGate(noise, noise, normal, 1, false).audible, false);
  assert.equal(runnerVoiceGate(0.003, noise, normal, 1, false).audible, true);
  assert.equal(runnerVoiceGate(0.0018, noise, normal, 1, true).audible, true);
});

test('the first contact ends the run before the obstacle passes the ball', () => {
  const run = newSideRun();
  for (let frame = 0; frame < 300 && run.outcome !== 'miss'; frame++) {
    advanceSideRun(run, 1 / 60, gateY(3));
  }
  assert.equal(run.outcome, 'miss');
  assert.ok(run.progress > 0 && run.progress < 1);
  assert.equal(run.score, 0);
  const stopped = { ...run };
  advanceSideRun(run, 1, gateY(0));
  assert.deepEqual(run, stopped);
});

test('a ball that sinks on silence hits the lower block', () => {
  const run = newSideRun();
  assert.equal(run.y, groundY);
  advanceSideRun(run, 0.1, gateY(0));
  assert.ok(run.y < groundY);
  for (let frame = 0; frame < 300 && run.outcome !== 'miss'; frame++) {
    advanceSideRun(run, 1 / 60, groundY);
  }
  assert.equal(run.y, groundY);
  assert.equal(run.outcome, 'miss');
  assert.equal(run.score, 0);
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

test('soft Sa flies level, louder Sa lifts, and silence stops travel while the ball drops', () => {
  const run = newSideRun();
  const softSa = runnerVoiceY(0, 0.7);
  const loudSa = runnerVoiceY(0, 1.4);
  assert.equal(softSa, gateY(0));
  assert.ok(loudSa < softSa);
  for (let frame = 0; frame < 30; frame++) advanceSideRun(run, 1 / 60, loudSa, undefined, 0.7);
  const distance = runTravel(run.progress, run.score);
  assert.ok(run.y < softSa);
  for (let frame = 0; frame < 60; frame++) advanceSideRun(run, 1 / 60, groundY, undefined, null);
  assert.equal(runTravel(run.progress, run.score), distance);
  assert.equal(run.speed, 0);
  assert.equal(run.y, groundY);
});

test('notes build score and streak, and the pickup course grants all four power-ups', () => {
  const run = newSideRun();
  const acquired = new Set();
  for (let frame = 0; frame < 6000 && run.score < 12 && run.outcome !== 'miss'; frame++) {
    advanceSideRun(run, 1 / 60, gateY(run.queue[0]), () => 0.2);
    for (const [power, expiry] of Object.entries(run.powers)) if (expiry > run.clock) acquired.add(power);
  }
  assert.equal(run.avoided, 12);
  assert.equal(run.collected, 12);
  assert.equal(runnerCombo(run.streak), 5);
  assert.ok(run.points > run.meters + run.collected * 40);
  assert.deepEqual([...acquired], ['shield', 'slow', 'double', 'magnet']);
});

test('shield absorbs a collision and slow motion reduces forward speed', () => {
  const run = newSideRun();
  run.powers.shield = 10;
  run.powers.slow = 10;
  advanceSideRun(run, 0.1, groundY);
  assert.ok(run.speed < 1);
  for (let frame = 0; frame < 600 && run.score === 0; frame++) advanceSideRun(run, 1 / 60, groundY);
  assert.equal(run.score, 1);
  assert.equal(run.avoided, 0);
  assert.equal(run.powers.shield, 0);
  assert.notEqual(run.outcome, 'miss');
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
