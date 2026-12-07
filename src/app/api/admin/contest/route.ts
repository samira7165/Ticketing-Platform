import { databaseRoute } from '@/lib/mysql';
import { type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { adminCounts, adminEntries, contestState, getContestConfig, saveContestConfig } from '@/lib/contest';
import { handle, readJson } from '@/lib/games/http';

export const dynamic = 'force-dynamic';

const view = () => {
  const config = getContestConfig();
  return { config, state: contestState(config), counts: adminCounts(), entries: adminEntries() };
};

// GET → contest settings, whether it's open, counts and every entry (newest first, full names and numbers).
function handleGET(req: NextRequest) {
  const denied = requireAdmin(req, 'contest');
  if (denied) return denied;
  return handle(view);
}

// PUT { enabled?, title?, description?, prize?, opensAt?, closesAt?, maxPerPlayer?, maxUploadMb?, showWinners? }
async function handlePUT(req: NextRequest) {
  const denied = requireAdmin(req, 'contest');
  if (denied) return denied;
  const body = await readJson(req);
  return handle(() => { saveContestConfig(body); return view(); });
}

export const GET = databaseRoute(handleGET, false);
export const PUT = databaseRoute(handlePUT, true);
