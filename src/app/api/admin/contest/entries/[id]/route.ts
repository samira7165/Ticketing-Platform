import { databaseRoute } from '@/lib/mysql';
import { type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { adminDeleteEntry, adminUpdateEntry } from '@/lib/contest';
import { handle, readJson } from '@/lib/games/http';

type Ctx = { params: Promise<{ id: string }> };

// PATCH { status?: 'submitted' | 'shortlisted' | 'winner' | 'rejected', adminNote? }
async function handlePATCH(req: NextRequest, { params }: Ctx) {
  const denied = requireAdmin(req, 'contest');
  if (denied) return denied;
  const { id } = await params;
  const body = await readJson(req);
  return handle(() => { adminUpdateEntry(id, body); return {}; });
}

// DELETE → removes the entry and its audio file (e.g. offensive or copied content).
async function handleDELETE(req: NextRequest, { params }: Ctx) {
  const denied = requireAdmin(req, 'contest');
  if (denied) return denied;
  const { id } = await params;
  return handle(() => { adminDeleteEntry(id); return {}; });
}

export const PATCH = databaseRoute(handlePATCH, true);
export const DELETE = databaseRoute(handleDELETE, true);
