import { NextResponse, type NextRequest } from 'next/server';
import { ADMIN_COOKIE, revokeAdminSession } from '@/lib/admin-auth';
import { databaseRoute } from '@/lib/mysql';

export const POST = databaseRoute((req: NextRequest) => {
  revokeAdminSession(req.cookies.get(ADMIN_COOKIE)?.value);
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(ADMIN_COOKIE);
  return res;
}, true);
