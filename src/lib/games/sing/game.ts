// Sing the Note: walls, the ball and scoring, advanced one frame at a time. No browser APIs (drawing lives in the page).
// Horizontal positions are fractions of the play area's width; heights are semitones above the player's Sa.

export type Note = { id: string; name: string; bn: string; semi: number };

/** The eight notes of the scale, in semitones above the player's own Sa. */
export const NOTES: Note[] = [
  { id: 'sa', name: 'Sa', bn: 'সা', semi: 0 },
  { id: 're', name: 'Re', bn: 'রে', semi: 2 },
  { id: 'ga', name: 'Ga', bn: 'গা', semi: 4 },
  { id: 'ma', name: 'Ma', bn: 'মা', semi: 5 },
  { id: 'pa', name: 'Pa', bn: 'পা', semi: 7 },
  { id: 'dha', name: 'Dha', bn: 'ধা', semi: 9 },
  { id: 'ni', name: 'Ni', bn: 'নি', semi: 11 },
  { id: 'sa2', name: "Sa'", bn: 'র্সা', semi: 12 },
];

/** Index in NOTES of the note closest to a semitone value. */
export function nearestNote(semi: number) {
  let best = 0;
  for (let i = 1; i < NOTES.length; i++) if (Math.abs(NOTES[i].semi - semi) < Math.abs(NOTES[best].semi - semi)) best = i;
  return best;
}

/** The next wall's note: the scale in order first (a warm-up), then steps of up to three notes up or down. */
export function nextNoteIndex(count: number, last: number, random: () => number = Math.random) {
  if (count < NOTES.length) return count;
  const options = NOTES.map((_, i) => i).filter((i) => i !== last && Math.abs(i - last) <= 3);
  return options[Math.min(options.length - 1, Math.floor(random() * options.length))];
}

export const LOW = -1.5; // bottom of the play area (semitones)
export const HIGH = 13.5; // top
export const TOL = 0.8; // how far from the note (in semitones) still fits through the gap
export const LIVES = 3;
export const BALL_X = 0.3;
export const BALL_R = 0.022;
export const WALL_W = 0.07; // how much of the track a wall takes up (also its depth in the 3D view)

export type Wall = { x: number; note: number; state: 'coming' | 'inside' | 'passed' | 'hit'; dev: number; samples: number; flash: number };
export type Game = {
  walls: Wall[];
  ball: number;
  score: number;
  lives: number;
  combo: number;
  passed: number;
  spawned: number;
  lastNote: number;
  spawnIn: number;
  time: number;
};
export type GameEvent = { kind: 'pass'; note: number; points: number } | { kind: 'hit'; note: number } | { kind: 'over' };

export const newGame = (): Game => ({ walls: [], ball: 0, score: 0, lives: LIVES, combo: 0, passed: 0, spawned: 0, lastNote: 0, spawnIn: 0.4, time: 0 });

/** Walls speed up and come closer together as the player gets through more of them. */
export const speedFor = (passed: number) => Math.min(0.4, 0.19 + passed * 0.007); // widths per second
export const intervalFor = (passed: number) => Math.max(1.8, 3 - passed * 0.05); // seconds between walls

/** The wall the ball has to get through next (the note to sing), if any is on screen. */
export const upcoming = (g: Game) => g.walls.find((w) => (w.state === 'coming' || w.state === 'inside') && w.x + WALL_W >= BALL_X - BALL_R);

/**
 * Moves everything on by `dt` seconds. `semi` is where the player's voice is (null when silent);
 * with `gravity`, a silent ball sinks, the way it drops when you stop singing.
 */
