import { databaseRoute } from '@/lib/mysql';
import { NextResponse, type NextRequest } from 'next/server';
import { DAYS } from '@/lib/event';
import { getConfig, leaderboard, type BoardKind } from '@/lib/games/guess/engine';
import { DIFFICULTIES, dhakaDay, type Difficulty } from '@/lib/games/guess/logic';
import { playerFromToken } from '@/lib/player-auth';
import { isIsoDate } from '@/lib/game';
import { limit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const TOP = 50;

// GET ?board=overall|daily|concert &difficulty=medium &date=YYYY-MM-DD (daily) &night=1 (concert)
// → top 50, best game per player (scores never add up), masked numbers. With a player token, `me` is that player's row.
function handleGET(req: NextRequest) {
  const limited = limit(req, 'guess-board', 'public', 120, 60_000);
  if (limited) return limited;
  const cfg = getConfig();
  if (!cfg.leaderboardEnabled) return NextResponse.json({ ok: false, error: 'The leaderboard is switched off right now.' }, { status: 404 });
  const sp = req.nextUrl.searchParams;
  const kind = (['overall', 'daily', 'concert'] as const).includes(sp.get('board') as BoardKind) ? (sp.get('board') as BoardKind) : 'overall';
  const difficulty = (DIFFICULTIES as string[]).includes(sp.get('difficulty') ?? '') ? (sp.get('difficulty') as Difficulty) : cfg.defaultDifficulty;
  const date = isIsoDate(sp.get('date')) ? sp.get('date')! : dhakaDay(Date.now());
  const night = Number(sp.get('night')) || DAYS[0].id;
  const rows = leaderboard(kind, difficulty, { date, night });

  const auth = req.headers.get('authorization') || '';
  const player = playerFromToken(auth.startsWith('Bearer ') ? auth.slice(7) : null);
  const strip = ({ fullGp, ...r }: (typeof rows)[number]) => ({ ...r, you: !!player && fullGp === player.gp });
  const mine = player ? rows.find((r) => r.fullGp === player.gp) : undefined;

  return NextResponse.json(
    { ok: true, board: kind, difficulty, date: kind === 'daily' ? date : null, night: kind === 'concert' ? night : null, players: rows.length, rows: rows.slice(0, TOP).map(strip), me: mine ? strip(mine) : null },
    { headers: { 'Cache-Control': player ? 'private, no-store' : 'public, max-age=15' } },
  );
}

export const GET = databaseRoute(handleGET, false);
