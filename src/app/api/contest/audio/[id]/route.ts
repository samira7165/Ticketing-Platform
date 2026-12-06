import { databaseRoute } from '@/lib/mysql';
import { type NextRequest } from 'next/server';
import { audioForKey } from '@/lib/contest';
import { sendFile } from '@/lib/music/files';
import { limit } from '@/lib/rate-limit';

// GET ?k=<listen key> → the entry's audio. <audio> can't send an auth header, so the unguessable key is the pass:
// the owner gets it with their entries, everyone gets it for announced winners.
async function handleGET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const limited = limit(req, 'contest-audio', id, 120, 60_000);
  if (limited) return limited;
  const file = audioForKey(id, req.nextUrl.searchParams.get('k') ?? '');
  if (!file) return new Response('Not found', { status: 404 });
  return sendFile(req, 'contest', file, { 'Cache-Control': 'private, max-age=600', 'Content-Disposition': 'inline' });
}

export const GET = databaseRoute(handleGET, false);