export function step(g: Game, dt: number, input: { semi: number | null; gravity: boolean }, random: () => number = Math.random): GameEvent[] {
  const events: GameEvent[] = [];
  if (g.lives <= 0) return events;
  g.time += dt;

  if (input.semi !== null) g.ball += (input.semi - g.ball) * (1 - Math.exp(-dt * 14));
  else if (input.gravity) g.ball -= 7 * dt;
  g.ball = Math.min(HIGH - 0.3, Math.max(LOW + 0.3, g.ball));

  g.spawnIn -= dt;
  if (g.spawnIn <= 0) {
    const note = nextNoteIndex(g.spawned++, g.lastNote, random);
    g.lastNote = note;
    g.walls.push({ x: 1.04, note, state: 'coming', dev: 0, samples: 0, flash: 0 });
    g.spawnIn = intervalFor(g.passed);
  }

  const speed = speedFor(g.passed);
  for (const w of g.walls) {
    w.x -= speed * dt;
    w.flash = Math.max(0, w.flash - dt);
    const overlapping = BALL_X + BALL_R > w.x && BALL_X - BALL_R < w.x + WALL_W;
    if (overlapping && (w.state === 'coming' || w.state === 'inside')) {
      const d = Math.abs(g.ball - NOTES[w.note].semi);
      if (d > TOL) {
        w.state = 'hit';
        w.flash = 0.6;
        g.lives--;
        g.combo = 0;
        events.push({ kind: 'hit', note: w.note });
        if (g.lives <= 0) { events.push({ kind: 'over' }); break; }
      } else {
        w.state = 'inside';
        w.dev += d;
        w.samples++;
      }
    } else if (w.state === 'inside' && !overlapping) {
      // Through the gap: 100, up to 50 more for staying near the middle of the note, and 10 per wall in a row.
      w.state = 'passed';
      w.flash = 0.5;
      const accuracy = 1 - w.dev / Math.max(1, w.samples) / TOL;
      const points = 100 + Math.round(50 * accuracy) + g.combo * 10;
      g.score += points;
      g.combo++;
      g.passed++;
      events.push({ kind: 'pass', note: w.note, points });
    }
  }
  g.walls = g.walls.filter((w) => w.x + WALL_W > -0.05);
  return events;
}

// Side-scrolling Sargam runner. Screen coordinates are percentages of the arena.
export const runNotes = NOTES.slice(0, 4);
export const ballX = 18;
export const gateWidth = 11;
const ballRadiusX = 3;
const ballRadiusY = 5;
export const groundY = 100 - ballRadiusY;
const gateExit = ballX - ballRadiusX;
const firstGateDistance = 34;
const gateDistances = [35, 43, 38, 49, 40];
const gateOffsets = [0];
for (const distance of gateDistances) gateOffsets.push(gateOffsets[gateOffsets.length - 1] + distance);
const distancePerCycle = gateOffsets[gateDistances.length];
const openingHeights = [25, 21, 24, 19, 23];
const openingOffsets = [0, -2, 3, -2, 2];
const gapCenters = [74, 58, 42, 26];
export const gateY = (note: number) => gapCenters[note];
export const runnerDifficulties = {
  beginner: { label: 'Beginner', speed: 1, complexity: 0, padding: 3 },
  intermediate: { label: 'Intermediate', speed: 1.2, complexity: 2, padding: 0 },
  expert: { label: 'Expert', speed: 1.42, complexity: 4, padding: -1 },
};
export type RunnerDifficulty = keyof typeof runnerDifficulties;
const obstacleTypes = ['static', 'moving', 'narrow', 'rotating', 'musical'] as const;
const powerTypes = ['shield', 'slow', 'double', 'magnet'] as const;
export type RunnerPower = typeof powerTypes[number];
export const runnerPowerLabels: Record<RunnerPower, string> = {
  shield: 'Shield', slow: 'Slow motion', double: 'Double points', magnet: 'Magnet',
};
const powerDuration: Record<RunnerPower, number> = { shield: 12, slow: 8, double: 10, magnet: 12 };
export const runnerMeters = (travel: number) => Math.floor(travel / 4);
export const runnerCombo = (streak: number) => Math.min(5, 1 + Math.floor(streak / 3));

function gateDistance(index: number) {
  if (index < 0) return 0;
  const cycles = Math.floor(index / gateDistances.length);
  const remaining = index % gateDistances.length;
  return firstGateDistance + cycles * distancePerCycle + gateOffsets[remaining];
}

export function runTravel(progress: number, index: number) {
  const previous = gateDistance(index - 1);
  return previous + progress * (gateDistance(index) - previous);
}

export function gateX(progress: number, offset: number, index = 0) {
  return gateExit - gateWidth / 2 + gateDistance(index + offset) - runTravel(progress, index);
}

