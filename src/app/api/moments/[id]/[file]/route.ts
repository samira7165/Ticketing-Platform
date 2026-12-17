import { type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { getMoment } from '@/lib/moments';
import { sendFile } from '@/lib/music/files';
import { databaseRoute } from '@/lib/mysql';

// GET /api/moments/<id>/media|thumb (?download=1 to save it) → the stickered photo/video or its thumbnail.
// Approved moments are public; others are only shown to admins (for review).
async function handleGET(req: NextRequest, { params }: { params: Promise<{ id: string; file: string }> }) {
  const { id, file } = await params;
  const m = getMoment(id);
  if (!m || (file !== 'media' && file !== 'thumb')) return new Response('Not found', { status: 404 });
  const name = file === 'media' ? m.media : m.thumb;
  const approved = m.status === 'approved';
  if (!name || (!approved && requireAdmin(req, 'content'))) return new Response('Not found', { status: 404 });
  const ext = name.split('.').pop();
  return sendFile(req, 'moments', name, {
    'Cache-Control': approved ? 'public, max-age=3600' : 'private, no-store',
    ...(req.nextUrl.searchParams.get('download') ? { 'Content-Disposition': `attachment; filename="cholo-bangladesh-moment-${m.year}.${ext}"` } : {}),
  });
}

export const GET = databaseRoute(handleGET, false);
