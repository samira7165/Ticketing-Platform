import { databaseRoute } from '@/lib/mysql';
import { getConfig } from '@/lib/games/guess/engine';
import { sendFile } from '@/lib/music/files';

// GET → the game's thumbnail uploaded in Admin → Games (404 means the page shows its built-in illustration).
function handleGET(req: Request) {
  const file = getConfig().thumbnail;
  if (!file) return new Response('Not found', { status: 404 });
  return sendFile(req, 'games', file, { 'Cache-Control': 'public, max-age=3600' });
}

export const GET = databaseRoute(handleGET, false);
