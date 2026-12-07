import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { NextResponse } from 'next/server';
import { adminRoles, canAdmin, type AdminAccount, type AdminPermission, type AdminRole } from './admin-roles';
import { jsonDoc } from './jsondb';

export const ADMIN_COOKIE = 'gpc_admin';
const SESSION_MS = 12 * 60 * 60 * 1000;
const derive = promisify(scrypt);
const usernamePattern = /^[a-z0-9][a-z0-9._-]{2,39}$/;
const bootstrapUser = '@setup';
type Account = AdminAccount & { salt: string; passwordHash: string };
const admins = jsonDoc<{ accounts: Account[]; sessions: { tokenHash: string; username: string; expires: number }[] }>(
  'admin-access', () => ({ accounts: [], sessions: [] }),
);

const equal = (a: Buffer, b: Buffer) => a.length === b.length && timingSafeEqual(a, b);
const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');
const passwordKey = async (password: string, salt: string) => await derive(password, salt, 64) as Buffer;
const cleanUsername = (value: unknown) => typeof value === 'string' ? value.trim().toLowerCase() : '';
export const bootstrapAvailable = () => admins.data.accounts.length === 0 && Boolean(process.env.ADMIN_PASSWORD);
export const adminEnabled = () => admins.data.accounts.length > 0 || bootstrapAvailable();

export async function authenticateAdmin(usernameInput: unknown, passwordInput: unknown) {
  const username = cleanUsername(usernameInput);
  if (typeof passwordInput !== 'string' || passwordInput.length > 128) return null;
  if (!username && bootstrapAvailable()) {
    return equal(Buffer.from(passwordInput), Buffer.from(process.env.ADMIN_PASSWORD!)) ? bootstrapUser : null;
  }
  const account = admins.data.accounts.find((candidate) => candidate.username === username);
  const hash = await passwordKey(passwordInput, account?.salt ?? 'unused-admin-login-salt');
  return account?.enabled && equal(hash, Buffer.from(account.passwordHash, 'hex')) ? account.username : null;
}

export function createSession(username: string) {
  const now = Date.now();
  const value = randomBytes(32).toString('base64url');
  admins.data.sessions = admins.data.sessions.filter((session) => session.expires > now);
  admins.data.sessions.push({ tokenHash: tokenHash(value), username, expires: now + SESSION_MS });
  admins.flush();
  return { value, maxAge: SESSION_MS / 1000 };
}

export function setAdminCookie(response: NextResponse, username: string) {
  const session = createSession(username);
  response.cookies.set(ADMIN_COOKIE, session.value, {
    httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: session.maxAge,
  });
}

export function adminSession(token: string | undefined): (AdminAccount & { bootstrap: boolean }) | null {
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const digest = tokenHash(token);
  const now = Date.now();
  const session = admins.data.sessions.find(({ tokenHash: hash, expires }) => expires > now && hash === digest);
  if (!session) return null;
  if (session.username === bootstrapUser && bootstrapAvailable()) return { username: 'Setup administrator', role: 'owner', enabled: true, bootstrap: true };
  const account = admins.data.accounts.find(({ username, enabled }) => username === session.username && enabled);
  return account ? { username: account.username, role: account.role, enabled: true, bootstrap: false } : null;
}

export function revokeAdminSession(token: string | undefined) {
  if (!token) return;
  const hash = tokenHash(token);
  const sessions = admins.data.sessions.filter((session) => session.tokenHash !== hash);
  if (sessions.length === admins.data.sessions.length) return;
  admins.data.sessions = sessions;
  admins.flush();
}

type CookieRequest = { cookies: { get(name: string): { value: string } | undefined } };

export function requireAdmin(req: CookieRequest, permission: AdminPermission) {
  const session = adminSession(req.cookies.get(ADMIN_COOKIE)?.value);
  if (!session) return NextResponse.json({ ok: false, error: 'Please log in again.' }, { status: 401 });
  if (!canAdmin(session.role, permission)) {
    return NextResponse.json({ ok: false, error: 'Your role does not have access to this action.' }, { status: 403 });
  }
  return null;
}

export class AdminAccountError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

export const listAdmins = (): AdminAccount[] => admins.data.accounts.map(({ username, role, enabled }) => ({ username, role, enabled }));

function checkedRole(value: unknown): AdminRole {
  if (typeof value !== 'string' || !Object.hasOwn(adminRoles, value)) throw new AdminAccountError('Choose a valid role.');
  return value as AdminRole;
}

async function passwordFields(password: unknown) {
  if (typeof password !== 'string' || password.length < 12 || password.length > 128) {
    throw new AdminAccountError('Use a password between 12 and 128 characters.');
  }
  const salt = randomBytes(16).toString('hex');
  return { salt, passwordHash: (await passwordKey(password, salt)).toString('hex') };
}

function checkAccountManager(token: string | undefined) {
  const session = adminSession(token);
  if (!session || !canAdmin(session.role, 'accounts')) throw new AdminAccountError('Please log in as an owner.', 403);
  return session;
}

export async function addAdmin(input: Record<string, unknown>, token: string | undefined) {
  const username = cleanUsername(input.username);
  if (!usernamePattern.test(username)) throw new AdminAccountError('Use 3 to 40 letters, numbers, dots, underscores or hyphens for the username.');
  const credentials = await passwordFields(input.password);
  const session = checkAccountManager(token);
  const role = session.bootstrap ? 'owner' : checkedRole(input.role);
  // Recheck after hashing so simultaneous requests in JSON mode cannot create duplicates.
  if (admins.data.accounts.some((account) => account.username === username)) throw new AdminAccountError('That username already exists.', 409);
  admins.data.accounts.push({ username, role, enabled: true, ...credentials });
  admins.data.sessions = admins.data.sessions.filter((session) => session.username !== bootstrapUser);
  admins.flush();
  return { username, bootstrap: session.bootstrap };
}

export async function updateAdmin(username: string, input: Record<string, unknown>, token: string | undefined) {
  const role = input.role === undefined ? undefined : checkedRole(input.role);
  if (input.enabled !== undefined && typeof input.enabled !== 'boolean') throw new AdminAccountError('Choose whether the account is enabled.');
  const credentials = input.password === undefined ? null : await passwordFields(input.password);
  checkAccountManager(token);
  const account = admins.data.accounts.find((candidate) => candidate.username === username);
  if (!account) throw new AdminAccountError('Administrator account not found.', 404);
  const nextRole = role ?? account.role;
  const enabled = typeof input.enabled === 'boolean' ? input.enabled : account.enabled;
  if (account.enabled && account.role === 'owner' && (!enabled || nextRole !== 'owner') &&
      !admins.data.accounts.some((other) => other !== account && other.enabled && other.role === 'owner')) {
    throw new AdminAccountError('Keep at least one enabled owner.', 409);
  }
  if (credentials || enabled !== account.enabled || nextRole !== account.role) {
    admins.data.sessions = admins.data.sessions.filter((session) => session.username !== username);
  }
  Object.assign(account, credentials, { role: nextRole, enabled });
  admins.flush();
}
