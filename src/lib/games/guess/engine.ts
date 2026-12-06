// Guess the Song engine: config, sessions, scoring and leaderboards. Server only.
// Every answer is checked and scored here; the browser never sees which option is right until it has answered.
import { randomBytes } from 'node:crypto';
import { DAYS } from '../../event';
import { jsonDoc } from '../../jsondb';
import { mysqlEnabled } from '../../mysql';
import { playableSongs, setRenditionSeconds, songs as librarySongs } from '../../music/library';
import { firstName, getPlayer, hasPass, type Player } from '../../player-auth';
import { maskNumber } from '../../validate';
import {
  DEFAULT_CONFIG, DIFFICULTIES, cleanConfig, dhakaDay, effectiveElapsed, periodStart, planQuestions, rankPlayers, readiness,
  scoreAnswer, summarise, type Candidate, type Difficulty, type GuessConfig,
} from './logic';

export const GAME_ID = 'guess-the-song';
const SPARE_QUESTIONS = 2; // reserves for when an audio clip fails to load
const MAX_VOIDS = 2; // technical failures forgiven per game
const NETWORK_TOLERANCE_MS = 1500;
const LOAD_GRACE_MS = 8000; // time allowed to download a clip before the clock starts anyway
const PRELOADED_GRACE_MS = 2000; // …when the clip was already preloaded
const STALE_MS = 30 * 60_000; // an untouched game counts as abandoned after this

export class GameError extends Error {
  constructor(message: string, public status = 400, public extra: Record<string, unknown> = {}) { super(message); }
}

// ───────── config ─────────

const configDoc = jsonDoc<GuessConfig>('guess-config', () => ({ ...DEFAULT_CONFIG }));

export function getConfig(): GuessConfig {
  const c = configDoc.data;
  return { ...DEFAULT_CONFIG, ...c, scoring: { ...DEFAULT_CONFIG.scoring, ...c.scoring }, difficulties: { ...DEFAULT_CONFIG.difficulties, ...c.difficulties } };
}

export function saveConfig(input: Record<string, unknown>) {
  const next = cleanConfig(input as Partial<GuessConfig>, getConfig(), DAYS.map((d) => d.id));
  configDoc.data = next;
  configDoc.flush();
  setRenditionSeconds(DIFFICULTIES.map((d) => next.difficulties[d].clipSeconds));
  boardCache.clear();
  return next;
}

export function setThumbnail(file: string | undefined) {
  configDoc.data = { ...getConfig(), thumbnail: file, updatedAt: Date.now() };
  configDoc.flush();
}

export function enabledDifficulties(cfg = getConfig()) {
  return DIFFICULTIES.filter((d) => cfg.difficulties[d].enabled);
}

export function scheduleState(cfg = getConfig(), now = Date.now()) {
  if (!cfg.enabled) return { open: false, message: 'Guess the Song is switched off right now.' };
  if (cfg.startsAt && now < Date.parse(cfg.startsAt)) return { open: false, message: `Guess the Song opens ${new Date(cfg.startsAt).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}.` };
  if (cfg.endsAt && now > Date.parse(cfg.endsAt)) return { open: false, message: 'Guess the Song has ended. Thanks for playing!' };
  return { open: true, message: '' };
}

// ───────── library → candidates ─────────

const candidate = (s: { id: string; title: string; artist: string; genre: string; popular: boolean }): Candidate =>
  ({ id: s.id, title: s.title, artist: s.artist, genre: s.genre, popular: s.popular });

function nightsFor(night: number | null, cfg: GuessConfig) {
  return night ? [night] : cfg.nights;
}

function pools(difficulty: Difficulty, night: number | null, cfg = getConfig()) {
  const seconds = cfg.difficulties[difficulty].clipSeconds;
  const playable = playableSongs(GAME_ID, seconds, nightsFor(night, cfg));
  const titlePool = librarySongs().filter((s) => s.enabled && s.rightsConfirmed && s.status === 'ready' && s.games.includes(GAME_ID)).map(candidate);
  return { playable, titlePool };
}

/** For the admin and the landing page: can a game start, per difficulty and night? */
export function libraryReadiness(cfg = getConfig()) {
  const nights = [null, ...DAYS.map((d) => d.id).filter((n) => !cfg.nights.length || cfg.nights.includes(n))];
  const out: Record<string, { ok: boolean; reason: string; songs: number }> = {};
  for (const d of DIFFICULTIES) {
    for (const n of nights) {
      const { playable, titlePool } = pools(d, n, cfg);
      out[`${d}:${n ?? 'all'}`] = { ...readiness(playable.map((p) => candidate(p.song)), titlePool, cfg.questionsPerSession), songs: playable.length };
    }
  }
  return out;
}

