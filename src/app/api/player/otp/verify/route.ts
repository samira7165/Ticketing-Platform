import { databaseRoute } from '@/lib/mysql';
import { readBody } from '@/lib/body';
import { NextResponse } from 'next/server';
import { createHash, timingSafeEqual } from 'node:crypto';
import { issueToken } from '@/lib/player-auth';
import { limit } from '@/lib/rate-limit';
import { db } from '@/lib/store';
import { normaliseBdNumber } from '@/lib/validate';

const MAX_ATTEMPTS = 5;

// POST { gp, code } → { token, gp, name }
async function handlePOST(req: Request) {
  const body = await readBody(req);
  const gp = normaliseBdNumber(String(body.gp ?? ''));
  const code = String(body.code ?? '').replace(/\D/g, '');
  const limited = limit(req, 'player-verify', gp || 'none', 10, 10 * 60_000);
  if (limited) return limited;

  const key = `play:${gp}`;
  const entry = db.otps.get(key);
  if (!entry) return bad('No code was requested for this number. Start again.');
  if (Date.now() > entry.expiresAt) {
    db.otps.delete(key);
    return bad('This code has expired. Request a new one.');
  }
  if (entry.attempts >= MAX_ATTEMPTS) {
    db.otps.delete(key);
    return bad('Too many wrong tries. Request a new code.', 429);
  }
  const given = Buffer.from(createHash('sha256').update(`${gp}:${code}`).digest('hex'));
  if (code.length !== 6 || !timingSafeEqual(given, Buffer.from(entry.codeHash))) {
    entry.attempts++;
    return bad(`Wrong code. ${MAX_ATTEMPTS - entry.attempts} tries left.`);
  }
  db.otps.delete(key);
  try {
    return NextResponse.json({ ok: true, ...issueToken(gp, entry.pending.name, 'otp') });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}

function bad(error: string, status = 400) {
  return NextResponse.json({ ok: false, error }, { status });
}

export const POST = databaseRoute(handlePOST, true);
