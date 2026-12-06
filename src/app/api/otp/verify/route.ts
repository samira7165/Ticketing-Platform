import { databaseRoute } from '@/lib/mysql';
import { readBody } from '@/lib/body';
import { NextResponse } from 'next/server';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { DAYS } from '@/lib/event';
import { db, dayStatus, saveDb, type Pass } from '@/lib/store';
import { limit } from '@/lib/rate-limit';
import { normaliseBdNumber } from '@/lib/validate';

const MAX_ATTEMPTS = 5;

async function handlePOST(req: Request) {
  const body = await readBody(req);
  const gp = normaliseBdNumber(String(body.gp ?? ''));
  const code = String(body.code ?? '').replace(/\D/g, '');
  const limited = limit(req, 'reg-verify', gp || 'none', 10, 10 * 60_000);
  if (limited) return limited;

  const entry = db.otps.get(gp);
  if (!entry) return bad('No code was requested for this number. Start again.');
  if (Date.now() > entry.expiresAt) {
    db.otps.delete(gp);
    return bad('This code has expired. Request a new one.');
  }
  if (entry.attempts >= MAX_ATTEMPTS) {
    db.otps.delete(gp);
    return bad('Too many wrong tries. Request a new code.', 429);
  }

  const given = Buffer.from(createHash('sha256').update(`${gp}:${code}`).digest('hex'));
  const expected = Buffer.from(entry.codeHash);
  if (code.length !== 6 || !timingSafeEqual(given, expected)) {
    entry.attempts++;
    return bad(`Wrong code. ${MAX_ATTEMPTS - entry.attempts} tries left.`);
  }

  // Re-check the day window: it may have closed while the user was typing.
  const day = DAYS.find((d) => d.id === entry.pending.day)!;
  if (dayStatus(day) !== 'open') {
    db.otps.delete(gp);
    return bad(`${day.label} registration just closed.`);
  }
  const key = `${gp}:${day.id}`;
  if (db.passes.has(key)) {
    db.otps.delete(gp);
    return NextResponse.json({ ok: true, pass: db.passes.get(key) });
  }

  const pass: Pass = {
    id: `GPC-${day.id}-${randomBytes(4).toString('hex').toUpperCase()}`,
    day: day.id,
    name: entry.pending.name,
    phone: entry.pending.phone,
    gp,
    createdAt: Date.now(),
  };
  db.passes.set(key, pass);
  db.otps.delete(gp);
  saveDb(true);
  return NextResponse.json({ ok: true, pass });
}

function bad(error: string, status = 400) {
  return NextResponse.json({ ok: false, error }, { status });
}

export const POST = databaseRoute(handlePOST, true);