// ───────── sessions ─────────

type QState = {
  id: string; // opaque, random
  songId: string;
  title: string; artist: string; genre: string; // snapshot for results and analytics
  clipFile: string;
  options: { id: string; title: string; songId: string }[];
  answerOptionId: string;
  status: 'pending' | 'issued' | 'answered' | 'timeout' | 'voided';
  issuedAt?: number;
  fetchedAt?: number;
  startedAt?: number;
  answeredAt?: number;
  chosen?: string | null;
  correct?: boolean;
  points?: number;
  elapsedMs?: number;
  voidReason?: string;
};

export type Session = {
  id: string;
  gp: string;
  difficulty: Difficulty;
  night: number | null;
  date: string; // Dhaka date it started
  status: 'active' | 'completed' | 'abandoned';
  invalid?: { reason: string; at: number };
  count: number; // questions that count
  questions: QState[]; // includes spares
  rules: { clipSeconds: number; answerSeconds: number; basePoints: number; bonusPerSecond: number };
  voids: number;
  createdAt: number;
  updatedAt: number;
  finishedAt?: number;
  summary?: ReturnType<typeof summarise>;
};

const sessionsDoc = jsonDoc<{ sessions: Session[] }>('guess-sessions', () => ({ sessions: [] }));
const byId = () => {
  const list = sessionsDoc.data.sessions;
  if (mysqlEnabled()) return new Map(list.map((s) => [s.id, s]));
  const g = globalThis as unknown as { __gpCholoGuessIdx?: { n: number; map: Map<string, Session> } };
  if (!g.__gpCholoGuessIdx || g.__gpCholoGuessIdx.n !== list.length) g.__gpCholoGuessIdx = { n: list.length, map: new Map(list.map((s) => [s.id, s])) };
  return g.__gpCholoGuessIdx.map;
};
const rid = (bytes = 9) => randomBytes(bytes).toString('base64url');
const saveSessions = () => { sessionsDoc.save(); boardCache.clear(); };

export const allSessions = () => sessionsDoc.data.sessions;

function isStale(s: Session, now = Date.now()) {
  return s.status === 'active' && now - s.updatedAt > STALE_MS;
}
/** Effective status: an active game nobody touched for 30 minutes is abandoned. */
export const statusOf = (s: Session) => (isStale(s) ? 'abandoned' : s.status);

function counted(s: Session) {
  return s.questions.filter((q) => q.status === 'answered' || q.status === 'timeout');
}

export function attemptsToday(gp: string, now = Date.now()) {
  const day = dhakaDay(now);
  return allSessions().filter((s) => s.gp === gp && s.date === day).length;
}

