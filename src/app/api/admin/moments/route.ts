import { type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { handle, readJson } from '@/lib/games/http';
import { MomentError, isAutoPublish, listForAdmin, setAutoPublish, type MomentStatus } from '@/lib/moments';
import { databaseRoute } from '@/lib/mysql';

const PAGE = 48;
const STATUSES = ['all', 'pending', 'approved', 'hidden', 'processing', 'failed'] as const;

// GET ?status=pending&offset=0 → moments for review (with the fan's number), counts per status and the publish setting.
function handleGET(req: NextRequest) {
  const denied = requireAdmin(req, 'content');
  if (denied) return denied;
  return handle(() => {
    const q = req.nextUrl.searchParams;
    const status = (STATUSES as readonly string[]).includes(q.get('status') ?? '') ? (q.get('status') as MomentStatus | 'all') : 'pending';
    const offset = Math.max(0, Math.floor(Number(q.get('offset')) || 0));
    const { counts, total, items } = listForAdmin(status, offset, PAGE);
    return {
      autoPublish: isAutoPublish(), counts, total, pageSize: PAGE,
      moments: items.map((m) => ({
        id: m.id, gp: m.gp, name: m.name, kind: m.kind, year: m.year, caption: m.caption, status: m.status, error: m.error, createdAt: m.createdAt,
        mediaUrl: m.media ? `/api/moments/${m.id}/media` : null, thumbUrl: m.thumb ? `/api/moments/${m.id}/thumb` : null,
      })),
    };
  });
}

// PATCH { autoPublish } → whether new moments go live without review.
async function handlePATCH(req: NextRequest) {
  const denied = requireAdmin(req, 'content');
  if (denied) return denied;
  const body = await readJson(req);
  return handle(() => {
    if (typeof body.autoPublish !== 'boolean') throw new MomentError('Nothing to change.');
    setAutoPublish(body.autoPublish);
    return {};
  });
}

export const GET = databaseRoute(handleGET, false);
export const PATCH = databaseRoute(handlePATCH, true);
