// Browser side of player sign-in for games (see lib/player-auth.ts). Client only.
import type { Pass } from './store';

const KEY = 'gpc-player';
const BASE = process.env.NEXT_PUBLIC_API_BASE || '';

export type PlayerSession = { token: string; gp: string; name: string };

export function savedPlayer(): PlayerSession | null {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) || 'null');
    return p?.token ? p : null;
  } catch {
    return null;
  }
}

export function savePlayer(p: PlayerSession | null) {
  try {
    if (p) localStorage.setItem(KEY, JSON.stringify(p));
    else localStorage.removeItem(KEY);
  } catch {}
}

export function savedPasses(): Pass[] {
  try { return JSON.parse(localStorage.getItem('gpc-passes') || '[]'); } catch { return []; }
}

export class ApiError extends Error {
  constructor(message: string, public status: number, public data: Record<string, unknown>) { super(message); }
}

/** fetch for game endpoints: JSON in/out, player token attached, `{ ok:false }` turned into ApiError. */
export async function gameApi<T>(path: string, body?: unknown, method?: string): Promise<T> {
  const token = savedPlayer()?.token;
  const res = await fetch(`${BASE}/api${path}`, {
    method: method ?? (body === undefined ? 'GET' : 'POST'),
    headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({ ok: false, error: 'Something went wrong. Try again.' }));
  if (res.status === 401 && data.needsLogin) savePlayer(null);
  if (!res.ok || data.ok === false) throw new ApiError(data.error || 'Something went wrong. Try again.', res.status, data);
  return data as T;
}

/** Signs in with a pass saved on this device (pass holders already verified their number by OTP). */
export async function signInWithPass(): Promise<PlayerSession | null> {
  for (const p of savedPasses()) {
    try {
      const r = await gameApi<PlayerSession>('/player/session', { passId: p.id, gp: p.gp });
      const s = { token: r.token, gp: r.gp, name: r.name };
      savePlayer(s);
      return s;
    } catch {
      // that pass is unknown to the server (e.g. after a restart); try the next one
    }
  }
  return null;
}
