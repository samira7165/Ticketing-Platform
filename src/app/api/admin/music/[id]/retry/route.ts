import { type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { handle } from '@/lib/games/http';
import { retryProcessing, toAdmin } from '@/lib/music/library';

// POST → runs FFmpeg analysis again (after a failure, or once FFmpeg has been installed).
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const { id } = await params;
  return handle(() => ({ song: toAdmin(retryProcessing(id)) }));
}
