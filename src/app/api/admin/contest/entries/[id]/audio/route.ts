import { databaseRoute } from '@/lib/mysql';
import { type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { adminAudio } from '@/lib/contest';
import { sendFile } from '@/lib/music/files';

// GET → the entry's audio for listening in the dashboard (?download=1 to save it).
async function handleGET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = requireAdmin(req, 'contest');
  if (denied) return denied;
  const { id } = await params;
  const file = adminAudio(id);
  if (!file) return new Response('Not found', { status: 404 });
  const download = req.nextUrl.searchParams.get('download') === '1';
  return sendFile(req, 'contest', file, {
    'Cache-Control': 'private, max-age=600',
    'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="contest-${id}.${file.split('.').pop()}"`,
  });
}

export const GET = databaseRoute(handleGET, false);
