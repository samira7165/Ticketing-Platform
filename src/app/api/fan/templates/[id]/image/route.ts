import { type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { getTemplate } from '@/lib/fan-media';
import { sendFile } from '@/lib/music/files';
import { databaseRoute } from '@/lib/mysql';

// GET → a template image. Switched-off templates are only shown to admins (for the preview in Admin → Fan media).
async function handleGET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const t = getTemplate((await params).id);
  if (!t || (!t.enabled && requireAdmin(req, 'content'))) return new Response('Not found', { status: 404 });
  // The URL carries ?v=<createdAt>, so the image never changes under it.
  return sendFile(req, 'fan', t.image, { 'Cache-Control': t.enabled ? 'public, max-age=86400' : 'private, no-store' });
}

export const GET = databaseRoute(handleGET, false);
