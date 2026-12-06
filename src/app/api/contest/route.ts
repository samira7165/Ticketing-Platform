import { databaseRoute } from '@/lib/mysql';
import { contestState, getContestConfig, playerEntries, publicWinners, AUDIO_TYPES } from '@/lib/contest';
import { handle } from '@/lib/games/http';
import { firstName, playerFromToken } from '@/lib/player-auth';
import { maskNumber } from '@/lib/validate';

export const dynamic = 'force-dynamic';

// GET → the contest (rules, whether it's open, announced winners), plus the player's own entries
// when an Authorization: Bearer <player token> header is sent.
function handleGET(req: Request) {
  return handle(() => {
    const cfg = getContestConfig();
    const auth = req.headers.get('authorization') || '';
    const player = playerFromToken(auth.startsWith('Bearer ') ? auth.slice(7) : null);
    return {
      contest: {
        title: cfg.title,
        description: cfg.description,
        prize: cfg.prize,
        opensAt: cfg.opensAt,
        closesAt: cfg.closesAt,
        maxPerPlayer: cfg.maxPerPlayer,
        maxUploadMb: cfg.maxUploadMb,
        fileTypes: AUDIO_TYPES,
        state: contestState(cfg),
      },
      winners: publicWinners(),
      player: player ? { name: firstName(player.name), gp: maskNumber(player.gp), entries: playerEntries(player.gp) } : null,
    };
  });
}

export const GET = databaseRoute(handleGET, false);
