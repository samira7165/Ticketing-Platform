import { databaseRoute } from '@/lib/mysql';
import { readBody } from '@/lib/body';
import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { DAYS } from '@/lib/event';
import { adminDays, daySettings, db, saveDb, type DayMode } from '@/lib/store';

const MODES: DayMode[] = ['auto', 'open', 'closed'];
const MAX_CAPACITY = 1_000_000;

// POST { id, mode?: 'auto' | 'open' | 'closed', capacity?: number | null }
// capacity: null resets to the default from event.ts.
async function handlePOST(req: NextRequest) {
  const denied = requireAdmin(req, 'operations');
  if (denied) return denied;

  const body = await readBody(req);
  const day = DAYS.find((d) => d.id === Number(body.id));
  if (!day) return bad('Unknown day.');

  const next = { ...daySettings(day.id) };

  if (body.mode !== undefined) {
    if (!MODES.includes(body.mode as DayMode)) return bad('Mode must be auto, open or closed.');
    next.mode = body.mode as DayMode;
  }

  if (body.capacity === null) {
    delete next.capacity;
  } else if (body.capacity !== undefined) {
    const cap = Number(body.capacity);
    if (!Number.isInteger(cap) || cap < 0 || cap > MAX_CAPACITY) return bad(`Ticket limit must be a whole number from 0 to ${MAX_CAPACITY}.`);
    next.capacity = cap;
  }

  db.settings.set(day.id, next);
  saveDb();
  return NextResponse.json({ ok: true, days: adminDays() });
}

function bad(error: string, status = 400) {
  return NextResponse.json({ ok: false, error }, { status });
}

export const POST = databaseRoute(handlePOST, true);
