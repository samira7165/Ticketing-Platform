import { databaseRoute } from '@/lib/mysql';
import { readBody } from '@/lib/body';
import { NextResponse } from 'next/server';
import { randomInt } from 'node:crypto';
import { DAYS } from '@/lib/event';
import { devSkipRegistration } from '@/lib/dev';
import { db, saveDb, type Pass } from '@/lib/store';
import { isGpNumber, normaliseBdNumber } from '@/lib/validate';

// DEV ONLY. POST { gp? } → { ok, passes } — a test pass for every night, without OTP.
// Same gp → same passes (so they survive a server restart); no gp → a new random test number.
async function handlePOST(req: Request) {
  if (!devSkipRegistration()) return NextResponse.json({ ok: false, error: 'Not found.' }, { status: 404 });
  const body = await readBody(req);
  const asked = normaliseBdNumber(String(body.gp ?? ''));
  const gp = isGpNumber(asked) ? asked : `017${String(randomInt(0, 1e8)).padStart(8, '0')}`;
  const passes: Pass[] = DAYS.map((d) => {
    const key = `${gp}:${d.id}`;
    const existing = db.passes.get(key);
    if (existing) return existing;
    const pass: Pass = { id: `GPC-${d.id}-T${gp.slice(-7)}`, day: d.id, name: 'Test Player', phone: gp, gp, createdAt: Date.now() };
    db.passes.set(key, pass);
    return pass;
  });
  saveDb();
  return NextResponse.json({ ok: true, passes });
}

export const POST = databaseRoute(handlePOST, true);
