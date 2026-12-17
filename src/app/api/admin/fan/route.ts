import { type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { listPosters, listTemplates, templateImageUrl } from '@/lib/fan-media';
import { handle } from '@/lib/games/http';
import { databaseRoute } from '@/lib/mysql';

const PAGE = 48;

// GET ?offset=0 → every template (switched on or off) and one page of fan posters, newest first.
function handleGET(req: NextRequest) {
  const denied = requireAdmin(req, 'content');
  if (denied) return denied;
  return handle(() => {
    const offset = Math.max(0, Math.floor(Number(req.nextUrl.searchParams.get('offset')) || 0));
    const { total, posters } = listPosters(offset, PAGE);
    return {
      templates: listTemplates(undefined, true).map((t) => ({ ...t, imageUrl: templateImageUrl(t) })),
      total,
      pageSize: PAGE,
      posters: posters.map((p) => ({ id: p.id, gp: p.gp, template: p.template, createdAt: p.createdAt, imageUrl: `/api/admin/fan/posters/${p.id}` })),
    };
  });
}

export const GET = databaseRoute(handleGET, false);
