import { databaseRoute } from '@/lib/mysql';
import { submitEntry } from '@/lib/contest';
import { handle } from '@/lib/games/http';
import { requirePlayer } from '@/lib/player-auth';
import { limit } from '@/lib/rate-limit';

// POST multipart (player token): file, title, sunoUrl?, story?, agree=true → { entry }.
// The song is saved under data/music/contest and shows up in Admin → Music contest.
async function handlePOST(req: Request) {
  const who = requirePlayer(req);
  if ('error' in who) return who.error;
  const limited = limit(req, 'contest-upload', who.player.gp, 15, 10 * 60_000);
  if (limited) return limited;
  return handle(async () => {
    const form = await req.formData().catch(() => null);
    if (!form) return Response.json({ ok: false, error: 'Choose your song file and try again.' }, { status: 400 });
    const fields = Object.fromEntries([...form.entries()].filter(([k, v]) => k !== 'file' && typeof v === 'string'));
    const file = form.get('file');
    return { entry: await submitEntry(who.player, file instanceof File ? file : null, fields) };
  });
}

export const POST = databaseRoute(handlePOST, true);
