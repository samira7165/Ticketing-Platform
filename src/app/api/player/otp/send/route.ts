import { databaseRoute } from '@/lib/mysql';
import { readBody } from '@/lib/body';
import { NextResponse } from 'next/server';
import { createHash, randomInt } from 'node:crypto';
import { db } from '@/lib/store';
import { limit } from '@/lib/rate-limit';
import { sendOtpSms } from '@/lib/sms';
import { isGpNumber, normaliseBdNumber } from '@/lib/validate';

// Same OTP rules as registration (5 min code, 45 s resend, 5 tries), but no night is booked:
// it only proves the player owns this GP number. Stored under `play:<gp>` so it never clashes with a registration code.
const OTP_TTL_MS = 5 * 60 * 1000;
const RESEND_COOLDOWN_MS = 45 * 1000;

async function handlePOST(req: Request) {
  const body = await readBody(req);
  const name = String(body.name ?? '').replace(/\s+/g, ' ').trim();
  const gp = normaliseBdNumber(String(body.gp ?? ''));
  if (name.length < 2 || name.length > 80) return bad('Please enter your name.');
  if (!isGpNumber(gp)) return bad('Enter an 11-digit Grameenphone number starting 017 or 013.');
  const limited = limit(req, 'player-otp', gp, 5, 10 * 60_000);
  if (limited) return limited;

  const key = `play:${gp}`;
  const existing = db.otps.get(key);
  const now = Date.now();
  if (existing && now - existing.lastSentAt < RESEND_COOLDOWN_MS) {
    return bad(`Please wait ${Math.ceil((RESEND_COOLDOWN_MS - (now - existing.lastSentAt)) / 1000)}s before requesting another code.`, 429);
  }
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  db.otps.set(key, {
    codeHash: createHash('sha256').update(`${gp}:${code}`).digest('hex'),
    expiresAt: now + OTP_TTL_MS,
    attempts: 0,
    lastSentAt: now,
    pending: { day: 0, name, phone: gp },
  });
  await sendOtpSms(gp, code);
  const devMode = process.env.OTP_DEV_MODE === 'true' && process.env.NODE_ENV !== 'production';
  return NextResponse.json({ ok: true, expiresInSec: OTP_TTL_MS / 1000, resendInSec: RESEND_COOLDOWN_MS / 1000, ...(devMode ? { devCode: code } : {}) });
}

function bad(error: string, status = 400) {
  return NextResponse.json({ ok: false, error }, { status });
}

export const POST = databaseRoute(handlePOST, true);
