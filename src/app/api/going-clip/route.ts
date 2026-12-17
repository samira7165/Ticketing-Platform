import { NextResponse } from 'next/server';
import { readBody } from '@/lib/body';
import { ClipError, checkPhoto, clipStyles, clipsConfigured, resolveStyle, startClip } from '@/lib/going-clip';
import { withDatabase } from '@/lib/mysql';
import { requirePlayer } from '@/lib/player-auth';
import { allow, limit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const fail = (error: string, status: number) => NextResponse.json({ ok: false, error }, { status });

// GET → { enabled, styles } so the page can show the picker (or a "coming soon" note).
// styles: the team's uploaded templates (with image) first, then the built-in vibes.
export async function GET() {
  const styles = await withDatabase(() => clipStyles());
  return NextResponse.json({ ok: true, enabled: clipsConfigured(), styles });
}

// POST { style, photo, consent } (signed-in player) → { id }. photo is a JPEG/PNG/WebP data URL of the fan, under ~1 MB.
// Each clip costs money, so it's limited per person and for the whole site per day.
export async function POST(req: Request) {
  const body = await readBody(req);
  const { auth, style } = await withDatabase(() => {
    const auth = requirePlayer(req);
    return { auth, style: 'error' in auth ? null : resolveStyle(body.style) };
  });
  if ('error' in auth) return auth.error;
  if (!style) return fail('Pick a template.', 400);
  if (body.consent !== true) return fail('Confirm the photo is of you.', 400);
  let photo: string;
  try { photo = checkPhoto(body.photo); } catch (e) { return fail((e as Error).message, 400); }
  const gp = auth.player.gp;
  const limited = limit(req, 'going-clip-burst', gp, 3, 10 * 60_000);
  if (limited) return limited;
  if (!allow(`going-clip-day:${gp}`, Number(process.env.AI_VIDEO_PER_PLAYER_DAILY) || 5, 86_400_000)) return fail('You have made plenty of clips today. Try again tomorrow!', 429);
  if (!allow('going-clip-site-day', Number(process.env.AI_VIDEO_SITE_DAILY) || 300, 86_400_000)) return fail('The clip maker is very busy today. Try again tomorrow!', 429);
  try {
    const job = await startClip(gp, style, photo);
    return NextResponse.json({ ok: true, id: job.id });
  } catch (e) {
    if (e instanceof ClipError) return fail(e.message, e.status);
    console.error('[going-clip] start failed:', e);
    return fail('Something went wrong. Try again.', 500);
  }
}
