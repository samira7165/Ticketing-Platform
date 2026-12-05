// "Finish the Line" (app/game): rules, shapes and small helpers shared by the page and the API.
// Safe to import from client components: no answers or round generation live here (see game-server.ts).

export const ROUNDS = 5;
export const ROUND_MS = 10_000;
export const BASE_POINTS = 100;
export const OPTIONS = 4;

export const clampMs = (ms: unknown) => Math.max(0, Math.min(ROUND_MS, Math.round(Number(ms) || 0)));

/** Correct = 100 + remaining seconds × 10 (to a tenth of a second). Wrong or timeout = 0. */
export const scoreFor = (correct: boolean, msLeft: unknown) => (correct ? BASE_POINTS + Math.round(clampMs(msLeft) / 100) : 0);

/** Today's date in Asia/Dhaka (UTC+6, no daylight saving) as YYYY-MM-DD. The daily challenge changes at Dhaka midnight. */
export function dhakaDate(now = Date.now()) {
  return new Date(now + 6 * 3600_000).toISOString().slice(0, 10);
}

export function isIsoDate(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

export type Script = { bn: string; ro: string };

/** What everyone can see about a round before playing it: the song, not the lyric or the options. */
export type RoundTeaser = {
  round: number;
  title: string;
  band: string;
  night: number;
};

/** One round as the player sees it once its clock has started: no answer index. */
export type PublicRound = RoundTeaser & {
  prompt: Script; // the line with its ending removed
  hidden: { bn: number; ro: number }; // how many words are missing in each script
  options: Script[];
};

/** A round in the daily list: full only when this GP number has already started it (POST /api/game/daily). */
export type DailyRound = RoundTeaser | PublicRound;
export const isFullRound = (r: DailyRound | undefined): r is PublicRound => !!r && 'options' in r;

export type DailyResponse = { ok: true; date: string; version: string; roundMs: number; rounds: DailyRound[] };

/** Extra time allowed for the answer to travel back to the server. The server's clock decides the score. */
export const NETWORK_TOLERANCE_MS = 1500;

/** POST /api/game/start: the server starts this round's clock (once; a reload keeps the same clock). */
export type StartResponse = { ok: true; msLeft: number; round: PublicRound };

export type AnswerResponse = {
  ok: true;
  correct: boolean;
  correctAnswer: { choice: number } & Script;
  points: number; // this round
  dayPoints: number; // today so far
  totalPoints: number; // all days, this GP number
  streak: number; // correct answers in a row, carries across days
  answered: number;
  rounds: number;
  done: boolean;
};

export type LeaderRow = { rank: number; gp: string; points: number; correct: number; answered: number; days: number; streak: number };
export type LeaderboardResponse = { ok: true; scope: 'day' | 'all'; date: string | null; players: number; rows: LeaderRow[] };

// What this device remembers, per GP number. The server is the source of truth; this is a cache
// so the page can resume after a reload and /merch can show unlocks without another endpoint.
export const GAME_STORAGE_KEY = 'gpc-game';
export type LocalResult = { choice: number | null; correct: boolean; points: number; answer: number };
export type LocalPlayer = { total: number; streak: number; lastDaily: string; run?: { date: string; version?: string; results: (LocalResult | null)[] } };
export type LocalGame = Record<string, LocalPlayer>;

export function readLocalGame(): LocalGame {
  try {
    const v = JSON.parse(localStorage.getItem(GAME_STORAGE_KEY) || '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

export function writeLocalGame(g: LocalGame) {
  try { localStorage.setItem(GAME_STORAGE_KEY, JSON.stringify(g)); } catch {}
}

/** Highest point total among the GP numbers that played on this device. */
export function localGamePoints() {
  return Math.max(0, ...Object.values(readLocalGame()).map((p) => p.total || 0));
}
