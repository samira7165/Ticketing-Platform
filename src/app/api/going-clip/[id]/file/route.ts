import { existsSync, readFileSync } from 'node:fs';
import { clipPath, loadJob } from '@/lib/going-clip';
import { limit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

// GET ?format=gif|mp4&download=1 → the finished clip. <img>, <video> and download links can't send the sign-in
// header, so the random 96-bit id in the URL is the key (the clip is something the owner is about to share anyway).
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const limited = limit(req, 'going-clip-file', id, 60, 60_000);
  if (limited) return limited;
  const url = new URL(req.url);
  const ext = url.searchParams.get('format') === 'gif' ? 'gif' : 'mp4';
  const job = loadJob(id);
  if (!job || job.status !== 'ready' || !existsSync(clipPath(id, ext))) return new Response('Not found', { status: 404 });
  const headers: Record<string, string> = {
    'Content-Type': ext === 'gif' ? 'image/gif' : 'video/mp4',
    'Cache-Control': 'private, max-age=3600',
  };
  if (url.searchParams.get('download')) headers['Content-Disposition'] = `attachment; filename="im-going-cholo-bangladesh.${ext}"`;
  return new Response(new Uint8Array(readFileSync(clipPath(id, ext))), { headers });
}
