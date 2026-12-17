import { NextResponse } from 'next/server';
import { ClipError, loadJob, refreshJob } from '@/lib/going-clip';
import { withDatabase } from '@/lib/mysql';
import { requirePlayer } from '@/lib/player-auth';
import { limit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

// GET (signed-in owner) → { status: 'processing' | 'ready' | 'failed', gifUrl?, mp4Url? }. The page polls this.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await withDatabase(() => requirePlayer(req), false);
  if ('error' in auth) return auth.error;
  const limited = limit(req, 'going-clip-poll', id, 60, 60_000);
  if (limited) return limited;
  let job = loadJob(id);
  if (!job || job.gp !== auth.player.gp) return NextResponse.json({ ok: false, error: 'Clip not found.' }, { status: 404 });
  try {
    job = await refreshJob(job);
  } catch (e) {
    if (!(e instanceof ClipError)) console.error('[going-clip] refresh failed:', e);
    // A hiccup talking to the provider: keep polling rather than failing the clip.
  }
  if (job.status === 'failed') return NextResponse.json({ ok: true, status: 'failed', error: job.error });
  if (job.status !== 'ready') return NextResponse.json({ ok: true, status: 'processing' });
  return NextResponse.json({
    ok: true, status: 'ready',
    mp4Url: `/api/going-clip/${id}/file?format=mp4`,
    gifUrl: job.gif ? `/api/going-clip/${id}/file?format=gif` : null,
  });
}
