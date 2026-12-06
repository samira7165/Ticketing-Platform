import { databaseRoute } from '@/lib/mysql';
import { readBody } from '@/lib/body';
import { NextResponse } from 'next/server';
import { createHash, randomInt } from 'node:crypto';
import { DAYS } from '@/lib/event';
import { db, dayStatus } from '@/lib/store';
import { isBdMobile, isGpNumber, normaliseBdNumber } from '@/lib/validate';
import { sendOtpSms } from '@/lib/sms';
import { limit } from '@/lib/rate-limit';

const OTP_TTL_MS = 5 * 60 * 1000;
const RESEND_COOLDOWN_MS = 45 * 1000;

const hashOtp = (gp: string, code: string) => createHash('sha256').update(`${gp}:${code}`).digest('hex');

async function handlePOST(req: Request) {
  const body = await readBody(req);
  const name = String(body.name ?? '').trim();
  const phone = normaliseBdNumber(String(body.phone ?? ''));
  const gp = normaliseBdNumber(String(body.gp ?? ''));
  const dayId = Number(body.day);

  if (name.length < 2 || name.length > 80) return bad('Please enter your full name.');
  if (!isBdMobile(phone)) return bad('Enter a valid 11-digit contact number.');
  if (!isGpNumber(gp)) return bad('Enter an 11-digit Grameenphone number starting 017 or 013.');
  // Same limits as the game sign-in code: 5 codes per number and 25 per IP address every 10 minutes.
  const limited = limit(req, 'reg-otp', gp, 5, 10 * 60_000);
  if (limited) return limited;

  const day = DAYS.find((d) => d.id === dayId);
  if (!day) return bad('Pick a night.');
  const status = dayStatus(day);
  if (status !== 'open') return bad(status === 'upcoming' ? `${day.label} registration hasn't opened yet.` : `${day.label} registration is closed.`);
  if (db.passes.has(`${gp}:${day.id}`)) return bad(`This GP number already has a ${day.label} pass.`);

  const existing = db.otps.get(gp);
  const now = Date.now();
  if (existing && now - existing.lastSentAt < RESEND_COOLDOWN_MS) {
    const wait = Math.ceil((RESEND_COOLDOWN_MS - (now - existing.lastSentAt)) / 1000);
    return bad(`Please wait ${wait}s before requesting another code.`, 429);
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  db.otps.set(gp, {
    codeHash: hashOtp(gp, code),
    expiresAt: now + OTP_TTL_MS,
    attempts: 0,
    lastSentAt: now,
    pending: { day: day.id, name, phone },
  });
  await sendOtpSms(gp, code);

  const devMode = process.env.OTP_DEV_MODE === 'true' && process.env.NODE_ENV !== 'production';
  return NextResponse.json({ ok: true, expiresInSec: OTP_TTL_MS / 1000, resendInSec: RESEND_COOLDOWN_MS / 1000, ...(devMode ? { devCode: code } : {}) });
}

function bad(error: string, status = 400) {
  return NextResponse.json({ ok: false, error }, { status });
}

export const POST = databaseRoute(handlePOST, true);
