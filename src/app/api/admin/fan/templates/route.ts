import { type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { addTemplate, readImage } from '@/lib/fan-media';
import { handle } from '@/lib/games/http';
import { databaseRoute } from '@/lib/mysql';

// POST multipart: kind ('going' | 'poster'), label, prompt (going only), file (JPG/PNG/WebP).
// The admin page shrinks images before upload; "going" templates are sent to the AI provider inline, so they stay small.
async function handlePOST(req: NextRequest) {
  const denied = requireAdmin(req, 'content');
  if (denied) return denied;
  return handle(async () => {
    const form = await req.formData().catch(() => null);
    const kind = form?.get('kind');
    const { buf, ext } = await readImage(form?.get('file') ?? null, kind === 'going' ? 1024 * 1024 : 6 * 1024 * 1024);
    const t = addTemplate({ kind, label: form?.get('label'), prompt: form?.get('prompt'), buf, ext });
    return { id: t.id };
  });
}

export const POST = databaseRoute(handlePOST, true);
