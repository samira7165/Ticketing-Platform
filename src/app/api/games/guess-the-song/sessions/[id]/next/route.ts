import { databaseRoute } from '@/lib/mysql';
import { nextQuestion, ownSession } from '@/lib/games/guess/engine';
import { handle } from '@/lib/games/http';
import { requirePlayer } from '@/lib/player-auth';
import { limit } from '@/lib/rate-limit';

// POST (player token) → { done:false, question, preloadUrl, score } or { done:true, score }.
// Closes the current question as unanswered first if its time ran out.
async function handlePOST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const who = requirePlayer(req);
  if ('error' in who) return who.error;
  const limited = limit(req, 'guess-play', who.player.gp, 120, 60_000);
  if (limited) return limited;
  const { id } = await params;
  return handle(() => nextQuestion(ownSession(who.player, id)));
}

export const POST = databaseRoute(handlePOST, true);
