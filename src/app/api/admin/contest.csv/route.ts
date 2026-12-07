import { databaseRoute } from '@/lib/mysql';
import { type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { adminEntries } from '@/lib/contest';
import { csvResponse } from '@/lib/csv';

export const dynamic = 'force-dynamic';

// GET → every contest entry as CSV (for judging sheets and contacting winners).
function handleGET(req: NextRequest) {
  const denied = requireAdmin(req, 'contest');
  if (denied) return denied;
  const at = (t: number) => new Date(t + 6 * 3600_000).toISOString().replace('T', ' ').slice(0, 16);
  return csvResponse('music-contest-entries.csv',
    ['Entry ID', 'Status', 'Title', 'Name', 'GP number', 'Suno link', 'Story', 'Admin note', 'Submitted (Dhaka)', 'Size (bytes)'],
    adminEntries().map((e) => [e.id, e.status, e.title, e.name, e.gp, e.sunoUrl, e.story, e.adminNote, at(e.createdAt), e.size]));
}

export const GET = databaseRoute(handleGET, false);
