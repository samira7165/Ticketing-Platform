import { databaseRoute } from '@/lib/mysql';
import { exitSession, ownSession } from '@/lib/games/guess/engine';
import { handle } from '@/lib/games/http';
import { requirePlayer } from '@/lib/player-auth';

// POST (player token) → ends an unfinished game (it counts as abandoned and as one of today's attempts).
async function handlePOST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const who = requirePlayer(req);
  if ('error' in who) return who.error;
  const { id } = await params;
  return handle(() => { exitSession(ownSession(who.player, id)); return {}; });
}

export const POST = databaseRoute(handlePOST, true);
