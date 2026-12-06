import { databaseRoute } from '@/lib/mysql';
import { ownSession, voidQuestion } from '@/lib/games/guess/engine';
import { handle, readJson } from '@/lib/games/http';
import { requirePlayer } from '@/lib/player-auth';
import { limit } from '@/lib/rate-limit';

// POST { questionId, reason } (player token) → the clip failed to load; the question is dropped without penalty
// and a reserve question takes its place (at most 2 per game).
async function handlePOST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const who = requirePlayer(req);
  if ('error' in who) return who.error;
  const limited = limit(req, 'guess-play', who.player.gp, 120, 60_000);
  if (limited) return limited;
  const { id } = await params;
  const body = await readJson(req);
  return handle(() => voidQuestion(ownSession(who.player, id), body.questionId, body.reason));
}

export const POST = databaseRoute(handlePOST, true);
