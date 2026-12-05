// Finish the Line: builds each day's rounds from the songs in content.ts (editable at /admin) and keeps the answers on the server.
// Only import this from API routes. The client gets rounds through GET /api/game/daily, without answers.
import { getContent, type SongInfo } from './content';
import { db, saveDb } from './store';
import { OPTIONS, ROUNDS, type DailyRound, type PublicRound, type Script } from './game';

type Ending = Script;
type RoundDef = PublicRound & { answer: number };

const words = (line: string) => line.trim().split(/\s+/).filter(Boolean);
const norm = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

// A line can be a round if both scripts have at least 3 words (so 2+ can be hidden and 1+ stays visible)
// and it isn't a section marker like "— Chorus —".
const isMarker = (line: string) => /^\s*[—–-]/.test(line);
const usable = (bn: string, ro: string) => !isMarker(bn) && !isMarker(ro) && words(bn).length >= 3 && words(ro).length >= 3;

/** Hides the last `k` words (capped so at least one word stays visible). */
function cut(line: string, k: number) {
  const w = words(line);
  const n = Math.max(1, Math.min(k, w.length - 1));
  return { prompt: w.slice(0, w.length - n).join(' '), ending: w.slice(w.length - n).join(' '), hidden: n };
}

// Small seeded PRNG so everyone gets the same rounds on the same day.
function seedFrom(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}
function mulberry32(a: number) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle<T>(arr: T[], rnd: () => number) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

type Line = { song: number; line: number; bn: string; ro: string };

function allLines(SONGS: SongInfo[]): Line[] {
  const out: Line[] = [];
  SONGS.forEach((s, song) => {
    const n = Math.min(s.bn.length, s.ro.length);
    for (let line = 0; line < n; line++) if (usable(s.bn[line], s.ro[line])) out.push({ song, line, bn: s.bn[line], ro: s.ro[line] });
  });
  return out;
}

function buildRound(SONGS: SongInfo[], target: Line, pool: Line[], rnd: () => number): RoundDef | null {
  // Hide 2–4 words, the same share in both scripts.
  const r = rnd();
  const pick = (line: string) => 2 + Math.floor(r * (Math.min(4, words(line).length - 1) - 1));
  const bn = cut(target.bn, pick(target.bn));
  const ro = cut(target.ro, pick(target.ro));
  const correct: Ending = { bn: bn.ending, ro: ro.ending };

  // Decoys: endings of other lines, same number of hidden words, never the same text as another option.
  const seen = { bn: new Set([norm(correct.bn)]), ro: new Set([norm(correct.ro)]) };
  const decoys: Ending[] = [];
  for (const o of shuffle(pool, rnd)) {
    if (decoys.length === OPTIONS - 1) break;
    if (o.song === target.song && o.line === target.line) continue;
    const d: Ending = { bn: cut(o.bn, bn.hidden).ending, ro: cut(o.ro, ro.hidden).ending };
    if (seen.bn.has(norm(d.bn)) || seen.ro.has(norm(d.ro))) continue;
    seen.bn.add(norm(d.bn));
    seen.ro.add(norm(d.ro));
    decoys.push(d);
  }
  if (decoys.length < OPTIONS - 1) return null;

  const options = shuffle([correct, ...decoys], rnd);
  const s = SONGS[target.song];
  return {
    round: 0,
    title: s.title,
    band: s.band,
    night: s.night,
    prompt: { bn: bn.prompt, ro: ro.prompt },
    hidden: { bn: bn.hidden, ro: ro.hidden },
    options,
    answer: options.indexOf(correct),
  };
}

// Today's rounds are kept with the plays (globalThis survives dev reloads; both reset on a server restart),
// so the answers people already gave always match the rounds they were shown.
type Day = { id: string; contentVersion: number; rounds: RoundDef[] };
const g = globalThis as unknown as { __gpCholoRounds?: Map<string, Day> };
const days: Map<string, Day> = (g.__gpCholoRounds ??= new Map());

const playersOn = (date: string) => [...db.gamePlays.values()].filter((p) => p.date === date).length;

