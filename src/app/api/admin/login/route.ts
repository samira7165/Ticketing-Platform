import { NextResponse } from 'next/server';
import { ADMIN_COOKIE, adminEnabled, checkPassword, createSession } from '@/lib/admin-auth';

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  if (!adminEnabled()) {
    return NextResponse.json({ ok: false, error: 'Admin is turned off. Set ADMIN_PASSWORD in .env.local and restart the server.' }, { status: 503 });
  }
  if (!checkPassword(String(body.password ?? ''))) {
    await new Promise((r) => setTimeout(r, 800)); // slow down guessing
    return NextResponse.json({ ok: false, error: 'Wrong password.' }, { status: 401 });
  }
  const session = createSession();
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, session.value, {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: session.maxAge,
  });
  return res;
}
