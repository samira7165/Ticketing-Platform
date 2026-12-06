import { databaseRoute } from '@/lib/mysql';
import { clipFor } from '@/lib/games/guess/engine';
import { sendFile } from '@/lib/music/files';
import { limit } from '@/lib/rate-limit';

// GET → the gameplay clip for an open (or next, for preloading) question in a running game.
// The URL holds only random session/question ids and the file is metadata-free, so it says nothing about the song.
// <audio> can't send an auth header, so the unguessable ids are the key; full songs are never served here.
async function handleGET(req: Request, { params }: { params: Promise<{ sessionId: string; questionId: string }> }) {
  const { sessionId, questionId } = await params;
  const limited = limit(req, 'guess-audio', sessionId, 60, 60_000);
  if (limited) return limited;
  const file = clipFor(sessionId, questionId);
  if (!file) return new Response('Not found', { status: 404 });
  return sendFile(req, 'clips', file, { 'Cache-Control': 'private, max-age=600', 'Content-Disposition': 'inline; filename="clip.mp3"' });
}

// The first audio fetch records when the clip was preloaded for scoring.
export const GET = databaseRoute(handleGET, true);