function day(date: string): Day {
  const { songs, updatedAt } = getContent();
  const hit = days.get(date);
  if (hit && (hit.contentVersion === updatedAt || playersOn(date) > 0)) return hit;
  if (days.size > 60) {
    const playedDates = new Set([...db.gamePlays.values()].map((play) => play.date));
    for (const cachedDate of days.keys()) {
      if (!playedDates.has(cachedDate)) days.delete(cachedDate);
    }
  }
  // `id` changes whenever the rounds are rebuilt, so browsers know to drop answers saved for older rounds.
  const fresh: Day = { id: `${updatedAt.toString(36)}-${Date.now().toString(36)}`, contentVersion: updatedAt, rounds: generate(songs, date) };
  days.set(date, fresh);
  return fresh;
}

/**
 * The day's rounds, with answers. Same input date → same rounds for everyone.
 * GAME_SEED_SECRET (server-only) is mixed into the seed so nobody can work out the answers from the source.
 * When an admin edits the songs, today's rounds are rebuilt only if nobody has played today yet;
 * once someone has, the day stays frozen until tomorrow or until an admin restarts today (restartDay).
 */
export function dailyRounds(date: string): RoundDef[] {
  return day(date).rounds;
}

/** Identifies this build of the day's rounds (see `day`). */
export function roundsId(date: string) {
  return day(date).id;
}

/** For the admin: is today's game still on older lyrics, and how many people played it? */
export function dayStatus(date: string) {
  const d = day(date);
  return { stale: d.contentVersion !== getContent().updatedAt, players: playersOn(date) };
}

/** Admin: throw away today's plays (and the points they earned) and rebuild the rounds from the current songs. */
export function restartDay(date: string) {
  const affected = new Set<string>();
  for (const [key, p] of db.gamePlays) {
    if (p.date !== date) continue;
    const player = db.gamePlayers.get(p.gp);
    if (player) player.totalPoints = Math.max(0, player.totalPoints - p.points);
    db.gamePlays.delete(key);
    affected.add(p.gp);
  }
  // Today's answers are gone, so streaks built (or broken) by them go back to what the earlier days left.
  for (const gp of affected) recomputeStreak(gp);
  saveDb(true);
  days.delete(date);
  return day(date);
}

/** How many rounds a given set of songs would give (for the admin: "the game can make 5 rounds from these songs"). */
export function playableRounds(songs: SongInfo[], date: string) {
  return generate(songs, date).length;
}

function generate(SONGS: SongInfo[], date: string): RoundDef[] {
  const rnd = mulberry32(seedFrom(`${process.env.GAME_SEED_SECRET || 'cholo-dev'}|finish-the-line|${date}`));
  const lines = allLines(SONGS);
  const order = shuffle(lines, rnd);
  const rounds: RoundDef[] = [];
  const used = new Set<string>();
  const songsUsed = new Set<number>();

  // First pass: a different song and a different line text each round. Second pass: fill up with whatever is left
  // (with placeholder lyrics every song has the same lines, so this is where repeats come from).
  for (const strict of [true, false]) {
    for (const l of order) {
      if (rounds.length === ROUNDS) break;
      const id = `${l.song}:${l.line}`;
      if (used.has(id) || (strict && songsUsed.has(l.song))) continue;
      const def = buildRound(SONGS, l, lines, rnd);
      if (!def) continue;
      if (strict && rounds.some((r) => norm(r.prompt.ro) === norm(def.prompt.ro))) continue;
      used.add(id);
      songsUsed.add(l.song);
      rounds.push({ ...def, round: rounds.length });
    }
  }

  return rounds;
}

export function publicRounds(date: string): PublicRound[] {
  return dailyRounds(date).map(({ answer: _answer, ...r }) => r);
}

/**
 * The day's rounds for the list on the page: the lyric and options only for rounds this GP number has already started.
 * Sending every round up front would let a player look the answers up before starting the clock.
 */
export function dailyFor(date: string, gp: string | null): DailyRound[] {
  const starts = gp ? db.gamePlays.get(`${date}:${gp}`)?.starts ?? [] : [];
  return publicRounds(date).map((r, i) => (starts[i] ? r : { round: r.round, title: r.title, band: r.band, night: r.night }));
}

/** Streak = correct answers in a row up to the latest one, across every day this GP number played. */
export function recomputeStreak(gp: string) {
  const player = db.gamePlayers.get(gp);
  if (!player) return;
  const answers = [...db.gamePlays.values()]
    .filter((p) => p.gp === gp)
    .flatMap((p) => p.answers.filter((a): a is NonNullable<typeof a> => !!a))
    .sort((a, b) => a.at - b.at);
  let streak = 0;
  for (const a of answers) streak = a.correct ? streak + 1 : 0;
  player.streak = streak;
}
