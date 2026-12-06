import { databaseRoute } from '@/lib/mysql';
import { answerQuestion, ownSession } from '@/lib/games/guess/engine';
import { handle, readJson } from '@/lib/games/http';
import { requirePlayer } from '@/lib/player-auth';
import { limit } from '@/lib/rate-limit';

// POST { questionId, optionId | null, clientElapsedMs } (player token)
// → { correct, correctOptionId, correctTitle, artist, points, score, done }.
// Scored on the server. Re-sending the same question returns the stored result, never a second score.
async function handlePOST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const who = requirePlayer(req);
  if ('error' in who) return who.error;
  const limited = limit(req, 'guess-play', who.player.gp, 120, 60_000);
  if (limited) return limited;
  const { id } = await params;
  const body = await readJson(req);
  return handle(() => answerQuestion(ownSession(who.player, id), body.questionId, body.optionId, body.clientElapsedMs));
}

export const POST = databaseRoute(handlePOST, true);
