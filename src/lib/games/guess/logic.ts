// Guess the Song: pure rules (no I/O), shared by the server engine and the automated tests (tests/guess-logic.test.mjs).
// Keep this file free of runtime imports so Node can run it directly in tests.

export type Difficulty = 'easy' | 'medium' | 'hard';
export const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard'];

export type DifficultyConfig = { enabled: boolean; clipSeconds: number; answerSeconds: number };

export type GuessConfig = {
  enabled: boolean;
  title: string;
  description: string;
  questionsPerSession: number;
  difficulties: Record<Difficulty, DifficultyConfig>;
  defaultDifficulty: Difficulty;
  scoring: { basePoints: number; bonusPerSecond: number };
  dailyAttemptLimit: number; // 0 = unlimited
  startsAt: string; // ISO, '' = no start date
  endsAt: string; // ISO, '' = no end date
  nights: number[]; // concert nights whose songs are used; empty = whole library
  passRequired: boolean;
  leaderboardEnabled: boolean;
  leaderboardReset: 'never' | 'weekly' | 'monthly'; // the overall board only counts games since the last reset
  leaderboardMinAnswered: number; // a game must answer at least this many questions to count (0 = all games count)
  thumbnail?: string; // file name in data/music/games
  updatedAt: number;
};

export const DEFAULT_CONFIG: GuessConfig = {
  enabled: true,
  title: 'Guess the Song',
  description: 'Hear a short clip and name the song before the timer runs out.',
  questionsPerSession: 5,
  difficulties: {
    easy: { enabled: false, clipSeconds: 8, answerSeconds: 15 },
    medium: { enabled: true, clipSeconds: 5, answerSeconds: 10 },
    hard: { enabled: false, clipSeconds: 2, answerSeconds: 5 },
  },
  defaultDifficulty: 'medium',
  scoring: { basePoints: 100, bonusPerSecond: 10 },
  dailyAttemptLimit: 5,
  startsAt: '',
  endsAt: '',
  nights: [],
  passRequired: false,
  leaderboardEnabled: true,
  leaderboardReset: 'never',
  leaderboardMinAnswered: 0,
  updatedAt: 0,
};

const num = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
const str = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const isoOrEmpty = (v: unknown) => {
  const s = String(v ?? '').trim();
  return s && !Number.isNaN(Date.parse(s)) ? new Date(s).toISOString() : '';
};

/** Cleans admin input into a valid config. Throws an Error with a message for the admin. */
export function cleanConfig(input: Partial<GuessConfig> & Record<string, unknown>, current: GuessConfig, validNights: number[]): GuessConfig {
  const c = { ...current, ...input } as GuessConfig;
  const difficulties = {} as Record<Difficulty, DifficultyConfig>;
  for (const d of DIFFICULTIES) {
    const x = (c.difficulties?.[d] ?? current.difficulties[d]) as Partial<DifficultyConfig>;
    difficulties[d] = {
      enabled: bool(x.enabled, current.difficulties[d].enabled),
      clipSeconds: Math.round(num(x.clipSeconds, 1, 30, current.difficulties[d].clipSeconds) * 10) / 10,
      answerSeconds: Math.round(num(x.answerSeconds, 2, 60, current.difficulties[d].answerSeconds)),
    };
  }
  const defaultDifficulty = DIFFICULTIES.includes(c.defaultDifficulty) ? c.defaultDifficulty : 'medium';
  difficulties[defaultDifficulty].enabled = true; // the default mode is always playable
  const out: GuessConfig = {
    enabled: bool(c.enabled, current.enabled),
    title: str(c.title, 60) || DEFAULT_CONFIG.title,
    description: str(c.description, 200) || DEFAULT_CONFIG.description,
    questionsPerSession: Math.round(num(c.questionsPerSession, 1, 20, 5)),
    difficulties,
    defaultDifficulty,
    scoring: {
      basePoints: Math.round(num(c.scoring?.basePoints, 0, 10_000, 100)),
      bonusPerSecond: Math.round(num(c.scoring?.bonusPerSecond, 0, 1_000, 10)),
    },
    dailyAttemptLimit: Math.round(num(c.dailyAttemptLimit, 0, 100, 5)),
    startsAt: isoOrEmpty(c.startsAt),
    endsAt: isoOrEmpty(c.endsAt),
    nights: [...new Set((Array.isArray(c.nights) ? c.nights : []).map(Number).filter((n) => validNights.includes(n)))].sort(),
    passRequired: bool(c.passRequired, current.passRequired),
    leaderboardEnabled: bool(c.leaderboardEnabled, current.leaderboardEnabled),
    leaderboardReset: (['never', 'weekly', 'monthly'] as const).includes(c.leaderboardReset) ? c.leaderboardReset : 'never',
    leaderboardMinAnswered: Math.round(num(c.leaderboardMinAnswered, 0, 20, 0)),
    thumbnail: current.thumbnail,
    updatedAt: Date.now(),
  };
  if (out.startsAt && out.endsAt && out.endsAt <= out.startsAt) throw new Error('The end date must be after the start date.');
  return out;
}

