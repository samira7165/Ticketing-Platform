import { databaseRoute } from '@/lib/mysql';
import { readBody } from '@/lib/body';
import { NextResponse } from 'next/server';
import { db } from '@/lib/store';
import { MAX_SUGGESTIONS, passFrom, votedBy } from '@/lib/requests';

// POST { passId, gp, night } → which songs this pass has +1'd, and how many new suggestions it has left.
async function handlePOST(req: Request) {
  const body = await readBody(req);
  const who = passFrom(body);
  if ('error' in who) return who.error;
  const { pass } = who;
  const suggested = [...db.requests.values()].filter((r) => r.by === pass.id).length;
  return NextResponse.json({ ok: true, mine: votedBy(pass.id, pass.day), left: Math.max(0, MAX_SUGGESTIONS - suggested) });
}

export const POST = databaseRoute(handlePOST, true);
