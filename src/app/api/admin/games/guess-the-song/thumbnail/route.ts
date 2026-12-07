import { databaseRoute } from '@/lib/mysql';
import { type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { getConfig, setThumbnail } from '@/lib/games/guess/engine';
import { handle } from '@/lib/games/http';
import { LibraryError } from '@/lib/music/library';
import { removeFile, saveFile, sniffImage } from '@/lib/music/files';

// POST multipart: file (JPG/PNG/WebP, max 3 MB) → new game thumbnail. DELETE → back to the built-in illustration.
async function handlePOST(req: NextRequest) {
  const denied = requireAdmin(req, 'games');
  if (denied) return denied;
  return handle(async () => {
    const form = await req.formData().catch(() => null);
    const file = form?.get('file');
    if (!file || typeof file === 'string' || !file.size) throw new LibraryError('Choose an image.');
    const ext = (file.name.split('.').pop() ?? '').toLowerCase().replace('jpeg', 'jpg');
    if (!['jpg', 'png', 'webp'].includes(ext)) throw new LibraryError('Use a JPG, PNG or WebP image.');
    if (file.size > 3 * 1024 * 1024) throw new LibraryError('The thumbnail must be under 3 MB.');
    const buf = Buffer.from(await file.arrayBuffer());
    if (!sniffImage(buf, ext)) throw new LibraryError("That file doesn't look like a real image.");
    const old = getConfig().thumbnail;
    setThumbnail(saveFile('games', ext, buf));
    removeFile('games', old);
    return {};
  });
}

async function handleDELETE(req: NextRequest) {
  const denied = requireAdmin(req, 'games');
  if (denied) return denied;
  return handle(() => {
    removeFile('games', getConfig().thumbnail);
    setThumbnail(undefined);
    return {};
  });
}

export const POST = databaseRoute(handlePOST, true);
export const DELETE = databaseRoute(handleDELETE, true);