export function gateOpening(note: number, index: number, clock = 0, difficulty: RunnerDifficulty = 'beginner') {
  const pattern = index % openingHeights.length;
  const rules = runnerDifficulties[difficulty];
  const unlocked = Math.min(obstacleTypes.length, 1 + rules.complexity + Math.floor(index / 3));
  const kind = obstacleTypes[index % unlocked];
  const angle = clock * 2.3 + index;
  const sweep = kind === 'moving' ? Math.sin(angle) * 4 : 0;
  const shutter = kind === 'rotating' ? Math.abs(Math.cos(angle)) * 2.4 : 0;
  const center = gateY(note) + openingOffsets[pattern] + sweep;
  const halfHeight = (openingHeights[pattern] + rules.padding - (kind === 'narrow' || kind === 'musical' ? 3 : 0)) / 2;
  return { top: center - halfHeight + shutter, bottom: center + halfHeight - shutter, kind, angle };
}

export function runnerPickup(note: number, index: number, collected: boolean) {
  const power = index % 3 === 2 ? powerTypes[Math.floor(index / 3) % powerTypes.length] : null;
  return { note, power: collected ? power : null, x: gateX(0, index) - (collected ? 7 : 15), y: gateY(note) };
}

export function runnerNotePosition(note: number, index: number, travel: number, ballY: number, magnet: boolean) {
  const pickup = runnerPickup(note, index, false);
  const x = pickup.x - travel;
  const proximity = magnet && Math.abs(ballY - pickup.y) <= 34
    ? Math.max(0, 1 - Math.abs(x - ballX) / 22) : 0;
  return { x: x + (ballX - x) * proximity, y: pickup.y + (ballY - pickup.y) * proximity };
}

export function pitchY(semitones: number) {
  const upper = runNotes.findIndex((note) => note.semi > semitones);
  if (upper === 0) return Math.min(groundY, gateY(0) - semitones * 8);
  if (upper < 0) return Math.max(9, gateY(3) - (semitones - runNotes[3].semi) * 16);
  const lower = upper - 1;
  const ratio = (semitones - runNotes[lower].semi) / (runNotes[upper].semi - runNotes[lower].semi);
  return gateY(lower) - ratio * (gateY(lower) - gateY(upper));
}

export function runnerPitchY(semitones: number) {
  return Math.min(groundY - 4, pitchY(semitones));
}

type RunnerEvent = { label: string; points: number; note: number; sound: 'note' | 'clear' | 'power' | 'miss' };

export function newSideRun(difficulty: RunnerDifficulty = 'beginner') {
  return {
    difficulty, score: 0, points: 0, meters: 0, speed: 1, streak: 0, bestStreak: 0,
    collected: 0, perfect: 0, nearMisses: 0, avoided: 0, clock: 0,
    noteTaken: false, powerTaken: false, gateMissed: false, clearance: Infinity,
    blocked: false, fallUntil: 0,
    powers: { shield: 0, slow: 0, double: 0, magnet: 0 },
    event: null as RunnerEvent | null,
    inputNote: 0, y: groundY, progress: 0,
    queue: [0, 1, 2, 3], previous: null as number | null,
  };
}