export function createSession(player: Player, difficultyIn: unknown, nightIn: unknown) {
  const cfg = getConfig();
  const sched = scheduleState(cfg);
  if (!sched.open) throw new GameError(sched.message, 403);
  const difficulty = (DIFFICULTIES as unknown[]).includes(difficultyIn) ? (difficultyIn as Difficulty) : cfg.defaultDifficulty;
  if (!cfg.difficulties[difficulty].enabled) throw new GameError('That difficulty is not available right now.');
  const night = nightIn === null || nightIn === undefined || nightIn === '' || nightIn === 'all' ? null : Number(nightIn);
  if (night !== null && (!DAYS.some((d) => d.id === night) || (cfg.nights.length && !cfg.nights.includes(night)))) throw new GameError('That concert night is not part of the game.');
  if (cfg.passRequired && !hasPass(player.gp)) throw new GameError('You need a concert pass to play. Register for a night first.', 403, { needsPass: true });

  const now = Date.now();
  if (cfg.dailyAttemptLimit && attemptsToday(player.gp, now) >= cfg.dailyAttemptLimit) {
    throw new GameError(`You've played ${cfg.dailyAttemptLimit} ${cfg.dailyAttemptLimit === 1 ? 'game' : 'games'} today. Come back tomorrow!`, 429, { limitReached: true });
  }

  const { playable, titlePool } = pools(difficulty, night, cfg);
  const files = new Map(playable.map((p) => [p.song.id, p.clipFiles]));
  const ready = readiness(playable.map((p) => candidate(p.song)), titlePool, cfg.questionsPerSession);
  if (!ready.ok) throw new GameError('This game is being set up. Please check back soon.', 503, { setup: ready.reason });
  const plan = planQuestions(playable.map((p) => candidate(p.song)), titlePool, cfg.questionsPerSession, SPARE_QUESTIONS, difficulty, Math.random);
  if (plan.length < cfg.questionsPerSession) throw new GameError('This game is being set up. Please check back soon.', 503, { setup: 'Not enough distinct songs and titles for a full game.' });

  // One game at a time: an unfinished earlier game is closed as abandoned.
  for (const s of allSessions()) if (s.gp === player.gp && s.status === 'active') { s.status = 'abandoned'; s.updatedAt = now; }

  const session: Session = {
    id: rid(12),
    gp: player.gp,
    difficulty,
    night,
    date: dhakaDay(now),
    status: 'active',
    count: cfg.questionsPerSession,
    questions: plan.map((p) => {
      const target = p.options.find((o) => o.id === p.songId)!;
      const clips = files.get(p.songId)!;
      const options = p.options.map((o) => ({ id: rid(6), title: o.title, songId: o.id }));
      return {
        id: rid(9), songId: p.songId, title: target.title, artist: target.artist, genre: target.genre,
        clipFile: clips[Math.floor(Math.random() * clips.length)],
        options, answerOptionId: options[p.options.indexOf(target)].id, status: 'pending' as const,
      };
    }),
    rules: { clipSeconds: cfg.difficulties[difficulty].clipSeconds, answerSeconds: cfg.difficulties[difficulty].answerSeconds, ...cfg.scoring },
    voids: 0,
    createdAt: now,
    updatedAt: now,
  };
  allSessions().push(session);
  sessionsDoc.flush();
  return session;
}

export function ownSession(player: Player, id: unknown) {
  const s = byId().get(String(id ?? ''));
  if (!s || s.gp !== player.gp) throw new GameError('That game was not found.', 404);
  return s;
}

const audioUrl = (s: Session, q: QState) => `/api/games/${GAME_ID}/audio/${s.id}/${q.id}`;

function timerStart(q: QState) {
  const grace = q.fetchedAt && q.fetchedAt <= (q.issuedAt ?? 0) ? PRELOADED_GRACE_MS : LOAD_GRACE_MS;
  const latest = (q.issuedAt ?? Date.now()) + grace;
  return Math.min(q.startedAt ?? latest, latest);
}

/** Closes the current question as unanswered if its time ran out. */
function expire(s: Session, now = Date.now()) {
  for (const q of s.questions) {
    if (q.status === 'issued' && now - timerStart(q) > s.rules.answerSeconds * 1000 + NETWORK_TOLERANCE_MS) {
      Object.assign(q, { status: 'timeout', chosen: null, correct: false, points: 0, elapsedMs: s.rules.answerSeconds * 1000, answeredAt: now });
    }
  }
}

function finish(s: Session, now = Date.now()) {
  s.status = 'completed';
  s.finishedAt = now;
  s.summary = summarise(s.questions.filter((q) => q.status !== 'pending' && q.status !== 'issued').map((q) => ({
    correct: !!q.correct, answered: q.status === 'answered', voided: q.status === 'voided', elapsedMs: q.elapsedMs ?? 0, points: q.points ?? 0,
  })));
}

function assertActive(s: Session) {
  if (isStale(s)) { s.status = 'abandoned'; saveSessions(); }
  if (s.status !== 'active') throw new GameError(s.status === 'completed' ? 'This game is finished.' : 'This game has ended.', 409, { status: s.status });
}

const publicQuestion = (s: Session, q: QState, number: number) => ({
  id: q.id,
  number,
  total: s.count,
  options: q.options.map((o) => ({ id: o.id, title: o.title })),
  audioUrl: audioUrl(s, q),
  clipMs: s.rules.clipSeconds * 1000,
  answerMs: s.rules.answerSeconds * 1000,
});

/** The question to play now (issuing the next one if needed), plus the following clip's URL to preload. */
export function nextQuestion(s: Session) {
  if (s.status === 'completed' && s.summary) return { done: true as const, score: s.summary.score };
  assertActive(s);
  const now = Date.now();
  expire(s, now);
  const done = counted(s).length;
  let q = s.questions.find((x) => x.status === 'issued');
  if (!q) {
    if (done >= s.count) { finish(s, now); saveSessions(); return { done: true as const, score: s.summary!.score }; }
    q = s.questions.find((x) => x.status === 'pending');
    if (!q) { finish(s, now); saveSessions(); return { done: true as const, score: s.summary!.score }; }
    q.status = 'issued';
    q.issuedAt = now;
  }
  s.updatedAt = now;
  saveSessions();
  const following = done + 1 < s.count ? s.questions.find((x) => x.status === 'pending') : undefined;
  return {
    done: false as const,
    question: publicQuestion(s, q, done + 1),
    preloadUrl: following ? audioUrl(s, following) : null,
    score: counted(s).reduce((n, x) => n + (x.points ?? 0), 0),
  };
}

