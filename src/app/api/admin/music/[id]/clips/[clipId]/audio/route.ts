import { databaseRoute } from '@/lib/mysql';
import { type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { clipPreviewFile } from '@/lib/music/library';
import { sendFile } from '@/lib/music/files';

// GET → the generated clip at its own length, for the admin to preview before approving.
async function handleGET(req: NextRequest, { params }: { params: Promise<{ id: string; clipId: string }> }) {
  const denied = requireAdmin(req, 'games');
  if (denied) return denied;
  const { id, clipId } = await params;
  const file = clipPreviewFile(id, clipId);
  if (!file) return new Response('Not found', { status: 404 });
  return sendFile(req, 'clips', file, { 'Cache-Control': 'private, no-store' });
}

export const GET = databaseRoute(handleGET, false);
