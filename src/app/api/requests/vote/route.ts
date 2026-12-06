import { databaseRoute } from '@/lib/mysql';
import { readBody } from '@/lib/body';
import { NextResponse } from 'next/server';
import { db, publicRequest, saveDb } from '@/lib/store';
import { bad, passFrom, votedBy } from '@/lib/requests';

// POST { passId, gp, night, id } → toggles this pass's +1 on a request.
async function handlePOST(req: Request) {
  const body = await readBody(req);
  const who = passFrom(body);
  if ('error' in who) return who.error;
  const { pass } = who;

  const r = db.requests.get(String(body.id ?? ''));
  if (!r || r.night !== pass.day || r.hidden) return bad('That song is no longer on the board.', 404);

  if (r.voters.has(pass.id)) r.voters.delete(pass.id);
  else r.voters.add(pass.id);
  saveDb();
  return NextResponse.json({ ok: true, voted: r.voters.has(pass.id), request: publicRequest(r), mine: votedBy(pass.id, pass.day) });
}

export const POST = databaseRoute(handlePOST, true);
