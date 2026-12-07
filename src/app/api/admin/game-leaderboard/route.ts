import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { dhakaDate, isIsoDate } from '@/lib/game';
import { allTimeBoard, dayBoard } from '@/lib/leaderboard';
import { databaseRoute } from '@/lib/mysql';

export const dynamic = 'force-dynamic';

// GET ?scope=day&date=YYYY-MM-DD | ?scope=all → every player with full GP number and name (for contacting winners).
// Add &format=csv to download it.
function handleGET(req: NextRequest) {
  const denied = requireAdmin(req, 'games');
  if (denied) return denied;
  const sp = req.nextUrl.searchParams;
  const scope = sp.get('scope') === 'all' ? 'all' : 'day';
  const asked = sp.get('date');
  const date = isIsoDate(asked) ? asked : dhakaDate();
  const rows = scope === 'all' ? allTimeBoard() : dayBoard(date);

  if (sp.get('format') !== 'csv') return NextResponse.json({ ok: true, scope, date: scope === 'all' ? null : date, rows });

  // Quote every cell and neutralise leading = + - @ so spreadsheets don't run formulas (same as passes.csv).
  const cell = (v: string | number) => {
    let s = String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const lines = [
    ['Rank', 'Name', 'GP no.', 'Points', 'Correct', 'Answered', 'Days played', 'Current streak', 'Last played'].map(cell).join(','),
    ...rows.map((r) => [r.rank, r.name, r.gp, r.points, r.correct, r.answered, r.days, r.streak, new Date(r.lastPlayed).toISOString()].map(cell).join(',')),
  ];
  return new Response('﻿' + lines.join('\r\n'), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="game-leaderboard-${scope === 'all' ? 'all-time' : date}.csv"`,
    },
  });
}

export const GET = databaseRoute(handleGET, false);
