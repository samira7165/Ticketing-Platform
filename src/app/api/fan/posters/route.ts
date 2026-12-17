import { addPoster, readImage } from '@/lib/fan-media';
import { handle } from '@/lib/games/http';
import { databaseRoute } from '@/lib/mysql';
import { playerFromToken } from '@/lib/player-auth';
import { clientIp, limit } from '@/lib/rate-limit';

// POST multipart: file (the finished poster, JPG/PNG up to 5 MB), template (its name) → saved for Admin → Fan media.
// The poster page sends this when a fan downloads or shares; it says so next to those buttons.
// Signing in is optional: a signed-in fan's GP number is kept with the poster.
async function handlePOST(req: Request) {
  const auth = req.headers.get('authorization') || '';
  const player = playerFromToken(auth.startsWith('Bearer ') ? auth.slice(7) : null);
  const limited = limit(req, 'fan-poster', player?.gp ?? clientIp(req), 12, 10 * 60_000);
  if (limited) return limited;
  return handle(async () => {
    const form = await req.formData().catch(() => null);
    const { buf, ext } = await readImage(form?.get('file') ?? null, 5 * 1024 * 1024);
    addPoster({ buf, ext, gp: player?.gp ?? null, template: form?.get('template') });
    return {};
  });
}

export const POST = databaseRoute(handlePOST, true);