/** The browser says the clip started playing: the answer clock runs from here (bounded by the load grace). */
export function startQuestion(s: Session, qid: unknown) {
  assertActive(s);
  const q = s.questions.find((x) => x.id === qid);
  if (!q || q.status !== 'issued') throw new GameError('That question is not open.', 409);
  q.startedAt ??= Date.now();
  s.updatedAt = Date.now();
  saveSessions();
  return { remainingMs: Math.max(0, s.rules.answerSeconds * 1000 - (Date.now() - timerStart(q))) };
}

/** Scores an answer. Sending the same answer again returns the same result (idempotent). */
export function answerQuestion(s: Session, qid: unknown, optionId: unknown, clientElapsedMs: unknown) {
  const q = s.questions.find((x) => x.id === qid);
  if (!q) throw new GameError('That question is not part of this game.', 404);
  if (q.status === 'answered' || q.status === 'timeout') return answerResult(s, q);
  assertActive(s);
  if (q.status !== 'issued') throw new GameError('Answer the questions in order.', 409);
  const now = Date.now();
  const answerMs = s.rules.answerSeconds * 1000;
  const serverElapsed = now - timerStart(q);
  const chosen = optionId === null || optionId === undefined || optionId === '' ? null : String(optionId);
  if (chosen !== null && !q.options.some((o) => o.id === chosen)) throw new GameError('That answer is not one of the options.');

  const elapsed = effectiveElapsed(clientElapsedMs, serverElapsed, NETWORK_TOLERANCE_MS);
  const late = serverElapsed > answerMs + NETWORK_TOLERANCE_MS || elapsed > answerMs;
  if (chosen === null || late) {
    Object.assign(q, { status: 'timeout', chosen: null, correct: false, points: 0, elapsedMs: answerMs, answeredAt: now });
  } else {
    const correct = chosen === q.answerOptionId;
    Object.assign(q, { status: 'answered', chosen, correct, points: scoreAnswer(correct, elapsed, answerMs, s.rules), elapsedMs: Math.round(elapsed), answeredAt: now });
  }
  s.updatedAt = now;
  if (counted(s).length >= s.count) finish(s, now);
  saveSessions();
  return answerResult(s, q);
}

function answerResult(s: Session, q: QState) {
  const right = q.options.find((o) => o.id === q.answerOptionId)!;
  return {
    questionId: q.id,
    answered: q.status === 'answered',
    correct: !!q.correct,
    chosenOptionId: q.chosen ?? null,
    correctOptionId: right.id,
    correctTitle: right.title,
    artist: q.artist,
    points: q.points ?? 0,
    score: counted(s).reduce((n, x) => n + (x.points ?? 0), 0),
    done: s.status === 'completed',
  };
}

/** The clip didn't load: drop the question without penalty and move to a reserve one. */
export function voidQuestion(s: Session, qid: unknown, reason: unknown) {
  assertActive(s);
  const now = Date.now();
  expire(s, now); // a question whose time ran out is a timeout, not a failed clip
  const q = s.questions.find((x) => x.id === qid);
  if (!q || q.status !== 'issued') throw new GameError('That question is not open.', 409);
  // Only a clip that never started can fail to load: once it played, or once the load window passed, the question stands.
  // (Without this, a player could hear a clip, not know it, and "void" it for a free swap.)
  if (q.startedAt || now > (q.issuedAt ?? now) + LOAD_GRACE_MS + NETWORK_TOLERANCE_MS) {
    throw new GameError('That clip already started, so it counts. Answer it or let the timer run out.', 409);
  }
  if (s.voids >= MAX_VOIDS) throw new GameError("We're having trouble playing audio. Check your connection and try again later.", 409, { tooManyFailures: true });
  q.status = 'voided';
  q.voidReason = String(reason ?? 'audio failed').slice(0, 80);
  s.voids++;
  s.updatedAt = Date.now();
  saveSessions();
  return { ok: true };
}

