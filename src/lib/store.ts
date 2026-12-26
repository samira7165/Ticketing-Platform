// Registration and game collections, hydrated from the active data source.
import { DAYS, type DayConfig } from './event';
import { nightFor } from './content';
import { jsonDoc } from './jsondb';
import { databaseScope } from './mysql';

export type DayStatus = 'open' | 'upcoming' | 'closed';

export type Pass = {
  id: string;
  day: number;
  name: string;
  phone: string;
  gp: string;
  createdAt: number;
};

type OtpEntry = {
  codeHash: string;
  expiresAt: number;
  attempts: number;
  lastSentAt: number;
  pending: { day: number; name: string; phone: string };
};

// Admin overrides per day. 'auto' follows opensAt/closesAt from event.ts;
// 'open' / 'closed' force the state regardless of the dates. Capacity still applies when forced open.
export type DayMode = 'auto' | 'open' | 'closed';
export type DaySettings = { mode: DayMode; capacity?: number };

// Song requests: pass holders suggest songs for their night and +1 each other's.
// The same song typed twice (any case/punctuation) counts as one request with more votes.
export type SongRequest = {
  id: string;
  night: number;
  title: string;
  artist: string;
  key: string; // normalised title|artist, used to merge duplicates
  by: string; // pass ID that suggested it first
  byName: string; // first name only, shown publicly
  voters: Set<string>; // pass IDs
  createdAt: number;
  hidden: boolean; // admin moderation
};

// Finish the Line (app/game): one daily play per GP number, scored on the server.
export type GameAnswer = { choice: number | null; correct: boolean; points: number; at: number };
export type GamePlay = {
  gp: string;
  date: string; // YYYY-MM-DD, Asia/Dhaka
  answers: (GameAnswer | undefined)[]; // by round index; set once, never overwritten
  starts?: (number | undefined)[]; // by round index: when the server showed the round (the clock runs from here)
  points: number;
  correct: number;
  startedAt: number;
  updatedAt: number;
};
export type GamePlayer = { gp: string; totalPoints: number; streak: number; lastDaily: string };

// Immersive mode (/experience): one song request per band per GP number (POST /api/song-request).
export type BandRequest = { id: string; gp: string; passId: string; night: number; bandId: string; song: string; createdAt: number };

type Db = {
  otps: Map<string, OtpEntry>;
  passes: Map<string, Pass>; // key: `${gp}:${day}`
  settings: Map<number, DaySettings>;
  requests: Map<string, SongRequest>; // key: request id
  gamePlays: Map<string, GamePlay>; // key: `${date}:${gp}`
  gamePlayers: Map<string, GamePlayer>; // key: gp
  bandRequests: Map<string, BandRequest>; // key: `${gp}:${bandId}`
};

// OTPs use a separate expiring collection in MySQL and stay in memory in standalone development.
type SavedRequest = Omit<SongRequest, 'voters'> & { voters: string[] };
type Saved = { passes: Pass[]; settings: [number, DaySettings][]; requests: SavedRequest[]; gamePlays: GamePlay[]; gamePlayers: GamePlayer[]; bandRequests?: BandRequest[] };
const saved = jsonDoc<Saved | null>('store', () => null);
const otpDoc = jsonDoc<[string, OtpEntry][]>('otps', () => []);

function hydrate(): Db {
  const s = saved.data;
  return {
    otps: new Map(),
    passes: new Map((s?.passes ?? []).map((p) => [`${p.gp}:${p.day}`, p])),
    settings: new Map(s?.settings ?? []),
    requests: new Map((s?.requests ?? []).map((r) => [r.id, { ...r, voters: new Set(r.voters) }])),
    gamePlays: new Map((s?.gamePlays ?? []).map((p) => [`${p.date}:${p.gp}`, { ...p, answers: p.answers.map((a) => a ?? undefined), starts: (p.starts ?? []).map((t) => t ?? undefined) }])),
    gamePlayers: new Map((s?.gamePlayers ?? []).map((p) => [p.gp, p])),
    bandRequests: new Map((s?.bandRequests ?? []).map((r) => [`${r.gp}:${r.bandId}`, r])),
  };
}

const g = globalThis as unknown as { __gpCholoDb?: Db };

function currentDb(): Db {
  const scope = databaseScope();
  if (!scope) return g.__gpCholoDb ??= hydrate();
  const existing = scope.values.get('store') as Db | undefined;
  if (existing) return existing;
  const current = hydrate();
  scope.values.set('store', current);
  return current;
}

