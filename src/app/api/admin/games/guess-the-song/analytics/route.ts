import { databaseRoute } from '@/lib/mysql';
import { type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { csvResponse } from '@/lib/csv';
import { analytics } from '@/lib/games/guess/engine';
import { handle } from '@/lib/games/http';
import { dhakaDay } from '@/lib/games/guess/logic';
import { isIsoDate } from '@/lib/game';

export const dynamic = 'force-dynamic';

// GET ?from=YYYY-MM-DD&to=YYYY-MM-DD&night=all|1|2|3 → metrics, daily trend and per-song answer rates.
// &format=csv&section=daily|songs downloads that table.
function handleGET(req: NextRequest) {
  const denied = requireAdmin(req, 'games');
  if (denied) return denied;
  const sp = req.nextUrl.searchParams;
  const today = dhakaDay(Date.now());
  const to = isIsoDate(sp.get('to')) ? sp.get('to')! : today;
  const from = isIsoDate(sp.get('from')) ? sp.get('from')! : dhakaDay(Date.now() - 29 * 86_400_000);
  const night = sp.get('night') && sp.get('night') !== 'all' ? Number(sp.get('night')) : 'all';
  const data = analytics(from, to, night);
  if (sp.get('format') === 'csv') {
    if (sp.get('section') === 'songs') {
      return csvResponse(`guess-the-song-songs-${from}-to-${to}.csv`, ['Song', 'Artist', 'Times played', 'Correct', 'Correct %'],
        [...data.songs].sort((a, b) => b.plays - a.plays).map((s) => [s.title, s.artist, s.plays, s.correct, s.correctRate]));
    }
    return csvResponse(`guess-the-song-daily-${from}-to-${to}.csv`, ['Date', 'Games', 'Completed', 'Players'],
      data.daily.map((d) => [d.date, d.sessions, d.completed, d.players]));
  }
  return handle(() => ({ from, to, night, ...data }));
}

export const GET = databaseRoute(handleGET, false);
