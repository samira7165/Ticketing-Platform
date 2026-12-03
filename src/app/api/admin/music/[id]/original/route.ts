import { type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { getSong } from '@/lib/music/library';
import { sendFile } from '@/lib/music/files';

// GET → the full uploaded song, for the admin player only. Never reachable from the game API.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const s = getSong((await params).id);
  if (!s) return new Response('Not found', { status: 404 });
  return sendFile(req, 'originals', s.original.file, { 'Cache-Control': 'private, no-store' });
}
