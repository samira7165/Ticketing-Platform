import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advanceSideRun, gateX, gateY, newSideRun, pitchY, runNotes } from '../src/lib/games/sing/game.ts';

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
  for (let frame = 0; frame < 300 && run.outcome !== 'miss'; frame++) {
    advanceSideRun(run, 1 / 60, 88);
  }
  assert.equal(run.outcome, 'miss');
  assert.equal(run.score, 0);
});
