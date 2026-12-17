import { type NextRequest } from 'next/server';
import { listTemplates, templateImageUrl } from '@/lib/fan-media';
import { handle } from '@/lib/games/http';
import { databaseRoute } from '@/lib/mysql';

// GET ?kind=poster|going → the switched-on templates for fans to pick from. Prompts stay on the server.
function handleGET(req: NextRequest) {
  return handle(() => {
    const kind = req.nextUrl.searchParams.get('kind') === 'going' ? 'going' : 'poster';
    return { templates: listTemplates(kind).map((t) => ({ id: t.id, label: t.label, imageUrl: templateImageUrl(t) })) };
  });
}

export const GET = databaseRoute(handleGET, false);