export const db: Db = {
  get otps() {
    const scope = databaseScope();
    const current = currentDb();
    if (scope && !scope.values.has('otps')) {
      const original = otpDoc.data;
      current.otps = new Map(original);
      scope.values.set('otps', true);
      if (scope.writable) {
        const previous = JSON.stringify(original);
        scope.beforeCommit.push(() => {
          const next = [...current.otps].filter(([, entry]) => entry.expiresAt > Date.now());
          if (JSON.stringify(next) !== previous) {
            otpDoc.data = next;
            otpDoc.save();
          }
        });
      }
    }
    return current.otps;
  },
  get passes() { return currentDb().passes; },
  get settings() { return currentDb().settings; },
  get requests() { return currentDb().requests; },
  get gamePlays() { return currentDb().gamePlays; },
  get gamePlayers() { return currentDb().gamePlayers; },
  get bandRequests() { return currentDb().bandRequests; },
};

/** Call after changing anything in `db` (except OTPs). `now` writes before returning: use it when losing the change would matter. */
export function saveDb(now = false) {
  saved.data = {
    passes: [...db.passes.values()],
    settings: [...db.settings.entries()],
    requests: [...db.requests.values()].map((r) => ({ ...r, voters: [...r.voters] })),
    gamePlays: [...db.gamePlays.values()],
    gamePlayers: [...db.gamePlayers.values()],
    bandRequests: [...db.bandRequests.values()],
  };
  if (now) saved.flush();
  else saved.save();
}

/** Looks up a pass from what the browser kept after registering. Null if it doesn't match. */
export function findPass(passId: string, gp: string, night: number): Pass | null {
  const p = db.passes.get(`${gp}:${night}`);
  return p && p.id === passId ? p : null;
}

/** Any pass (any night) with this ID and GP number. Used by the game, which isn't tied to a night. */
export function findAnyPass(passId: string, gp: string): Pass | null {
  for (const d of DAYS) {
    const p = findPass(passId, gp, d.id);
    if (p) return p;
  }
  return null;
}

export const songKey = (title: string, artist: string) => {
  const n = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
  return `${n(title)}|${n(artist)}`;
};

export type PublicRequest = { id: string; night: number; title: string; artist: string; byName: string; votes: number; createdAt: number };

export function publicRequest(r: SongRequest): PublicRequest {
  return { id: r.id, night: r.night, title: r.title, artist: r.artist, byName: r.byName, votes: r.voters.size, createdAt: r.createdAt };
}

/** Most-voted first; ties go to whoever asked first. */
export function requestBoard(night: number, includeHidden = false) {
  return [...db.requests.values()]
    .filter((r) => r.night === night && (includeHidden || !r.hidden) && r.voters.size > 0)
    .sort((a, b) => b.voters.size - a.voters.size || a.createdAt - b.createdAt);
}

export function daySettings(day: number): DaySettings {
  return db.settings.get(day) ?? { mode: 'auto' };
}

export function dayCapacity(d: DayConfig) {
  return daySettings(d.id).capacity ?? d.capacity;
}

export function passesTaken(day: number) {
  let n = 0;
  for (const p of db.passes.values()) if (p.day === day) n++;
  return n;
}

export function dayStatus(d: DayConfig, now = Date.now()): DayStatus {
  const { mode } = daySettings(d.id);
  if (mode === 'closed') return 'closed';
  const full = passesTaken(d.id) >= dayCapacity(d);
  if (mode === 'open') return full ? 'closed' : 'open';
  if (now < Date.parse(d.opensAt)) return 'upcoming';
  if (now > Date.parse(d.closesAt) || full) return 'closed';
  return 'open';
}

export function daysWithStatus(now = Date.now()) {
  return DAYS.map((d) => {
    const taken = passesTaken(d.id);
    const capacity = dayCapacity(d);
    return { ...d, concertDate: nightFor(d.id)?.date || d.concertDate, capacity, status: dayStatus(d, now), taken, left: Math.max(capacity - taken, 0) };
  });
}

export type DayWithStatus = ReturnType<typeof daysWithStatus>[number];

// Admin view: public day info plus the override mode and the default capacity from event.ts.
export function adminDays(now = Date.now()) {
  return daysWithStatus(now).map((d) => ({
    ...d,
    mode: daySettings(d.id).mode,
    defaultCapacity: DAYS.find((x) => x.id === d.id)!.capacity,
  }));
}

export type AdminDay = ReturnType<typeof adminDays>[number];
