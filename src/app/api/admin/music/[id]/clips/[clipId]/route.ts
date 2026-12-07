import { databaseRoute } from '@/lib/mysql';
import { type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { handle, readJson } from '@/lib/games/http';
import { LibraryError, approveClip, deleteClip, regenerateClip, toAdmin } from '@/lib/music/library';

type Ctx = { params: Promise<{ id: string; clipId: string }> };

// PATCH { action: 'approve' | 'unapprove' | 'regenerate', startSec?, lengthSec? }
async function handlePATCH(req: NextRequest, { params }: Ctx) {
  const denied = requireAdmin(req, 'games');
  if (denied) return denied;
  const { id, clipId } = await params;
  const body = await readJson(req);
  return handle(() => {
    if (body.action === 'approve' || body.action === 'unapprove') return { song: toAdmin(approveClip(id, clipId, body.action === 'approve')) };
    if (body.action === 'regenerate') {
      const start = body.startSec === undefined ? undefined : Number(body.startSec);
      const len = body.lengthSec === undefined ? undefined : Number(body.lengthSec);
      return { song: toAdmin(regenerateClip(id, clipId, start, len)) };
    }
    throw new LibraryError('Unknown action.');
  });
}

async function handleDELETE(req: NextRequest, { params }: Ctx) {
  const denied = requireAdmin(req, 'games');
  if (denied) return denied;
  const { id, clipId } = await params;
  return handle(() => ({ song: toAdmin(deleteClip(id, clipId)) }));
}

export const PATCH = databaseRoute(handlePATCH, true);
export const DELETE = databaseRoute(handleDELETE, true);
