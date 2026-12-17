import { type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { deleteTemplate, updateTemplate } from '@/lib/fan-media';
import { handle, readJson } from '@/lib/games/http';
import { databaseRoute } from '@/lib/mysql';

type Ctx = { params: Promise<{ id: string }> };

// PATCH { label?, prompt?, enabled? } → updates a template. DELETE → removes it and its image.
async function handlePATCH(req: NextRequest, { params }: Ctx) {
  const denied = requireAdmin(req, 'content');
  if (denied) return denied;
  const { id } = await params;
  const body = await readJson(req);
  return handle(() => {
    updateTemplate(id, { label: body.label, prompt: body.prompt, enabled: body.enabled });
    return {};
  });
}

async function handleDELETE(req: NextRequest, { params }: Ctx) {
  const denied = requireAdmin(req, 'content');
  if (denied) return denied;
  const { id } = await params;
  return handle(() => {
    deleteTemplate(id);
    return {};
  });
}

export const PATCH = databaseRoute(handlePATCH, true);
export const DELETE = databaseRoute(handleDELETE, true);
