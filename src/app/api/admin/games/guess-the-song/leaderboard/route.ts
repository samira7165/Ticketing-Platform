import { databaseRoute } from '@/lib/mysql';
import { type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { csvResponse } from '@/lib/csv';
import { DAYS } from '@/lib/event';
import { getConfig, leaderboard, type BoardKind } from '@/lib/games/guess/engine';
import { handle } from '@/lib/games/http';
import { DIFFICULTIES, dhakaDay, type Difficulty } from '@/lib/games/guess/logic';
import { getPlayer } from '@/lib/player-auth';
import { isIsoDate } from '@/lib/game';

export const dynamic = 'force-dynamic';

// GET ?board=&difficulty=&date=&night=&format=csv → every ranked player with full number and name (for prizes).
function handleGET(req: NextRequest) {
  const denied = requireAdmin(req, 'games');
  if (denied) return denied;
  const sp = req.nextUrl.searchParams;
  const kind = (['overall', 'daily', 'concert'] as const).includes(sp.get('board') as BoardKind) ? (sp.get('board') as BoardKind) : 'overall';
  const difficulty = (DIFFICULTIES as string[]).includes(sp.get('difficulty') ?? '') ? (sp.get('difficulty') as Difficulty) : getConfig().defaultDifficulty;
  const date = isIsoDate(sp.get('date')) ? sp.get('date')! : dhakaDay(Date.now());
  const night = Number(sp.get('night')) || DAYS[0].id;
  const rows = leaderboard(kind, difficulty, { date, night }).map((r) => ({ ...r, fullName: getPlayer(r.fullGp)?.name ?? '' }));
  if (sp.get('format') === 'csv') {
    const label = kind === 'daily' ? date : kind === 'concert' ? `night-${night}` : 'overall';
    return csvResponse(`guess-the-song-${label}-${difficulty}.csv`,
      ['Rank', 'Name', 'GP no.', 'Best score', 'Accuracy %', 'Avg response ms', 'Games played'],
      rows.map((r) => [r.rank, r.fullName, r.fullGp, r.score, r.accuracy, r.avgResponseMs, r.games]));
  }
  return handle(() => ({ rows }));
}

export const GET = databaseRoute(handleGET, false);
