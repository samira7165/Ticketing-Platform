import { databaseRoute } from '@/lib/mysql';
import { withdrawEntry } from '@/lib/contest';
import { handle } from '@/lib/games/http';
import { requirePlayer } from '@/lib/player-auth';

// DELETE (player token) → withdraws the player's own entry while the contest is open and it isn't being judged yet.
async function handleDELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const who = requirePlayer(req);
  if ('error' in who) return who.error;
  const { id } = await params;
  return handle(() => { withdrawEntry(who.player, id); return {}; });
}

export const DELETE = databaseRoute(handleDELETE, true);
