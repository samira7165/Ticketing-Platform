import { type NextRequest } from 'next/server';
import { readImage } from '@/lib/fan-media';
import { handle } from '@/lib/games/http';
import { MomentError, addPhoto, addVideo, cleanCaption, cleanYear, isAutoPublish, listApproved, publicMoment, sniffVideo } from '@/lib/moments';
import { databaseRoute, withDatabase } from '@/lib/mysql';
import { firstName, requirePlayer } from '@/lib/player-auth';
import { limit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';
const PAGE = 24;
const VIDEO_MAX = 100 * 1024 * 1024;

// GET ?offset=0 → approved moments for the public wall, newest first.
function handleGET(req: NextRequest) {
  return handle(() => {
    const offset = Math.max(0, Math.floor(Number(req.nextUrl.searchParams.get('offset')) || 0));
    const { total, items } = listApproved(offset, PAGE);
    return { total, pageSize: PAGE, moments: items.map(publicMoment), autoPublish: isAutoPublish() };
  });
}
export const GET = databaseRoute(handleGET, false);

// POST multipart (signed-in fan): kind ('photo' | 'video'), year, caption, consent ('true'), file, and
//   photo: thumb (both JPEGs, the year sticker already drawn on by the browser)
//   video: sticker (PNG of the year sticker, burned in by FFmpeg in the background)
// → { id, status } where status is 'pending' (waits for review), 'approved' or 'processing' (video being converted).
export async function POST(req: Request) {
  const auth = await withDatabase(() => requirePlayer(req));
  if ('error' in auth) return auth.error;
  const { gp, name } = auth.player;
  const limited = limit(req, 'moment-upload', gp, 8, 60 * 60_000);
  if (limited) return limited;
  return handle(async () => {
    const form = await req.formData().catch(() => null);
    if (!form) throw new MomentError('Upload failed. Try again.');
    if (form.get('consent') !== 'true') throw new MomentError('Confirm you took this and are happy for everyone to see it.');
    const year = cleanYear(form.get('year'));
    const caption = cleanCaption(form.get('caption'));
    const who = { gp, name: firstName(name), year, caption };
    if (form.get('kind') === 'photo') {
      const photo = await readImage(form.get('file'), 8 * 1024 * 1024);
      const thumb = await readImage(form.get('thumb'), 1024 * 1024);
      if (photo.ext !== 'jpg' || thumb.ext !== 'jpg') throw new MomentError('Upload failed. Try again.');
      const m = await withDatabase(() => addPhoto({ ...who, photo: photo.buf, thumb: thumb.buf }), true);
      return { id: m.id, status: m.status };
    }
    if (form.get('kind') === 'video') {
      const file = form.get('file');
      if (!file || typeof file === 'string' || !file.size) throw new MomentError('Choose a video.');
      if (file.size > VIDEO_MAX) throw new MomentError('The video must be under 100 MB. Trim it and try again.');
      const video = Buffer.from(await file.arrayBuffer());
      const ext = sniffVideo(video);
      if (!ext) throw new MomentError('Use an MP4, MOV or WebM video.');
      const sticker = await readImage(form.get('sticker'), 1024 * 1024);
      if (sticker.ext !== 'png') throw new MomentError('Upload failed. Try again.');
      const m = await withDatabase(() => addVideo({ ...who, video, ext, sticker: sticker.buf }), true);
      return { id: m.id, status: m.status };
    }
    throw new MomentError('Choose a photo or a video.');
  });
}
