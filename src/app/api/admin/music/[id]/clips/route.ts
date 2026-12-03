import { type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { handle, readJson } from '@/lib/games/http';
import { addClip, toAdmin } from '@/lib/music/library';

// POST { startSec, lengthSec } → adds a clip (generated in the background, then waits for approval).
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const { id } = await params;
  const body = await readJson(req);
  return handle(() => ({ song: toAdmin(addClip(id, Number(body.startSec), Number(body.lengthSec ?? 5))) }));
}
