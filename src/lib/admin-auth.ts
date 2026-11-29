// Simple password login for the admin dashboard (server only).
// The session cookie is `${expiry}.${hmac}` signed with ADMIN_PASSWORD, so changing
// the password logs everyone out. Swap for real accounts/roles before launch.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';

export const ADMIN_COOKIE = 'gpc_admin';
const SESSION_MS = 12 * 60 * 60 * 1000;

const secret = () => process.env.ADMIN_PASSWORD || '';
const sign = (exp: string) => createHmac('sha256', secret()).update(`admin:${exp}`).digest('hex');

const safeEqual = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export const adminEnabled = () => secret().length > 0;

export function checkPassword(given: string) {
  return adminEnabled() && safeEqual(given, secret());
}

export function createSession() {
  const exp = String(Date.now() + SESSION_MS);
  return { value: `${exp}.${sign(exp)}`, maxAge: SESSION_MS / 1000 };
}

export function isValidSession(value: string | undefined) {
  if (!value || !adminEnabled()) return false;
  const [exp, sig] = value.split('.');
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  return safeEqual(sig, sign(exp));
}

/** For route handlers: returns a 401 response when the request isn't from a logged-in admin. */
export function requireAdmin(req: { cookies: { get(name: string): { value: string } | undefined } }) {
  if (isValidSession(req.cookies.get(ADMIN_COOKIE)?.value)) return null;
  return NextResponse.json({ ok: false, error: 'Please log in again.' }, { status: 401 });
}
