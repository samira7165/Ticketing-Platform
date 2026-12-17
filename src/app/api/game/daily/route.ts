import { databaseRoute } from '@/lib/mysql';
import { NextResponse, type NextRequest } from 'next/server';
import { readBody } from '@/lib/body';
import { ROUND_MS, dhakaDate, isIsoDate } from '@/lib/game';
import { dailyFor, roundsId } from '@/lib/game-server';
import { bad } from '@/lib/requests';
import { findAnyPass } from '@/lib/store';
import { normaliseBdNumber } from '@/lib/validate';

export const dynamic = 'force-dynamic';

function respond(date: string, gp: string | null) {
  const today = dhakaDate();
  if (!isIsoDate(date)) return bad('Use a date like 2026-12-02.');
  if (date > today) return bad("That day's challenge isn't out yet.");
  const rounds = dailyFor(date, gp);
  if (!rounds.length) return bad("The game isn't ready yet. Check back soon.", 503);
  return NextResponse.json({ ok: true, date, version: roundsId(date), roundMs: ROUND_MS, rounds });
}

// GET ?date=YYYY-MM-DD (default: today in Dhaka) → that day's rounds: song names only, no lyrics, options or answers.
// Each round's lyric and options come from POST /api/game/start, which starts its clock.
function handleGET(req: NextRequest) {
  return respond(req.nextUrl.searchParams.get('date') || dhakaDate(), null);
}

// POST { passId, gp, date? } → the same, plus the full lyric and options for rounds this GP number already started
// (so a reload can show the round in progress and the finished day's review).
async function handlePOST(req: Request) {
  const body = await readBody(req);
  const gp = normaliseBdNumber(String(body.gp ?? ''));
  if (!findAnyPass(String(body.passId ?? ''), gp)) return bad("We couldn't find your pass. Register for the concert first.", 403);
  return respond(typeof body.date === 'string' ? body.date : dhakaDate(), gp);
}

export const GET = databaseRoute(handleGET, false);
export const POST = databaseRoute(handlePOST, true);