/** Correct: base + floor(remaining seconds × bonus per second). Wrong or unanswered: 0. */
export function scoreAnswer(correct: boolean, elapsedMs: number, answerMs: number, scoring: GuessConfig['scoring']) {
  if (!correct) return 0;
  const remainingSec = Math.max(0, answerMs - Math.max(0, elapsedMs)) / 1000;
  return scoring.basePoints + Math.floor(remainingSec * scoring.bonusPerSecond);
}

export const maxSessionScore = (cfg: GuessConfig, difficulty: Difficulty) =>
  cfg.questionsPerSession * (cfg.scoring.basePoints + Math.floor(cfg.difficulties[difficulty].answerSeconds * cfg.scoring.bonusPerSecond));

/**
 * Response time the server accepts: what the player's device measured, but never less than what the
 * server saw minus a network allowance, and never more than the server saw. A tampered client can
 * gain at most `toleranceMs`; an honest player on a slow network isn't punished for latency.
 */
export function effectiveElapsed(clientMs: unknown, serverMs: number, toleranceMs: number) {
  const c = Number(clientMs);
  const floor = Math.max(0, serverMs - toleranceMs);
  if (!Number.isFinite(c)) return Math.max(0, serverMs);
  return Math.min(Math.max(c, floor), Math.max(0, serverMs));
}

export const normTitle = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

export type Candidate = { id: string; title: string; artist: string; genre: string; popular: boolean };
export type PlannedQuestion = { songId: string; options: Candidate[] }; // options shuffled, include the answer

export function shuffle<T>(arr: T[], rnd: () => number) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Wrong answers for `target`, preferring look-alikes on harder levels. Null if 3 distinct titles can't be found. */
export function pickDistractors(target: Candidate, pool: Candidate[], difficulty: Difficulty, rnd: () => number): Candidate[] | null {
  const same = (a: string, b: string) => normTitle(a) === normTitle(b);
  const tier = (c: Candidate) => {
    const sameArtist = same(c.artist, target.artist);
    const sameGenre = c.genre === target.genre;
    if (difficulty === 'easy') return sameArtist ? 3 : sameGenre ? 1 : 0; // different artists, ideally different styles
    if (difficulty === 'hard') return sameArtist ? 0 : sameGenre ? 1 : 2; // same band first, then same style
    return sameGenre && !sameArtist ? 0 : sameGenre ? 1 : 2; // medium: similar genre
  };
  const others = shuffle(pool.filter((c) => c.id !== target.id && !same(c.title, target.title)), rnd).sort((a, b) => tier(a) - tier(b));
  const picked: Candidate[] = [];
  for (const c of others) {
    if (picked.length === 3) break;
    if (picked.some((p) => same(p.title, c.title))) continue;
    picked.push(c);
  }
  return picked.length === 3 ? picked : null;
}

