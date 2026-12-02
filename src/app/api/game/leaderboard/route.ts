import { NextResponse, type NextRequest } from 'next/server';
import { dhakaDate, isIsoDate, type LeaderRow } from '@/lib/game';
import { db } from '@/lib/store';
import { bad } from '@/lib/requests';
import { maskNumber } from '@/lib/validate';

export const dynamic = 'force-dynamic';

const TOP = 20;

// GET ?date=YYYY-MM-DD (default: today in Dhaka) → top 20 for that day. GP numbers are masked.
// Ties: more correct answers first, then whoever finished their last answer earlier.
export function GET(req: NextRequest) {
  const date = req.nextUrl.searchParams.get('date') || dhakaDate();
  if (!isIsoDate(date)) return bad('Use a date like 2026-12-02.');
  const plays = [...db.gamePlays.values()]
    .filter((p) => p.date === date)
    .sort((a, b) => b.points - a.points || b.correct - a.correct || a.updatedAt - b.updatedAt);
  const rows: LeaderRow[] = plays.slice(0, TOP).map((p, i) => ({
    rank: i + 1,
    gp: maskNumber(p.gp),
    points: p.points,
    correct: p.correct,
    answered: p.answers.filter(Boolean).length,
  }));
  return NextResponse.json({ ok: true, date, players: plays.length, rows });
}
