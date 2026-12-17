import { databaseRoute } from '@/lib/mysql';
import { NextResponse } from 'next/server';
import { readBody } from '@/lib/body';
import { NETWORK_TOLERANCE_MS, OPTIONS, ROUND_MS, clampMs, dhakaDate, isIsoDate, scoreFor } from '@/lib/game';
import { dailyRounds, roundsId } from '@/lib/game-server';
import { limit } from '@/lib/rate-limit';
import { bad } from '@/lib/requests';
import { db, findAnyPass, saveDb } from '@/lib/store';
import { normaliseBdNumber } from '@/lib/validate';

// A round that started just before Dhaka midnight can still be finished for a few minutes after it.
const LATE_GRACE_MS = 10 * 60_000;

// POST { passId, gp, date, version, round, choice, msLeft } → { correct, correctAnswer, points, ... }
// choice: 0–3, or null when the timer ran out. The round must have been started with POST /api/game/start:
// the time left is worked out from that start on the server. The browser's msLeft can only lower it
// (it may be a little behind because of the network), never raise it.
async function handlePOST(req: Request) {
  const body = await readBody(req);
  const gp = normaliseBdNumber(String(body.gp ?? ''));
  if (!findAnyPass(String(body.passId ?? ''), gp)) return bad("We couldn't find your pass. Register for the concert first.", 403);
  const limited = limit(req, 'game-answer', gp, 60, 60_000);
  if (limited) return limited;

  const today = dhakaDate();
  const date = body.date;
  if (!isIsoDate(date) || date > today) return bad('That challenge date is not valid.');
  const key = `${date}:${gp}`;
  const play = db.gamePlays.get(key);
  const round = Number(body.round);
  const started = Number.isInteger(round) ? play?.starts?.[round] : undefined;
  const now = Date.now();
  if (date !== today && (!started || now - started > LATE_GRACE_MS)) {
    return bad("That challenge has ended. Today's one is ready.", 410);
  }
  if (body.version !== undefined && body.version !== roundsId(date)) return bad("Today's challenge was just updated. Loading the new one…", 409);

  const rounds = dailyRounds(date);
  if (!Number.isInteger(round) || round < 0 || round >= rounds.length) return bad('That round does not exist.');
  if (play?.answers[round]) return bad("You've already answered this round. One go per round, once a day.", 409);
  if (!play || !started) return bad('That round has not started yet. Reload the page and try again.', 409);

  let choice = body.choice === null || body.choice === undefined ? null : Number(body.choice);
  if (choice !== null && (!Number.isInteger(choice) || choice < 0 || choice >= OPTIONS)) return bad('Pick one of the four answers.');

  const serverLeft = ROUND_MS - (now - started);
  if (serverLeft < -NETWORK_TOLERANCE_MS) choice = null; // arrived after the clock ran out: a timeout, whatever was picked
  const msLeft = Math.min(clampMs(body.msLeft), Math.max(0, serverLeft + NETWORK_TOLERANCE_MS));

  const player = db.gamePlayers.get(gp) ?? { gp, totalPoints: 0, streak: 0, lastDaily: '' };
  db.gamePlayers.set(gp, player);
  if (date > player.lastDaily) player.lastDaily = date;

  const def = rounds[round];
  const correct = choice !== null && choice === def.answer;
  const points = scoreFor(correct, msLeft);

  play.answers[round] = { choice, correct, points, at: now };
  play.points += points;
  if (correct) play.correct += 1;
  play.updatedAt = now;
  player.totalPoints += points;
  player.streak = correct ? player.streak + 1 : 0;
  saveDb();

  const answered = play.answers.filter(Boolean).length;
  return NextResponse.json({
    ok: true,
    correct,
    correctAnswer: { choice: def.answer, ...def.options[def.answer] },
    points,
    dayPoints: play.points,
    totalPoints: player.totalPoints,
    streak: player.streak,
    answered,
    rounds: rounds.length,
    done: answered === rounds.length,
  });
}

export const POST = databaseRoute(handlePOST, true);
