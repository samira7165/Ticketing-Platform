import { databaseRoute } from '@/lib/mysql';
import { NextResponse } from 'next/server';
import { readBody } from '@/lib/body';
import { ROUND_MS, dhakaDate, isIsoDate } from '@/lib/game';
import { dailyRounds, publicRounds, roundsId } from '@/lib/game-server';
import { limit } from '@/lib/rate-limit';
import { bad } from '@/lib/requests';
import { db, findAnyPass, saveDb, type GamePlay } from '@/lib/store';
import { normaliseBdNumber } from '@/lib/validate';

// POST { passId, gp, date, version, round } → { msLeft }.
// Sent when a round appears. The server records the time once, and /api/game/answer scores from it,
// so the score no longer depends on how much time the browser says was left.
async function handlePOST(req: Request) {
  const body = await readBody(req);
  const gp = normaliseBdNumber(String(body.gp ?? ''));
  if (!findAnyPass(String(body.passId ?? ''), gp)) return bad("We couldn't find your pass. Register for the concert first.", 403);
  const limited = limit(req, 'game-start', gp, 60, 60_000);
  if (limited) return limited;

  const date = body.date;
  if (!isIsoDate(date) || date !== dhakaDate()) return bad("That challenge has ended. Today's one is ready.", 410);
  // The rounds are rebuilt if an admin changed the lyrics before anyone played: the browser must reload them.
  if (body.version !== roundsId(date)) return bad("Today's challenge was just updated. Loading the new one…", 409);

  const rounds = dailyRounds(date);
  const round = Number(body.round);
  if (!Number.isInteger(round) || round < 0 || round >= rounds.length) return bad('That round does not exist.');

  const key = `${date}:${gp}`;
  const now = Date.now();
  let play = db.gamePlays.get(key);
  if (play?.answers[round]) return bad("You've already answered this round. One go per round, once a day.", 409);
  if (!play) {
    play = { gp, date, answers: [], starts: [], points: 0, correct: 0, startedAt: now, updatedAt: now } satisfies GamePlay;
    db.gamePlays.set(key, play);
  }
  play.starts ??= [];
  play.starts[round] ??= now;
  saveDb();
  return NextResponse.json({ ok: true, msLeft: Math.max(0, ROUND_MS - (now - play.starts[round]!)), round: publicRounds(date)[round] });
}

export const POST = databaseRoute(handlePOST, true);
