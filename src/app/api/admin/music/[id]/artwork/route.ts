import { type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { handle } from '@/lib/games/http';
import { getSong, removeArtwork, setArtwork, toAdmin } from '@/lib/music/library';
import { sendFile } from '@/lib/music/files';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: Ctx) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const s = getSong((await params).id);
  if (!s?.artwork) return new Response('Not found', { status: 404 });
  return sendFile(req, 'art', s.artwork, { 'Cache-Control': 'private, max-age=3600' });
}

// POST multipart: file (JPG/PNG/WebP, max 5 MB)
export async function POST(req: NextRequest, { params }: Ctx) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const { id } = await params;
  return handle(async () => {
    const form = await req.formData().catch(() => null);
    return { song: toAdmin(await setArtwork(id, (form?.get('file') as File | null) ?? null)) };
  });
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const { id } = await params;
  return handle(() => ({ song: toAdmin(removeArtwork(id)) }));
}
