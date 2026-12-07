import { NextResponse, type NextRequest } from 'next/server';
import { ADMIN_COOKIE, AdminAccountError, addAdmin, listAdmins, requireAdmin, setAdminCookie, updateAdmin } from '@/lib/admin-auth';
import { readBody } from '@/lib/body';
import { databaseRoute } from '@/lib/mysql';

export const GET = databaseRoute((req: NextRequest) => {
  const denied = requireAdmin(req, 'accounts');
  if (denied) return denied;
  return NextResponse.json({ ok: true, accounts: listAdmins() });
}, false);

export const POST = databaseRoute(async (req: NextRequest) => {
  const denied = requireAdmin(req, 'accounts');
  if (denied) return denied;
  try {
    const { username, bootstrap } = await addAdmin(await readBody(req), req.cookies.get(ADMIN_COOKIE)?.value);
    const response = NextResponse.json({ ok: true, accounts: listAdmins() }, { status: 201 });
    if (bootstrap) setAdminCookie(response, username);
    return response;
  } catch (error) {
    if (error instanceof AdminAccountError) return NextResponse.json({ ok: false, error: error.message }, { status: error.status });
    throw error;
  }
}, true);

export const PATCH = databaseRoute(async (req: NextRequest) => {
  const denied = requireAdmin(req, 'accounts');
  if (denied) return denied;
  const { username, ...changes } = await readBody(req);
  if (typeof username !== 'string') return NextResponse.json({ ok: false, error: 'Choose an account.' }, { status: 400 });
  try {
    await updateAdmin(username, changes, req.cookies.get(ADMIN_COOKIE)?.value);
    return NextResponse.json({ ok: true, accounts: listAdmins() });
  } catch (error) {
    if (error instanceof AdminAccountError) return NextResponse.json({ ok: false, error: error.message }, { status: error.status });
    throw error;
  }
}, true);
