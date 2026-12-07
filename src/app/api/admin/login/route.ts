import { readBody } from '@/lib/body';
import { NextResponse } from 'next/server';
import { clientIp, limit } from '@/lib/rate-limit';
import { adminEnabled, authenticateAdmin, setAdminCookie } from '@/lib/admin-auth';
import { databaseRoute } from '@/lib/mysql';

const login = databaseRoute(async (body: Record<string, unknown>) => {
  if (!adminEnabled()) {
    return NextResponse.json({ ok: false, error: 'Admin is turned off. Set ADMIN_PASSWORD in .env.local and restart the server.' }, { status: 503 });
  }
  const username = await authenticateAdmin(body.username, body.password);
  if (!username) return NextResponse.json({ ok: false, error: 'Incorrect username or password.' }, { status: 401 });
  const res = NextResponse.json({ ok: true });
  setAdminCookie(res, username);
  return res;
}, true);

export async function POST(req: Request) {
  const limited = limit(req, 'admin-login', clientIp(req), 10, 15 * 60_000);
  if (limited) return limited;
  return login(await readBody(req));
}
