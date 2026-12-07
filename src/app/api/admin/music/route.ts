import { databaseRoute } from '@/lib/mysql';
import { type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { handle } from '@/lib/games/http';
import { queueStatus } from '@/lib/jobs';
import { ffmpegAvailable } from '@/lib/music/ffmpeg';
import { MAX_UPLOAD_MB, renditionSeconds, songs, toAdmin, uploadSong } from '@/lib/music/library';

export const dynamic = 'force-dynamic';

// GET ?q=&genre=&night=&status=&game= → the library (newest first) with processing state and FFmpeg health.
function handleGET(req: NextRequest) {
  const denied = requireAdmin(req, 'games');
  if (denied) return denied;
  return handle(async () => {
    const sp = req.nextUrl.searchParams;
    const q = (sp.get('q') ?? '').toLowerCase().trim();
    const genre = sp.get('genre') ?? '';
    const night = Number(sp.get('night')) || 0;
    const status = sp.get('status') ?? '';
    const list = songs().filter((s) =>
      (!q || `${s.title} ${s.artist} ${s.album}`.toLowerCase().includes(q)) &&
      (!genre || s.genre === genre) &&
      (!night || s.nights.includes(night)) &&
      (!status ||
        (status === 'enabled' && s.enabled) || (status === 'disabled' && !s.enabled) ||
        (status === 'needs-approval' && s.clips.some((c) => c.status === 'ready')) ||
        (status === 'no-rights' && !s.rightsConfirmed) ||
        s.status === status));
    return {
      songs: list.map(toAdmin),
      total: songs().length,
      ffmpeg: await ffmpegAvailable(),
      queue: queueStatus(),
      renditionSeconds: renditionSeconds(),
      maxUploadMb: MAX_UPLOAD_MB,
    };
  });
}

// POST multipart: file, title, artist, genre, album?, nights (comma list), games, popular, rightsConfirmed, rightsNote
// → the new song (status "processing"; FFmpeg probes it and cuts a suggested clip in the background).
async function handlePOST(req: NextRequest) {
  const denied = requireAdmin(req, 'games');
  if (denied) return denied;
  return handle(async () => {
    const form = await req.formData().catch(() => null);
    if (!form) return { ok: false };
    const fields = Object.fromEntries([...form.entries()].filter(([k, v]) => k !== 'file' && typeof v === 'string'));
    const song = await uploadSong(form.get('file') as File | null, fields);
    return { song: toAdmin(song) };
  });
}

export const GET = databaseRoute(handleGET, false);
export const POST = databaseRoute(handlePOST, true);
