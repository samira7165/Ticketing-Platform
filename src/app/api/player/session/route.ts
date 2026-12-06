import { databaseRoute } from '@/lib/mysql';
import { readBody } from '@/lib/body';
import { NextResponse } from 'next/server';
import { issueToken } from '@/lib/player-auth';
import { limit } from '@/lib/rate-limit';
import { findAnyPass } from '@/lib/store';
import { normaliseBdNumber } from '@/lib/validate';

// POST { passId, gp } → { token, gp, name }. Pass holders are already OTP-verified, so their pass signs them in.
async function handlePOST(req: Request) {
  const body = await readBody(req);
  const gp = normaliseBdNumber(String(body.gp ?? ''));
  const limited = limit(req, 'player-session', gp || 'none', 20, 60_000);
  if (limited) return limited;
  const pass = findAnyPass(String(body.passId ?? ''), gp);
  if (!pass) return NextResponse.json({ ok: false, error: "We couldn't find that pass. Verify your number instead." }, { status: 403 });
  try {
    return NextResponse.json({ ok: true, ...issueToken(gp, pass.name, 'pass') });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}

export const POST = databaseRoute(handlePOST, true);
