import { type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { deletePoster, getPoster } from '@/lib/fan-media';
import { handle } from '@/lib/games/http';
import { sendFile } from '@/lib/music/files';
import { databaseRoute } from '@/lib/mysql';

type Ctx = { params: Promise<{ id: string }> };

// GET (?download=1 to save it) → a fan's poster image. DELETE → removes it.
async function handleGET(req: NextRequest, { params }: Ctx) {
  const denied = requireAdmin(req, 'content');
  if (denied) return denied;
  const p = getPoster((await params).id);
  if (!p) return new Response('Not found', { status: 404 });
  const ext = p.image.split('.').pop();
  const when = new Date(p.createdAt).toISOString().slice(0, 10);
  return sendFile(req, 'fan', p.image, {
    'Cache-Control': 'private, max-age=86400',
    ...(req.nextUrl.searchParams.get('download') ? { 'Content-Disposition': `attachment; filename="fan-poster-${when}-${p.id}.${ext}"` } : {}),
  });
}

async function handleDELETE(req: NextRequest, { params }: Ctx) {
  const denied = requireAdmin(req, 'content');
  if (denied) return denied;
  const { id } = await params;
  return handle(() => {
    deletePoster(id);
    return {};
  });
}

export const GET = databaseRoute(handleGET, false);
export const DELETE = databaseRoute(handleDELETE, true);
