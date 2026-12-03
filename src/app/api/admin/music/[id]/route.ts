import { type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { handle, readJson } from '@/lib/games/http';
import { LibraryError, deleteSong, getSong, toAdmin, updateSong } from '@/lib/music/library';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: Ctx) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const { id } = await params;
  return handle(() => {
    const s = getSong(id);
    if (!s) throw new LibraryError('That song is no longer in the library.', 404);
    return { song: toAdmin(s) };
  });
}

// PATCH { title?, artist?, genre?, album?, nights?, games?, enabled?, popular?, rightsConfirmed?, rightsNote? }
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const { id } = await params;
  const body = await readJson(req);
  return handle(() => ({ song: toAdmin(updateSong(id, body)) }));
}

// DELETE → removes the song, its original, artwork and every clip file.
export async function DELETE(req: NextRequest, { params }: Ctx) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const { id } = await params;
  return handle(() => { deleteSong(id); return {}; });
}
