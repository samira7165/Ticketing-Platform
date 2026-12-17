import { databaseRoute } from '@/lib/mysql';
import { readBody } from '@/lib/body';
import { NextResponse, type NextRequest } from 'next/server';
import { randomBytes } from 'node:crypto';
import { db, publicRequest, requestBoard, saveDb, songKey, type SongRequest } from '@/lib/store';
import { BOARD_SIZE, MAX_PER_NIGHT, MAX_SUGGESTIONS, bad, cleanText, firstName, parseNight, passFrom, votedBy } from '@/lib/requests';

export const dynamic = 'force-dynamic';

// GET ?night=1 → the public board for that night, most-voted first.
function handleGET(req: NextRequest) {
  const night = parseNight(req.nextUrl.searchParams.get('night'));
  if (!night) return bad('Something went wrong. Reload the page and try again.');
  const board = requestBoard(night);
  return NextResponse.json({ ok: true, total: board.length, requests: board.slice(0, BOARD_SIZE).map(publicRequest) });
}

// POST { passId, gp, night, title, artist? } → suggest a song. If it's already on the board, this counts as a vote.
async function handlePOST(req: NextRequest) {
  const body = await readBody(req);
  const who = passFrom(body);
  if ('error' in who) return who.error;
  const { pass } = who;

  const title = cleanText(body.title, 80);
  const artist = cleanText(body.artist, 60);
  if (title.length < 2) return bad('Type the song name.');

  const key = songKey(title, artist);
  const existing = [...db.requests.values()].find((r) => r.night === pass.day && r.key === key);
  if (existing) {
    existing.voters.add(pass.id);
    saveDb();
    return NextResponse.json({ ok: true, merged: true, request: publicRequest(existing), mine: votedBy(pass.id, pass.day) });
  }

  const mineCount = [...db.requests.values()].filter((r) => r.by === pass.id).length;
  if (mineCount >= MAX_SUGGESTIONS) return bad(`You've suggested ${MAX_SUGGESTIONS} songs already. You can still +1 songs on the board.`, 429);
  const nightCount = [...db.requests.values()].filter((r) => r.night === pass.day).length;
  if (nightCount >= MAX_PER_NIGHT) return bad('The request list is full. +1 a song on the board instead.', 429);

  const request: SongRequest = {
    id: randomBytes(6).toString('hex'),
    night: pass.day,
    title,
    artist,
    key,
    by: pass.id,
    byName: firstName(pass.name),
    voters: new Set([pass.id]),
    createdAt: Date.now(),
    hidden: false,
  };
  db.requests.set(request.id, request);
  saveDb();
  return NextResponse.json({ ok: true, merged: false, request: publicRequest(request), mine: votedBy(pass.id, pass.day) });
}

export const GET = databaseRoute(handleGET, false);
export const POST = databaseRoute(handlePOST, true);