export function advanceSideRun(
  run: ReturnType<typeof newSideRun>,
  dt: number,
  inputY: number,
  random = Math.random,
  // undefined is keyboard practice; null is a voice run without a held note.
  volume?: number | null,
  sungNote?: number,
) {
  run.clock += dt;
  const active = (power: RunnerPower) => run.powers[power] > run.clock;
  const award = (label: string, base: number, note: number, sound: RunnerEvent['sound']) => {
    const points = base * runnerCombo(run.streak) * (active('double') ? 2 : 1);
    run.points += points;
    run.event = { label, points, note, sound };
  };
  const distance = gateDistance(run.score) - gateDistance(run.score - 1);
  const note = run.queue[0];
  const opening = gateOpening(note, run.score, run.clock, run.difficulty);
  const clearanceAt = (y: number) => Math.min(y - opening.top, opening.bottom - y);
  const matchingNote = sungNote === undefined || sungNote === note;
  const falling = run.clock < run.fallUntil;
  const aimingAtGap = matchingNote && clearanceAt(inputY) > ballRadiusY;
  const targetY = falling ? groundY : inputY;
  run.y += (targetY - run.y) * (1 - Math.exp(-dt * (falling ? 16 : 12)));
  if (Math.abs(targetY - run.y) < 0.05) run.y = targetY;
  if (run.blocked && !falling && aimingAtGap && clearanceAt(run.y) > ballRadiusY) run.blocked = false;

  const intensity = volume === null ? 0 : volume === undefined ? 1 : 0.7 + 0.65 * Math.min(1, Math.max(0, volume));
  const pace = 3.6 / Math.max(1.65, 3.6 - run.score * 0.12);
  run.speed = runnerDifficulties[run.difficulty].speed * intensity * pace * (active('slow') ? 0.62 : 1);
  if (run.blocked) run.speed = 0;
  else {
    const nextProgress = run.progress + (dt * firstGateDistance * run.speed) / (distance * 3.6);
    const entryProgress = 1 - (gateWidth + 2 * ballRadiusX) / distance;
    const centerProgress = 1 - (gateWidth / 2 + ballRadiusX) / distance;
    const closest = Math.max(run.progress, Math.min(nextProgress, centerProgress));
    const distanceX = Math.max(0, Math.abs(gateX(closest, 0, run.score) - ballX) - gateWidth / 2);
    const distanceY = Math.max(0, clearanceAt(run.y));
    if (distanceX === 0) run.clearance = Math.min(run.clearance, distanceY);
    const hitWall = nextProgress > entryProgress && (distanceX / ballRadiusX) ** 2 + (distanceY / ballRadiusY) ** 2 <= 1;
    if (hitWall || (nextProgress >= 1 && !matchingNote)) {
      run.progress = entryProgress;
      run.speed = 0;
      run.blocked = true;
      run.gateMissed = true;
      run.fallUntil = run.clock + 0.55;
      if (active('shield')) {
        run.powers.shield = 0;
        award('Shield saved your combo', 0, note, 'power');
      } else {
        run.streak = 0;
        award(`Hit · line up with ${runNotes[note].name} to retry`, 0, note, 'miss');
      }
      return;
    }
    run.progress = nextProgress;
  }

  const travel = runTravel(run.progress, run.score);
  const meters = Math.max(run.meters, runnerMeters(travel));
  run.points += meters - run.meters;
  run.meters = meters;
  const pickup = runnerNotePosition(note, run.score, travel, run.y, active('magnet'));
  if (!run.noteTaken && Math.abs(pickup.x - ballX) <= 3.5 && Math.abs(run.y - pickup.y) <= 9) {
    run.noteTaken = true;
    run.collected++;
    award(`${runNotes[note].name} collected`, 40, note, 'note');
  }
  const bonus = runnerPickup(note, run.score, true);
  if (!run.powerTaken && bonus.power && Math.abs(bonus.x - travel - ballX) <= 4 && Math.abs(run.y - bonus.y) <= 11) {
    run.powerTaken = true;
    run.powers[bonus.power] = run.clock + powerDuration[bonus.power];
    award(runnerPowerLabels[bonus.power], 0, note, 'power');
  }
  if (run.progress < 1) return;

  run.score++;
  if (run.gateMissed) {
    award('Gate cleared on retry', 0, note, 'clear');
  } else {
    run.avoided++;
    run.streak++;
    run.bestStreak = Math.max(run.bestStreak, run.streak);
    const centered = Math.abs(run.y - (opening.top + opening.bottom) / 2) <= 2.5;
    const nearMiss = run.clearance < ballRadiusY + 2;
    if (nearMiss) run.nearMisses++;
    else if (centered) run.perfect++;
    award(nearMiss ? 'Near miss' : centered ? 'Perfect' : 'Great', nearMiss ? 90 : centered ? 100 : 75, note, 'clear');
  }

  const last = run.queue[run.queue.length - 1];
  run.previous = note;
  run.queue = [...run.queue.slice(1), (last + 1 + Math.floor(random() * (runNotes.length - 1))) % runNotes.length];
  const nextDistance = gateDistance(run.score) - gateDistance(run.score - 1);
  run.progress = (travel - gateDistance(run.score - 1)) / nextDistance;
  run.noteTaken = false;
  run.powerTaken = false;
  run.gateMissed = false;
  run.clearance = Infinity;
}
