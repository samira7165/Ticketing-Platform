// In-memory mock "database" so the app runs with no backend.
// Swap this for your NestJS API + a real database (Postgres/Redis) before launch.
import { DAYS, type DayConfig } from './event';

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

type Db = {
  otps: Map<string, OtpEntry>;
  passes: Map<string, Pass>; // key: `${gp}:${day}`
  settings: Map<number, DaySettings>;
};

const g = globalThis as unknown as { __gpCholoDb?: Db };
export const db: Db = g.__gpCholoDb ?? (g.__gpCholoDb = { otps: new Map(), passes: new Map(), settings: new Map() });
db.settings ??= new Map(); // older in-memory db from before admin settings existed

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
    return { ...d, capacity, status: dayStatus(d, now), taken, left: Math.max(capacity - taken, 0) };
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
