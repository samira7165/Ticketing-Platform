import { databaseRoute } from '@/lib/mysql';
import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { getContent, resetContent, saveContent, type Content } from '@/lib/content';
import { dhakaDate } from '@/lib/game';
import { dayStatus, playableRounds, restartDay } from '@/lib/game-server';

export const dynamic = 'force-dynamic';

const withGame = (content: Content) => ({ ok: true, content, gameRounds: playableRounds(content.songs, dhakaDate()), today: dayStatus(dhakaDate()) });

// GET → { ok, content, gameRounds } (gameRounds: how many game rounds today's songs make, 0–5)
function handleGET(req: NextRequest) {
  const denied = requireAdmin(req, 'content');
  if (denied) return denied;
  return NextResponse.json(withGame(getContent()));
}

// POST { event? , nights? , songs? } → replaces the sections sent. POST { reset: true } → back to event.ts.
// POST { restartToday: true } → rebuild today's game from the current songs (clears today's plays and their points).
// A full backup (all three sections) can be sent in one go to restore it.
async function handlePOST(req: NextRequest) {
  const denied = requireAdmin(req, 'content');
  if (denied) return denied;
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') return NextResponse.json({ ok: false, error: 'That file is not valid content JSON.' }, { status: 400 });
  try {
    if (body.reset === true) return NextResponse.json(withGame(resetContent()));
    // Put today's game on the current lyrics now. Today's plays and the points they earned are removed.
    if (body.restartToday === true) { restartDay(dhakaDate()); return NextResponse.json(withGame(getContent())); }
    const patch: Partial<Content> = {};
    if ('event' in body) patch.event = body.event;
    if ('nights' in body) patch.nights = body.nights;
    if ('songs' in body) patch.songs = body.songs;
    if (!Object.keys(patch).length) return NextResponse.json({ ok: false, error: 'Nothing to save.' }, { status: 400 });
    return NextResponse.json(withGame(saveContent(patch)));
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 400 });
  }
}

export const GET = databaseRoute(handleGET, false);
export const POST = databaseRoute(handlePOST, true);