export function exitSession(s: Session) {
  if (s.status === 'active') {
    s.status = 'abandoned';
    s.updatedAt = Date.now();
    saveSessions();
  }
}

/** Serves a clip only for a question that is open now or the one queued right after it (preload). */
export function clipFor(sessionId: string, qid: string) {
  const s = byId().get(sessionId);
  if (!s || statusOf(s) === 'abandoned') return null;
  const q = s.questions.find((x) => x.id === qid);
  if (!q || q.status === 'voided') return null;
  const nextPending = s.questions.find((x) => x.status === 'pending');
  const allowed = q.status !== 'pending' || (q === nextPending && s.questions.some((x) => x.status === 'issued'));
  if (!allowed) return null;
  if (!q.fetchedAt) { q.fetchedAt = Date.now(); saveSessions(); }
  return q.clipFile;
}

// ───────── results and leaderboards ─────────

function eligible(s: Session, cfg = getConfig()) {
  return s.status === 'completed' && !s.invalid && !!s.summary && (s.summary.questions - s.summary.unanswered) >= cfg.leaderboardMinAnswered && s.summary.questions > 0;
}

export type BoardKind = 'overall' | 'daily' | 'concert';
export type BoardRow = { rank: number; name: string; gp: string; score: number; accuracy: number; avgResponseMs: number; games: number; you?: boolean };

const boardCache = new Map<string, { at: number; rows: (BoardRow & { fullGp: string })[] }>();
const BOARD_TTL_MS = 15_000;

export function leaderboard(kind: BoardKind, difficulty: Difficulty, opts: { night?: number | null; date?: string } = {}) {
  const cfg = getConfig();
  const key = `${kind}|${difficulty}|${opts.night ?? ''}|${opts.date ?? ''}|${cfg.leaderboardReset}`;
  const hit = mysqlEnabled() ? undefined : boardCache.get(key);
  if (hit && Date.now() - hit.at < BOARD_TTL_MS) return hit.rows;
  const since = periodStart(cfg.leaderboardReset);
  const entries = allSessions()
    .filter((s) => eligible(s, cfg) && s.difficulty === difficulty)
    .filter((s) => (kind === 'daily' ? s.date === opts.date : kind === 'concert' ? s.night === (opts.night ?? null) : (s.finishedAt ?? 0) >= since))
    .map((s) => ({ playerId: s.gp, score: s.summary!.score, accuracy: s.summary!.accuracy, avgResponseMs: s.summary!.avgResponseMs, finishedAt: s.finishedAt ?? 0 }));
  const rows = rankPlayers(entries).map((r) => ({
    rank: r.rank,
    name: firstName(getPlayer(r.entry.playerId)?.name ?? ''),
    gp: maskNumber(r.entry.playerId),
    fullGp: r.entry.playerId,
    score: r.entry.score,
    accuracy: r.entry.accuracy,
    avgResponseMs: r.entry.avgResponseMs,
    games: r.games,
  }));
  if (!mysqlEnabled()) boardCache.set(key, { at: Date.now(), rows });
  return rows;
}

export function playerStats(gp: string, difficulty: Difficulty) {
  const mine = allSessions().filter((s) => s.gp === gp && s.status === 'completed' && !s.invalid);
  const best = mine.filter((s) => s.difficulty === difficulty).reduce((m, s) => Math.max(m, s.summary?.score ?? 0), 0);
  return { personalBest: best, gamesPlayed: mine.length, attemptsToday: attemptsToday(gp), dailyLimit: getConfig().dailyAttemptLimit };
}

export function sessionResult(s: Session) {
  if (s.status !== 'completed' || !s.summary) throw new GameError('This game is not finished yet.', 409);
  const others = allSessions().filter((x) => x.gp === s.gp && x.id !== s.id && x.status === 'completed' && !x.invalid && x.difficulty === s.difficulty && (x.finishedAt ?? 0) < (s.finishedAt ?? 0));
  const previousBest = others.reduce((m, x) => Math.max(m, x.summary?.score ?? 0), 0);
  const board = getConfig().leaderboardEnabled ? leaderboard('overall', s.difficulty) : [];
  const me = board.find((r) => r.fullGp === s.gp);
  return {
    ...s.summary,
    difficulty: s.difficulty,
    night: s.night,
    maxScore: s.count * (s.rules.basePoints + Math.floor(s.rules.answerSeconds * s.rules.bonusPerSecond)),
    personalBest: Math.max(previousBest, s.summary.score),
    newBest: s.summary.score > previousBest && s.summary.score > 0,
    rank: me?.rank ?? null,
    rankedPlayers: board.length,
    eligible: eligible(s),
    review: s.questions.filter((q) => q.status === 'answered' || q.status === 'timeout').map((q) => ({
      title: q.title,
      artist: q.artist,
      chosenTitle: q.options.find((o) => o.id === q.chosen)?.title ?? null,
      correct: !!q.correct,
      points: q.points ?? 0,
      elapsedMs: q.elapsedMs ?? 0,
    })),
  };
}

