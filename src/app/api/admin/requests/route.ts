import { databaseRoute } from '@/lib/mysql';
import { readBody } from '@/lib/body';
import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { DAYS } from '@/lib/event';
import { db, publicRequest, requestBoard, saveDb } from '@/lib/store';

export const dynamic = 'force-dynamic';

const adminList = () =>
  DAYS.flatMap((d) => requestBoard(d.id, true).map((r) => ({ ...publicRequest(r), hidden: r.hidden })));

// GET → every request on every night, hidden ones included.
function handleGET(req: NextRequest) {
  const denied = requireAdmin(req, 'operations');
  if (denied) return denied;
  return NextResponse.json({ ok: true, requests: adminList() });
}

// POST { id, hidden } → hide a request from the public board (or bring it back).
async function handlePOST(req: NextRequest) {
  const denied = requireAdmin(req, 'operations');
  if (denied) return denied;
  const body = await readBody(req);
  const r = db.requests.get(String(body.id ?? ''));
  if (!r) return NextResponse.json({ ok: false, error: 'Request not found.' }, { status: 404 });
  r.hidden = Boolean(body.hidden);
  saveDb();
  return NextResponse.json({ ok: true, requests: adminList() });
}

export const GET = databaseRoute(handleGET, false);
export const POST = databaseRoute(handlePOST, true);
