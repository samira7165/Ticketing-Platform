import { databaseRoute } from '@/lib/mysql';
import { type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { getConfig, libraryReadiness, saveConfig, scheduleState } from '@/lib/games/guess/engine';
import { handle, readJson } from '@/lib/games/http';
import { queueStatus } from '@/lib/jobs';
import { ffmpegAvailable } from '@/lib/music/ffmpeg';

export const dynamic = 'force-dynamic';

const view = async () => {
  const config = getConfig();
  return {
    config: { ...config, thumbnailUrl: config.thumbnail ? `/api/games/guess-the-song/thumbnail?v=${config.updatedAt}` : null },
    schedule: scheduleState(config),
    readiness: libraryReadiness(config),
    ffmpeg: await ffmpegAvailable(),
    queue: queueStatus(),
  };
};

// GET → settings, whether the library can fill a game for each mode/night, FFmpeg and job queue health.
function handleGET(req: NextRequest) {
  const denied = requireAdmin(req, 'games');
  if (denied) return denied;
  return handle(view);
}

// PUT { ...settings } → validated and saved. New clip lengths are generated for approved clips in the background.
async function handlePUT(req: NextRequest) {
  const denied = requireAdmin(req, 'games');
  if (denied) return denied;
  const body = await readJson(req);
  return handle(async () => {
    try {
      saveConfig(body);
    } catch (e) {
      return Response.json({ ok: false, error: (e as Error).message }, { status: 400 });
    }
    return view();
  });
}

export const GET = databaseRoute(handleGET, false);
export const PUT = databaseRoute(handlePUT, true);
