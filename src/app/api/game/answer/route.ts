import { NextResponse } from 'next/server';
import { OPTIONS, dhakaDate, isIsoDate, scoreFor } from '@/lib/game';
import { dailyRounds } from '@/lib/game-server';
import { db, findAnyPass, type GamePlay } from '@/lib/store';
import { bad } from '@/lib/requests';
import { normaliseBdNumber } from '@/lib/validate';

// A round that started just before Dhaka midnight can still be finished for a few minutes after it.
const LATE_GRACE_MS = 10 * 60_000;

// POST { passId, gp, date, round, choice, msLeft } → { correct, correctAnswer, points, ... }
// choice: 0–3, or null when the timer ran out. The score is worked out here; the client only reports what it picked.
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const gp = normaliseBdNumber(String(body.gp ?? ''));
  if (!findAnyPass(String(body.passId ?? ''), gp)) return bad("We couldn't find your pass. Register for a night first.", 403);

  const today = dhakaDate();
  const date = body.date;
  if (!isIsoDate(date) || date > today) return bad('That challenge date is not valid.');
  const key = `${date}:${gp}`;
  let play = db.gamePlays.get(key);
  if (date !== today && (!play || Date.now() - play.updatedAt > LATE_GRACE_MS)) {
    return bad("That challenge has ended. Today's one is ready.", 410);
  }

  const rounds = dailyRounds(date);
  const round = Number(body.round);
  if (!Number.isInteger(round) || round < 0 || round >= rounds.length) return bad('That round does not exist.');
  if (play?.answers[round]) return bad("You've already answered this round. One go per round, once a day.", 409);

  const choice = body.choice === null || body.choice === undefined ? null : Number(body.choice);
  if (choice !== null && (!Number.isInteger(choice) || choice < 0 || choice >= OPTIONS)) return bad('Pick one of the four answers.');

  const now = Date.now();
  if (!play) {
    play = { gp, date, answers: [], points: 0, correct: 0, startedAt: now, updatedAt: now } satisfies GamePlay;
    db.gamePlays.set(key, play);
  }
  const player = db.gamePlayers.get(gp) ?? { gp, totalPoints: 0, streak: 0, lastDaily: '' };
  db.gamePlayers.set(gp, player);
  if (date > player.lastDaily) player.lastDaily = date;

  const def = rounds[round];
  const correct = choice === def.answer;
  const points = scoreFor(correct, body.msLeft);

  play.answers[round] = { choice, correct, points, at: now };
  play.points += points;
  if (correct) play.correct += 1;
  play.updatedAt = now;
  player.totalPoints += points;
  player.streak = correct ? player.streak + 1 : 0;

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
