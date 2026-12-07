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
export const gapHeight = 22;
const ballRadiusX = 3;
const ballRadiusY = 5;
const spacing = 27;
const gateExit = ballX - ballRadiusX;
const gapCenters = [74, 58, 42, 26];
export const gateY = (note: number) => gapCenters[note];
export const gateX = (progress: number, offset: number) => gateExit - gateWidth / 2 + (1 - progress + offset) * spacing;

export function pitchY(semitones: number) {
  const upper = runNotes.findIndex((note) => note.semi > semitones);
  if (upper === 0) return Math.min(91, gateY(0) - semitones * 8);
  if (upper < 0) return Math.max(9, gateY(3) - (semitones - runNotes[3].semi) * 16);
  const lower = upper - 1;
  const ratio = (semitones - runNotes[lower].semi) / (runNotes[upper].semi - runNotes[lower].semi);
  return gateY(lower) - ratio * (gateY(lower) - gateY(upper));
}

export function newSideRun() {
  return {
    score: 0, inputNote: 0, y: gateY(0), progress: 0,
    queue: [0, 1, 2, 3], previous: null as number | null,
    feedback: '', outcome: null as 'clear' | 'miss' | null,
  };
}

export function advanceSideRun(
  run: ReturnType<typeof newSideRun>,
  dt: number,
  inputY: number,
  random = Math.random,
) {
  if (run.outcome === 'miss') return;
  run.y += (inputY - run.y) * (1 - Math.exp(-dt * 19));
  run.progress += dt / Math.max(1.65, 3.6 - run.score * 0.12);
  const x = gateX(run.progress, 0);
  const note = run.queue[0];
  const distanceX = Math.max(0, Math.abs(x - ballX) - gateWidth / 2);
  const distanceY = Math.max(0, gapHeight / 2 - Math.abs(run.y - gateY(note)));
  if ((distanceX / ballRadiusX) ** 2 + (distanceY / ballRadiusY) ** 2 <= 1) {
    run.outcome = 'miss';
    run.feedback = `Hit the ${runNotes[note].name} gate.`;
    return;
  }
  if (run.progress < 1) return;

  run.score++;
  run.outcome = 'clear';
  run.feedback = `Gate cleared. ${run.score} in a row.`;

  const last = run.queue[run.queue.length - 1];
  run.previous = note;
  run.queue = [...run.queue.slice(1), (last + 1 + Math.floor(random() * (runNotes.length - 1))) % runNotes.length];
  run.progress -= 1;
}
