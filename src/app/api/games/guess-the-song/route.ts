import { databaseRoute } from '@/lib/mysql';
import { DAYS } from '@/lib/event';
import { getConfig, enabledDifficulties, libraryReadiness, playerStats, scheduleState } from '@/lib/games/guess/engine';
import { handle } from '@/lib/games/http';
import { maxSessionScore } from '@/lib/games/guess/logic';
import { getContent } from '@/lib/content';
import { firstName, hasPass, playerFromToken } from '@/lib/player-auth';
import { maskNumber } from '@/lib/validate';

export const dynamic = 'force-dynamic';

// GET → everything the landing page needs (rules, modes, nights that can be played), plus the player's
// stats when an Authorization: Bearer <player token> header is sent. Never includes songs or answers.
function handleGET(req: Request) {
  return handle(() => {
    const cfg = getConfig();
    const ready = libraryReadiness(cfg);
    const auth = req.headers.get('authorization') || '';
    const player = playerFromToken(auth.startsWith('Bearer ') ? auth.slice(7) : null);
    const modes = enabledDifficulties(cfg);
    const nights = DAYS.filter((d) => !cfg.nights.length || cfg.nights.includes(d.id)).map((d) => ({
      id: d.id,
      label: `Night ${d.id}`,
      headliner: getContent().nights.find((n) => n.id === d.id)?.headliner ?? '',
      ready: Object.fromEntries(modes.map((m) => [m, ready[`${m}:${d.id}`]?.ok ?? false])),
      unavailableReasons: Object.fromEntries(modes.map((m) => [m, ready[`${m}:${d.id}`]?.reason ?? ''])),
    }));
    return {
      game: {
        id: 'guess-the-song',
        title: cfg.title,
        description: cfg.description,
        thumbnailUrl: cfg.thumbnail ? `/api/games/guess-the-song/thumbnail?v=${cfg.updatedAt}` : null,
        schedule: scheduleState(cfg),
        questions: cfg.questionsPerSession,
        scoring: cfg.scoring,
        defaultDifficulty: cfg.defaultDifficulty,
        difficulties: modes.map((m) => ({ id: m, ...cfg.difficulties[m], maxScore: maxSessionScore(cfg, m), ready: ready[`${m}:all`]?.ok ?? false, unavailableReason: ready[`${m}:all`]?.reason ?? '' })),
        nights,
        passRequired: cfg.passRequired,
        leaderboardEnabled: cfg.leaderboardEnabled,
        dailyAttemptLimit: cfg.dailyAttemptLimit,
      },
      player: player
        ? {
            name: firstName(player.name),
            gp: maskNumber(player.gp),
            hasPass: hasPass(player.gp),
            stats: Object.fromEntries(modes.map((m) => [m, playerStats(player.gp, m)])),
          }
        : null,
    };
  });
}

export const GET = databaseRoute(handleGET, false);
