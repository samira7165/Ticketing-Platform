import { type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { handle, readJson } from '@/lib/games/http';
import { deleteMoment, setStatus } from '@/lib/moments';
import { databaseRoute } from '@/lib/mysql';

type Ctx = { params: Promise<{ id: string }> };

// PATCH { status: 'approved' | 'hidden' } → publish or hide a moment. DELETE → removes it and its files.
async function handlePATCH(req: NextRequest, { params }: Ctx) {
  const denied = requireAdmin(req, 'content');
  if (denied) return denied;
  const { id } = await params;
  const body = await readJson(req);
  return handle(() => {
    setStatus(id, body.status);
    return {};
  });
}

async function handleDELETE(req: NextRequest, { params }: Ctx) {
  const denied = requireAdmin(req, 'content');
  if (denied) return denied;
  const { id } = await params;
  return handle(() => {
    deleteMoment(id);
    return {};
  });
}

export const PATCH = databaseRoute(handlePATCH, true);
export const DELETE = databaseRoute(handleDELETE, true);