// ───────── admin ─────────

export function invalidateSession(id: string, reason: string, restore = false) {
  const s = byId().get(id);
  if (!s) throw new GameError('Session not found.', 404);
  if (restore) delete s.invalid;
  else s.invalid = { reason: reason.slice(0, 200) || 'Invalidated by admin', at: Date.now() };
  sessionsDoc.flush();
  boardCache.clear();
  return s;
}

export function adminSessionRow(s: Session) {
  return {
    id: s.id,
    gp: s.gp,
    name: getPlayer(s.gp)?.name ?? '',
    difficulty: s.difficulty,
    night: s.night,
    date: s.date,
    status: statusOf(s),
    invalid: s.invalid ?? null,
    score: s.summary?.score ?? counted(s).reduce((n, q) => n + (q.points ?? 0), 0),
    correct: s.summary?.correct ?? counted(s).filter((q) => q.correct).length,
    questions: s.count,
    accuracy: s.summary?.accuracy ?? null,
    avgResponseMs: s.summary?.avgResponseMs ?? null,
    voids: s.voids,
    // Flags worth a look: perfect-speed answers are physically unlikely.
    suspicious: counted(s).some((q) => q.status === 'answered' && q.correct && (q.elapsedMs ?? 0) < 400),
    createdAt: s.createdAt,
    finishedAt: s.finishedAt ?? null,
  };
}

export function analytics(from: string, to: string, night: number | 'all') {
  const list = allSessions().filter((s) => s.date >= from && s.date <= to && (night === 'all' || s.night === night));
  const completed = list.filter((s) => s.status === 'completed' && s.summary);
  const valid = completed.filter((s) => !s.invalid);
  const days = new Map<string, { date: string; sessions: number; completed: number; players: Set<string> }>();
  for (const s of list) {
    const d = days.get(s.date) ?? { date: s.date, sessions: 0, completed: 0, players: new Set<string>() };
    d.sessions++;
    if (s.status === 'completed') d.completed++;
    d.players.add(s.gp);
    days.set(s.date, d);
  }
  const songStats = new Map<string, { songId: string; title: string; artist: string; plays: number; correct: number }>();
  for (const s of list) {
    for (const q of counted(s)) {
      const r = songStats.get(q.songId) ?? { songId: q.songId, title: q.title, artist: q.artist, plays: 0, correct: 0 };
      r.plays++;
      if (q.correct) r.correct++;
      songStats.set(q.songId, r);
    }
  }
  const songsOut = [...songStats.values()].map((r) => ({ ...r, correctRate: r.plays ? Math.round((r.correct / r.plays) * 1000) / 10 : 0 }));
  const rated = songsOut.filter((r) => r.plays >= 3);
  const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : 0);
  return {
    totals: {
      playerDays: [...days.values()].reduce((n, d) => n + d.players.size, 0),
      uniquePlayers: new Set(list.map((s) => s.gp)).size,
      sessions: list.length,
      completed: completed.length,
      abandoned: list.filter((s) => statusOf(s) === 'abandoned').length,
      active: list.filter((s) => statusOf(s) === 'active').length,
      invalid: list.filter((s) => s.invalid).length,
      avgScore: avg(valid.map((s) => s.summary!.score)),
      avgAccuracy: avg(valid.map((s) => s.summary!.accuracy)),
      avgDurationSec: avg(valid.map((s) => ((s.finishedAt ?? s.updatedAt) - s.createdAt) / 1000)),
      highestScore: valid.reduce((m, s) => Math.max(m, s.summary!.score), 0),
    },
    daily: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)).map((d) => ({ date: d.date, sessions: d.sessions, completed: d.completed, players: d.players.size })),
    mostPlayed: [...songsOut].sort((a, b) => b.plays - a.plays).slice(0, 10),
    easiest: [...rated].sort((a, b) => b.correctRate - a.correctRate).slice(0, 5),
    hardest: [...rated].sort((a, b) => a.correctRate - b.correctRate).slice(0, 5),
    songs: songsOut,
  };
}
