import { databaseRoute } from '@/lib/mysql';
import { createSession, nextQuestion } from '@/lib/games/guess/engine';
import { handle, readJson } from '@/lib/games/http';
import { requirePlayer } from '@/lib/player-auth';
import { limit } from '@/lib/rate-limit';

// POST { difficulty?, night? } (player token) → a new game and its first question.
// Checks the schedule, pass rule, daily attempt limit and that the library can fill a game.
async function handlePOST(req: Request) {
  const who = requirePlayer(req);
  if ('error' in who) return who.error;
  const limited = limit(req, 'guess-new', who.player.gp, 10, 60_000);
  if (limited) return limited;
  const body = await readJson(req);
  return handle(() => {
    const s = createSession(who.player, body.difficulty, body.night);
    return { sessionId: s.id, difficulty: s.difficulty, night: s.night, total: s.count, rules: s.rules, ...nextQuestion(s) };
  });
}

export const POST = databaseRoute(handlePOST, true);
