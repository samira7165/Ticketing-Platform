import { NextResponse, type NextRequest } from 'next/server';
import { ROUND_MS, dhakaDate, isIsoDate } from '@/lib/game';
import { publicRounds, roundsId } from '@/lib/game-server';
import { bad } from '@/lib/requests';

export const dynamic = 'force-dynamic';

// GET ?date=YYYY-MM-DD (default: today in Dhaka) → that day's rounds, without the answers.
export function GET(req: NextRequest) {
  const today = dhakaDate();
  const date = req.nextUrl.searchParams.get('date') || today;
  if (!isIsoDate(date)) return bad('Use a date like 2026-12-02.');
  if (date > today) return bad("That day's challenge isn't out yet.");
  const rounds = publicRounds(date);
  if (!rounds.length) return bad("The game isn't ready yet. Check back soon.", 503);
  return NextResponse.json({ ok: true, date, version: roundsId(date), roundMs: ROUND_MS, rounds });
}
