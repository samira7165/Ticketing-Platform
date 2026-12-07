import { databaseRoute } from '@/lib/mysql';
import { type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { csvResponse } from '@/lib/csv';
import { adminSessionRow, allSessions, invalidateSession } from '@/lib/games/guess/engine';
import { handle, readJson } from '@/lib/games/http';

export const dynamic = 'force-dynamic';

// GET ?date=&status=&q=&suspicious=1&format=csv → player participation, newest first (500 max on screen).
function handleGET(req: NextRequest) {
  const denied = requireAdmin(req, 'games');
  if (denied) return denied;
  const sp = req.nextUrl.searchParams;
  const q = (sp.get('q') ?? '').replace(/\s+/g, '').toLowerCase();
  const rows = [...allSessions()].reverse().map(adminSessionRow).filter((r) =>
    (!sp.get('date') || r.date === sp.get('date')) &&
    (!sp.get('status') || (sp.get('status') === 'invalid' ? !!r.invalid : r.status === sp.get('status'))) &&
    (!sp.get('suspicious') || r.suspicious) &&
    (!q || r.gp.includes(q) || r.name.toLowerCase().replace(/\s+/g, '').includes(q) || r.id.toLowerCase() === q));
  if (sp.get('format') === 'csv') {
    return csvResponse('guess-the-song-sessions.csv',
      ['Session', 'Date', 'Name', 'GP no.', 'Difficulty', 'Night', 'Status', 'Invalid', 'Score', 'Correct', 'Questions', 'Accuracy %', 'Avg response ms', 'Audio failures', 'Started', 'Finished'],
      rows.map((r) => [r.id, r.date, r.name, r.gp, r.difficulty, r.night ?? 'All', r.status, r.invalid?.reason ?? '', r.score, r.correct, r.questions, r.accuracy, r.avgResponseMs, r.voids, new Date(r.createdAt).toISOString(), r.finishedAt ? new Date(r.finishedAt).toISOString() : '']));
  }
  return handle(() => ({ total: rows.length, sessions: rows.slice(0, 500) }));
}

// POST { id, invalid: true, reason } → removes the game from every leaderboard. { id, invalid: false } restores it.
async function handlePOST(req: NextRequest) {
  const denied = requireAdmin(req, 'games');
  if (denied) return denied;
  const body = await readJson(req);
  return handle(() => ({ session: adminSessionRow(invalidateSession(String(body.id ?? ''), String(body.reason ?? ''), body.invalid === false)) }));
}

export const GET = databaseRoute(handleGET, false);
export const POST = databaseRoute(handlePOST, true);
