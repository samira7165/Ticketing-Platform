import { databaseRoute } from '@/lib/mysql';
import { type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { handle } from '@/lib/games/http';
import { getSong, removeArtwork, setArtwork, toAdmin } from '@/lib/music/library';
import { sendFile } from '@/lib/music/files';

type Ctx = { params: Promise<{ id: string }> };

async function handleGET(req: NextRequest, { params }: Ctx) {
  const denied = requireAdmin(req, 'games');
  if (denied) return denied;
  const s = getSong((await params).id);
  if (!s?.artwork) return new Response('Not found', { status: 404 });
  return sendFile(req, 'art', s.artwork, { 'Cache-Control': 'private, max-age=3600' });
}

// POST multipart: file (JPG/PNG/WebP, max 5 MB)
async function handlePOST(req: NextRequest, { params }: Ctx) {
  const denied = requireAdmin(req, 'games');
  if (denied) return denied;
  const { id } = await params;
  return handle(async () => {
    const form = await req.formData().catch(() => null);
    return { song: toAdmin(await setArtwork(id, (form?.get('file') as File | null) ?? null)) };
  });
}

async function handleDELETE(req: NextRequest, { params }: Ctx) {
  const denied = requireAdmin(req, 'games');
  if (denied) return denied;
  const { id } = await params;
  return handle(() => ({ song: toAdmin(removeArtwork(id)) }));
}

export const GET = databaseRoute(handleGET, false);
export const POST = databaseRoute(handlePOST, true);
export const DELETE = databaseRoute(handleDELETE, true);