/**
 * Plans a game: `count` different songs (plus `spare` reserves used when an audio clip fails),
 * each with 3 wrong titles, answer position shuffled. Easy mode prefers songs marked popular.
 * `playable` = songs with a clip at this difficulty; `titlePool` = every song whose title may appear as an option.
 */
export function planQuestions(playable: Candidate[], titlePool: Candidate[], count: number, spare: number, difficulty: Difficulty, rnd: () => number): PlannedQuestion[] {
  let order = shuffle(playable, rnd);
  if (difficulty === 'easy') order = [...order.filter((c) => c.popular), ...order.filter((c) => !c.popular)];
  const out: PlannedQuestion[] = [];
  const usedTitles = new Set<string>();
  for (const target of order) {
    if (out.length === count + spare) break;
    if (usedTitles.has(normTitle(target.title))) continue; // never the same song twice in one game
    const wrong = pickDistractors(target, titlePool, difficulty, rnd);
    if (!wrong) continue;
    usedTitles.add(normTitle(target.title));
    out.push({ songId: target.id, options: shuffle([target, ...wrong], rnd) });
  }
  return out;
}

/** Whether the library can run a game, and why not. */
export function readiness(playable: Candidate[], titlePool: Candidate[], count: number) {
  const songs = new Set(playable.map((c) => normTitle(c.title))).size;
  const titles = new Set(titlePool.map((c) => normTitle(c.title))).size;
  if (titles < 4) return { ok: false, reason: `Needs at least 4 songs with different titles (has ${titles}).` };
  if (songs < count) return { ok: false, reason: `Needs ${count} songs with an approved clip (has ${songs}).` };
  return { ok: true, reason: '' };
}

export type AnswerOutcome = { correct: boolean; answered: boolean; voided: boolean; elapsedMs: number; points: number };

export function summarise(outcomes: AnswerOutcome[]) {
  const counted = outcomes.filter((o) => !o.voided);
  const answered = counted.filter((o) => o.answered);
  const correct = counted.filter((o) => o.correct).length;
  return {
    score: counted.reduce((s, o) => s + o.points, 0),
    questions: counted.length,
    correct,
    incorrect: answered.length - correct,
    unanswered: counted.length - answered.length,
    accuracy: counted.length ? Math.round((correct / counted.length) * 1000) / 10 : 0,
    avgResponseMs: answered.length ? Math.round(answered.reduce((s, o) => s + o.elapsedMs, 0) / answered.length) : 0,
  };
}

export type RankEntry = { playerId: string; score: number; accuracy: number; avgResponseMs: number; finishedAt: number };

/** Higher score, then higher accuracy, then faster average answer, then whoever got there first. */
export const compareEntries = (a: RankEntry, b: RankEntry) =>
  b.score - a.score || b.accuracy - a.accuracy || a.avgResponseMs - b.avgResponseMs || a.finishedAt - b.finishedAt;

/** One row per player: their best game (scores never add up across attempts), plus how many games counted. */
export function rankPlayers<T extends RankEntry>(entries: T[]) {
  const best = new Map<string, { entry: T; games: number }>();
  for (const e of entries) {
    const cur = best.get(e.playerId);
    if (!cur) best.set(e.playerId, { entry: e, games: 1 });
    else {
      cur.games++;
      if (compareEntries(e, cur.entry) < 0) cur.entry = e;
    }
  }
  return [...best.values()].sort((a, b) => compareEntries(a.entry, b.entry)).map((x, i) => ({ rank: i + 1, ...x }));
}

/** Start of the current overall-leaderboard period, in ms (Dhaka time, UTC+6). */
export function periodStart(reset: GuessConfig['leaderboardReset'], now = Date.now()) {
  if (reset === 'never') return 0;
  const d = new Date(now + 6 * 3600_000); // Dhaka wall clock as UTC fields
  d.setUTCHours(0, 0, 0, 0);
  if (reset === 'weekly') d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 1) % 7)); // weeks start on Saturday
  else d.setUTCDate(1);
  return d.getTime() - 6 * 3600_000;
}

export const dhakaDay = (ms: number) => new Date(ms + 6 * 3600_000).toISOString().slice(0, 10);
