import { databaseRoute } from '@/lib/mysql';
import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { adminDays, db } from '@/lib/store';

export const dynamic = 'force-dynamic';

// Everything the dashboard needs: day settings/status and every verified pass (newest first).
function handleGET(req: NextRequest) {
  const denied = requireAdmin(req, 'operations');
  if (denied) return denied;
  const passes = [...db.passes.values()].sort((a, b) => b.createdAt - a.createdAt);
  return NextResponse.json({ ok: true, days: adminDays(), passes });
}

export const GET = databaseRoute(handleGET, false);
