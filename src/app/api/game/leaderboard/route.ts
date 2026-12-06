import { NextResponse, type NextRequest } from 'next/server';
import { dhakaDate, isIsoDate, type LeaderRow } from '@/lib/game';
import { allTimeBoard, dayBoard } from '@/lib/leaderboard';
import { bad } from '@/lib/requests';
import { maskNumber } from '@/lib/validate';
import { databaseRoute } from '@/lib/mysql';

export const dynamic = 'force-dynamic';

const TOP = 20;

// GET ?date=YYYY-MM-DD (default: today in Dhaka) → top 20 for that day.
// GET ?scope=all → top 20 across every day (total points).
// GP numbers are masked. Ties: more correct answers first, then whoever got there first.
function handleGET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const scope = sp.get('scope') === 'all' ? 'all' : 'day';
  const date = sp.get('date') || dhakaDate();
  if (scope === 'day' && !isIsoDate(date)) return bad('Use a date like 2026-12-02.');
  const board = scope === 'all' ? allTimeBoard() : dayBoard(date);
  const rows: LeaderRow[] = board.slice(0, TOP).map((r) => ({
    rank: r.rank, gp: maskNumber(r.gp), points: r.points, correct: r.correct, answered: r.answered, days: r.days, streak: r.streak,
  }));
  return NextResponse.json({ ok: true, scope, date: scope === 'all' ? null : date, players: board.length, rows });
}

export const GET = databaseRoute(handleGET, false);
