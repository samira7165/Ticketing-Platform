import { databaseRoute } from '@/lib/mysql';
import { readBody } from '@/lib/body';
import { NextResponse } from 'next/server';
import { randomBytes } from 'node:crypto';
import { DAYS, lineupBands, lineupNames } from '@/lib/event';
import { getContent } from '@/lib/content';
import { db, saveDb, type BandRequest, type Pass } from '@/lib/store';
import { bad, cleanText } from '@/lib/requests';
import { limit } from '@/lib/rate-limit';
import { isGpNumber, normaliseBdNumber } from '@/lib/validate';

export const dynamic = 'force-dynamic';

// Immersive mode (/experience): request one of a band's songs.
// POST { gp, bandId, song, passId? } → { ok: true, requestId }
// Needs a pass for that GP number. When passId is sent (the site always sends the one it saved at registration)
// it must belong to that pass, so knowing someone's number alone isn't enough. One request per band per GP number.
async function handlePOST(req: Request) {
  const body = await readBody(req);
  const gp = normaliseBdNumber(String(body.gp ?? ''));
  if (!isGpNumber(gp)) return bad('Enter an 11-digit Grameenphone number starting 017 or 013.');

  const limited = limit(req, 'song-request', gp, 20, 10 * 60_000);
  if (limited) return limited;

  // The bands are the current line-up (Admin → Content), as /experience shows them.
  const band = lineupBands(lineupNames(getContent().nights[0])).find((b) => b.id === String(body.bandId ?? ''));
  if (!band) return bad('Something went wrong. Reload the page and try again.');
  const song = cleanText(body.song, 80);
  if (!band.songs.includes(song)) return bad('Pick one of the songs in the list.');

  let pass: Pass | null = null;
  for (const d of DAYS) pass ??= db.passes.get(`${gp}:${d.id}`) ?? null;
  const passId = body.passId == null ? null : String(body.passId);
  if (!pass || (passId !== null && pass.id !== passId)) {
    return bad(`We couldn't find your concert pass. Register first, then request songs.`, 403);
  }

  const key = `${gp}:${band.id}`;
  if (db.bandRequests.has(key)) return bad(`You've already requested a song from ${band.name}. Pick another band.`, 409);

  const request: BandRequest = {
    id: randomBytes(6).toString('hex'),
    gp,
    passId: pass.id,
    night: pass.day,
    bandId: band.id,
    song,
    createdAt: Date.now(),
  };
  db.bandRequests.set(key, request);
  saveDb();
  return NextResponse.json({ ok: true, requestId: request.id });
}

export const POST = databaseRoute(handlePOST, true);
