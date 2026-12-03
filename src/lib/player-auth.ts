// Player identity for games: a GP number that has been verified, either by holding a pass
// (registered through OTP) or by the same OTP check without registering for a night.
// The browser keeps a signed token `${payload}.${hmac}`; there are no passwords or extra accounts.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { jsonDoc } from './jsondb';
import { db } from './store';

const TOKEN_DAYS = 30;

export type Player = { gp: string; name: string; via: 'pass' | 'otp'; createdAt: number; lastSeenAt: number };
const players = jsonDoc<{ players: Record<string, Player> }>('players', () => ({ players: {} }));

function secret() {
  const s = process.env.PLAYER_TOKEN_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === 'production') throw new Error('PLAYER_TOKEN_SECRET is not set.');
  return 'dev-only-player-secret';
}

const sign = (payload: string) => createHmac('sha256', secret()).update(`player:${payload}`).digest('base64url');

export function issueToken(gp: string, name: string, via: Player['via']) {
  const now = Date.now();
  const existing = players.data.players[gp];
  players.data.players[gp] = { gp, name: name || existing?.name || '', via: existing?.via === 'pass' ? 'pass' : via, createdAt: existing?.createdAt ?? now, lastSeenAt: now };
  players.save();
  const payload = Buffer.from(JSON.stringify({ gp, exp: now + TOKEN_DAYS * 86_400_000 })).toString('base64url');
  return { token: `${payload}.${sign(payload)}`, gp, name: players.data.players[gp].name };
}

export function playerFromToken(token: string | null | undefined): Player | null {
  if (!token) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  let expected: string;
  try { expected = sign(payload); } catch { return null; }
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const { gp, exp } = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (typeof gp !== 'string' || Number(exp) < Date.now()) return null;
    return players.data.players[gp] ?? { gp, name: '', via: 'otp', createdAt: 0, lastSeenAt: 0 };
  } catch {
    return null;
  }
}

/** For route handlers: the signed-in player, or a 401 response. */
export function requirePlayer(req: Request): { player: Player } | { error: NextResponse } {
  const auth = req.headers.get('authorization') || '';
  const player = playerFromToken(auth.startsWith('Bearer ') ? auth.slice(7) : null);
  if (!player) return { error: NextResponse.json({ ok: false, error: 'Please verify your GP number to play.', needsLogin: true }, { status: 401 }) };
  return { player };
}

export const getPlayer = (gp: string) => players.data.players[gp] ?? null;
export const firstName = (name: string) => (name || '').trim().split(/\s+/)[0]?.slice(0, 20) || 'Player';

/** True when this GP number holds a pass for any night. */
export function hasPass(gp: string) {
  for (const p of db.passes.values()) if (p.gp === gp) return true;
  return false;
}
