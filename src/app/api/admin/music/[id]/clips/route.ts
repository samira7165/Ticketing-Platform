import { databaseRoute } from '@/lib/mysql';
import { type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { handle, readJson } from '@/lib/games/http';
import { addClip, toAdmin } from '@/lib/music/library';

// POST { startSec, lengthSec } → adds a clip (generated in the background, then waits for approval).
async function handlePOST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = requireAdmin(req, 'games');
  if (denied) return denied;
  const { id } = await params;
  const body = await readJson(req);
  return handle(() => ({ song: toAdmin(addClip(id, Number(body.startSec), Number(body.lengthSec ?? 5))) }));
}

export const POST = databaseRoute(handlePOST, true);
