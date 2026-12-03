import { ownSession, sessionResult } from '@/lib/games/guess/engine';
import { handle } from '@/lib/games/http';
import { requirePlayer } from '@/lib/player-auth';

export const dynamic = 'force-dynamic';

// GET (player token) → the finished game's summary, personal best, leaderboard position and answer review.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const who = requirePlayer(req);
  if ('error' in who) return who.error;
  const { id } = await params;
  return handle(() => sessionResult(ownSession(who.player, id)));
}
